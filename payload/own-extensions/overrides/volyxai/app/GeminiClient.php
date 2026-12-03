<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxai;

use GuzzleHttp\Client;
use GuzzleHttp\Exception\ConnectException;
use GuzzleHttp\Exception\RequestException;
use Illuminate\Support\Facades\Cache;

/**
 * Google Gemini (Generative Language API) client with function calling, thought summaries,
 * automatic model fallback and automatic API key failover. One generate() call always
 * finishes well inside the ~100s proxy limit (Cloudflare), even when a model hangs.
 *
 * Failover order: the main model is tried on every available key (by priority) before
 * falling back to the next model. Key problems (quota, credits, invalid key) move on to
 * the next key; model problems (overloaded, timeouts) move on to the next model.
 */
class GeminiClient
{
    private const BASE = 'https://generativelanguage.googleapis.com/v1beta/';
    private const DEADLINE = 80;      // seconds for the whole generate() call
    private const ATTEMPT_MAX = 45;   // seconds per attempt
    private const SKIP_SIGNATURE = 'skip_thought_signature_validator';

    /** @var array<int, array{id: ?int, name: string, key: string}> */
    private array $keys;

    /** @var string[] */
    private array $fallbacks;

    /**
     * @param string|array $keys a single API key, or a list of ['id' => ?int, 'name' => string, 'key' => string]
     */
    public function __construct(string|array $keys, private string $model, array $fallbacks = [])
    {
        if (is_string($keys)) {
            $keys = $keys === '' ? [] : [['id' => null, 'name' => 'API key', 'key' => $keys]];
        }
        $this->keys = array_values(array_filter($keys, fn ($k) => ($k['key'] ?? '') !== ''));
        $this->fallbacks = array_values(array_unique(array_filter(array_map('trim', $fallbacks), fn ($m) => $m !== '' && $m !== $model)));
    }

    private function http(string $apiKey, float $timeout): Client
    {
        return new Client([
            'base_uri' => self::BASE,
            'timeout' => $timeout,
            'connect_timeout' => 8,
            'headers' => [
                'x-goog-api-key' => $apiKey,
                'Content-Type' => 'application/json',
                'Accept' => 'application/json',
            ],
        ]);
    }

    /** Keys that are not cooling down for this model. */
    private function usableKeys(string $model): array
    {
        return array_values(array_filter($this->keys, function ($k) use ($model) {
            if ($k['id'] === null) {
                return true;
            }

            return !KeyPool::cooling($k['id']) && !KeyPool::cooling($k['id'], $model);
        }));
    }

    /**
     * $contents items may carry a private "_model" key (the model that produced that turn);
     * it is stripped before sending and used to neutralise thought signatures across models.
     *
     * @return array{parts: array, text: string, thoughts: string, calls: array, tokens: int, finish: ?string, model: string, key: string}
     *
     * @throws AiException
     */
    public function generate(string $system, array $contents, array $functionDeclarations, float $temperature): array
    {
        if (!$this->keys) {
            throw new AiException('No Gemini API key is available right now (all keys are disabled or over their daily limit). Please try again later.');
        }

        $start = microtime(true);
        $models = array_merge([$this->model], $this->fallbacks);
        $healthy = array_values(array_filter($models, fn ($m) => !Cache::has($this->modelCoolKey($m))));
        $order = $healthy ?: $models;

        $failures = [];
        $attempted = false;

        foreach ($order as $model) {
            $keys = $this->usableKeys($model);
            if (!$keys) {
                $failures[] = "$model: every key is cooling down";
                continue;
            }
            foreach ($keys as $key) {
                $remaining = self::DEADLINE - (microtime(true) - $start);
                if ($remaining < 6) {
                    break 2;
                }
                $attempted = true;
                try {
                    return $this->succeed($key, $model, $this->attempt($key, $model, $system, $contents, $functionDeclarations, $temperature, min(self::ATTEMPT_MAX, $remaining), true));
                } catch (KeyUnavailable $e) {
                    $this->keyFailed($key, $model, $e);
                    $failures[] = $key['name'] . " / $model: " . $e->short;
                } catch (ModelUnavailable $e) {
                    Cache::put($this->modelCoolKey($model), $e->getMessage(), $e->cooldown);
                    if ($key['id'] !== null) {
                        KeyPool::recordFailure($key['id'], $model, $e->short);
                    }
                    $failures[] = "$model: " . $e->short;
                    continue 2;
                }
            }
        }

        // Every key was cooling down: try the main model once anyway, in case a quota reset early.
        if (!$attempted) {
            foreach ($this->keys as $key) {
                $remaining = self::DEADLINE - (microtime(true) - $start);
                if ($remaining < 6) {
                    break;
                }
                try {
                    return $this->succeed($key, $this->model, $this->attempt($key, $this->model, $system, $contents, $functionDeclarations, $temperature, min(self::ATTEMPT_MAX, $remaining), true));
                } catch (KeyUnavailable $e) {
                    $this->keyFailed($key, $this->model, $e);
                } catch (ModelUnavailable $e) {
                    break;
                }
            }

            throw new AiException('All Gemini API keys have reached their limits for now. Please try again later.');
        }

        throw new AiException('The AI is busy or unavailable right now (' . implode('; ', array_slice($failures, 0, 4)) . '). Please try again in a minute.');
    }

    private function succeed(array $key, string $model, array $res): array
    {
        Cache::forget($this->modelCoolKey($model));
        if ($key['id'] !== null) {
            KeyPool::recordSuccess($key['id'], $model, $res['usage']);
        }
        unset($res['usage']);

        return $res + ['model' => $model, 'key' => $key['name']];
    }

    private function keyFailed(array $key, string $model, KeyUnavailable $e): void
    {
        if ($key['id'] === null) {
            return;
        }
        KeyPool::cool($key['id'], $e->keyWide ? null : $model, $e->cooldown, $e->short);
        KeyPool::recordFailure($key['id'], $model, $e->short);
    }

    /** @throws AiException|ModelUnavailable|KeyUnavailable */
    private function attempt(array $key, string $model, string $system, array $contents, array $fns, float $temperature, float $timeout, bool $thinking): array
    {
        $prepared = [];
        foreach ($contents as $c) {
            $from = $c['_model'] ?? null;
            unset($c['_model']);
            if ($c['role'] === 'model' && $from !== null && $from !== $model) {
                foreach ($c['parts'] as &$p) {
                    if (isset($p['thoughtSignature'])) {
                        $p['thoughtSignature'] = self::SKIP_SIGNATURE;
                    }
                }
                unset($p);
            }
            $prepared[] = $c;
        }

        $generation = ['temperature' => $temperature, 'maxOutputTokens' => 16384];
        if ($thinking) {
            $generation['thinkingConfig'] = ['includeThoughts' => true];
        }

        $body = [
            'systemInstruction' => ['parts' => [['text' => $system]]],
            'contents' => $prepared,
            'tools' => [['functionDeclarations' => $fns]],
            'toolConfig' => ['functionCallingConfig' => ['mode' => 'AUTO']],
            'generationConfig' => $generation,
            'safetySettings' => [
                ['category' => 'HARM_CATEGORY_HARASSMENT', 'threshold' => 'BLOCK_ONLY_HIGH'],
                ['category' => 'HARM_CATEGORY_HATE_SPEECH', 'threshold' => 'BLOCK_ONLY_HIGH'],
                ['category' => 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'threshold' => 'BLOCK_ONLY_HIGH'],
                ['category' => 'HARM_CATEGORY_DANGEROUS_CONTENT', 'threshold' => 'BLOCK_ONLY_HIGH'],
            ],
        ];

        try {
            $res = $this->http($key['key'], $timeout)->post('models/' . rawurlencode($model) . ':generateContent', ['json' => $body]);
            $data = json_decode((string) $res->getBody(), true);
        } catch (ConnectException $e) {
            if (str_contains($e->getMessage(), 'timed out') || str_contains($e->getMessage(), 'cURL error 28')) {
                throw new ModelUnavailable('did not respond in time', 300);
            }
            throw new ModelUnavailable('connection failed', 60);
        } catch (RequestException $e) {
            $status = $e->getResponse()?->getStatusCode();
            if ($status === null) {
                throw new ModelUnavailable('did not respond in time', 300);
            }
            $msg = $this->errorMessage($e);
            if ($status === 400 && $thinking && stripos($msg, 'think') !== false) {
                // Model does not support thinking config — retry once without it.
                return $this->attempt($key, $model, $system, $contents, $fns, $temperature, $timeout, false);
            }
            $this->classify($status, $msg, $this->errorDetails($e));
        } catch (\Throwable $e) {
            throw new ModelUnavailable('unexpected error', 60);
        }

        if (!is_array($data)) {
            throw new ModelUnavailable('invalid response', 60);
        }
        if (!empty($data['promptFeedback']['blockReason'])) {
            throw new AiException('Gemini blocked this request (' . $data['promptFeedback']['blockReason'] . '). Try rephrasing.');
        }

        $candidate = $data['candidates'][0] ?? null;
        $parts = $candidate['content']['parts'] ?? [];
        $finish = $candidate['finishReason'] ?? null;

        $text = '';
        $thoughts = '';
        $calls = [];
        foreach ($parts as $part) {
            if (!empty($part['thought'])) {
                $thoughts .= ($part['text'] ?? '');
                continue;
            }
            if (isset($part['text'])) {
                $text .= $part['text'];
            }
            if (isset($part['functionCall'])) {
                $calls[] = $part['functionCall'];
            }
        }

        if (!$calls && trim($text) === '') {
            if ($finish === 'SAFETY' || $finish === 'PROHIBITED_CONTENT') {
                throw new AiException('Gemini refused to answer this message for safety reasons.');
            }
            if ($finish === 'MALFORMED_FUNCTION_CALL') {
                $parts[] = ['text' => 'I had trouble preparing that action. Could you rephrase or tell me the next step?'];
                $text = end($parts)['text'];
            } elseif (!$parts) {
                throw new ModelUnavailable('empty answer' . ($finish ? " ($finish)" : ''), 60);
            }
        }

        $usage = is_array($data['usageMetadata'] ?? null) ? $data['usageMetadata'] : [];

        return [
            'parts' => $parts,
            'text' => trim($text),
            'thoughts' => trim($thoughts),
            'calls' => $calls,
            'tokens' => (int) ($usage['totalTokenCount'] ?? 0),
            'finish' => $finish,
            'usage' => $usage,
        ];
    }

    /**
     * Turns an HTTP error into the right kind of exception.
     *
     * @throws AiException|ModelUnavailable|KeyUnavailable
     */
    private function classify(int $status, string $msg, array $details): never
    {
        $lower = strtolower($msg);

        if ($status === 429) {
            $quotaIds = [];
            $retry = null;
            foreach ($details as $d) {
                $type = (string) ($d['@type'] ?? '');
                if (str_ends_with($type, 'QuotaFailure')) {
                    foreach ($d['violations'] ?? [] as $v) {
                        $quotaIds[] = (string) ($v['quotaId'] ?? $v['quotaMetric'] ?? '');
                    }
                }
                if (str_ends_with($type, 'RetryInfo') && isset($d['retryDelay'])) {
                    $retry = (int) ceil((float) rtrim((string) $d['retryDelay'], 's'));
                }
            }
            $ids = strtolower(implode(' ', $quotaIds));

            if (str_contains($lower, 'credit') || str_contains($lower, 'prepay') || str_contains($lower, 'billing') || str_contains($lower, 'spend')) {
                throw new KeyUnavailable('credits or billing limit reached', 3600, true);
            }
            if (str_contains($ids, 'perday')) {
                throw new KeyUnavailable('daily quota reached', KeyPool::secondsToQuotaReset(), false);
            }
            if (str_contains($ids, 'perminute')) {
                throw new KeyUnavailable('per-minute rate limit', max(30, $retry ?? 60), false);
            }

            throw new KeyUnavailable('quota reached', max(60, $retry ?? 300), false);
        }

        if (($status === 400 && (str_contains($lower, 'api key') || str_contains($lower, 'api_key'))) || $status === 401) {
            throw new KeyUnavailable('invalid API key', 6 * 3600, true);
        }
        if ($status === 403) {
            throw new KeyUnavailable('permission denied for this key', 3600, true);
        }
        if ($status === 404) {
            throw new KeyUnavailable('model not available for this key', 3600, false);
        }
        if ($status >= 500) {
            throw new ModelUnavailable($status === 503 ? 'overloaded' : "server error $status", 120);
        }

        throw new AiException('Gemini error (' . $status . '): ' . mb_substr($msg, 0, 300));
    }

    /**
     * Lists models that support generateContent (first key). Used by the admin page.
     *
     * @throws AiException
     */
    public function listModels(): array
    {
        $key = $this->keys[0]['key'] ?? '';
        if ($key === '') {
            throw new AiException('No API key.');
        }
        try {
            $res = $this->http($key, 20)->get('models', ['query' => ['pageSize' => 200]]);
            $data = json_decode((string) $res->getBody(), true);
        } catch (RequestException $e) {
            throw new AiException('Gemini error: ' . $this->errorMessage($e));
        } catch (\Throwable $e) {
            throw new AiException('Could not reach Gemini: ' . $e->getMessage());
        }

        $out = [];
        foreach ($data['models'] ?? [] as $m) {
            if (!in_array('generateContent', $m['supportedGenerationMethods'] ?? [], true)) {
                continue;
            }
            $name = preg_replace('#^models/#', '', $m['name'] ?? '');
            if ($name === '' || preg_match('/embedding|tts|image|banana|lyria|robotics|transcribe|computer-use|deep-research|antigravity|gemma/i', $name)) {
                continue;
            }
            $out[$name] = $m['displayName'] ?? $name;
        }
        ksort($out);

        return $out;
    }

    /**
     * Quick health probe with the first key. Returns seconds taken and records usage.
     *
     * @throws AiException
     */
    public function probe(string $model): float
    {
        $key = $this->keys[0] ?? null;
        if (!$key) {
            throw new AiException('No API key.');
        }
        $t = microtime(true);
        try {
            $res = $this->http($key['key'], 30)->post('models/' . rawurlencode($model) . ':generateContent', ['json' => [
                'contents' => [['role' => 'user', 'parts' => [['text' => 'Reply with OK.']]]],
                'generationConfig' => ['maxOutputTokens' => 50],
            ]]);
            $data = json_decode((string) $res->getBody(), true);
            if ($key['id'] !== null && is_array($data['usageMetadata'] ?? null)) {
                KeyPool::recordSuccess($key['id'], $model, $data['usageMetadata']);
            }
        } catch (RequestException $e) {
            $status = $e->getResponse()?->getStatusCode();
            throw new AiException($status ? "HTTP $status: " . mb_substr($this->errorMessage($e), 0, 160) : 'no response within 30s');
        } catch (\Throwable $e) {
            throw new AiException('no response within 30s');
        }

        return round(microtime(true) - $t, 1);
    }

    private function errorMessage(RequestException $e): string
    {
        $body = $e->getResponse() ? (string) $e->getResponse()->getBody() : '';
        $json = json_decode($body, true);

        return (string) ($json['error']['message'] ?? $e->getMessage());
    }

    private function errorDetails(RequestException $e): array
    {
        $body = $e->getResponse() ? (string) $e->getResponse()->getBody() : '';
        $json = json_decode($body, true);

        return is_array($json['error']['details'] ?? null) ? $json['error']['details'] : [];
    }

    private function modelCoolKey(string $model): string
    {
        return 'volyxai:mcool:' . $model;
    }
}
