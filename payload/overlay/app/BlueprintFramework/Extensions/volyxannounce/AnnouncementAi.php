<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxannounce;

use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/**
 * Asks Google Gemini to turn an admin's rough notes into announcement content
 * (structured JSON). The email design itself is AnnouncementMail's template.
 */
class AnnouncementAi
{
    private const API = 'https://generativelanguage.googleapis.com/v1beta';

    private const SYSTEM = <<<'TXT'
You are the copywriter and email designer for VolyxHost, an Indian game server hosting company
(Minecraft and other game servers). Game panel: https://gp.volyxhost.com - website: https://volyxhost.com -
billing: https://billing.volyxhost.com.

Turn the admin's rough notes into a polished announcement email for every user of the game panel.

Rules:
- Keep the facts exactly as given. Never invent dates, times, prices, discount codes, features or links.
- Warm, clear and confident. Short paragraphs (1-3 sentences, 1-4 paragraphs). Use **bold** for the key facts.
- subject: max 60 characters, starts with one fitting emoji. preheader: max 90 characters, adds to the subject.
- badge: 1-3 words, e.g. "NEW FEATURE", "MAINTENANCE", "SPECIAL OFFER", "IMPORTANT UPDATE".
- emoji: one emoji that fits the announcement.
- accent: a hex colour that fits: maintenance #F59E0B, outage/urgent #EF4444, offer/sale #EC4899,
  new feature #22C55E, update/news #7C5CFF, event/giveaway #3B82F6.
- headline: max 8 words. subheadline: one short sentence.
- highlights: 0-4 short cards (icon = one emoji, title max 5 words, text max 20 words) only when they help.
- info_box: key details people must not miss (time window, code, what to do). Empty title and text if not needed.
- cta_text: 2-4 words. cta_url: the link from the notes if one is given, otherwise https://gp.volyxhost.com.
- closing: one friendly sentence. Do not sign off with a name (the template adds "Team VolyxHost").
TXT;

    private const SCHEMA = [
        'type' => 'OBJECT',
        'properties' => [
            'subject' => ['type' => 'STRING'],
            'preheader' => ['type' => 'STRING'],
            'badge' => ['type' => 'STRING'],
            'emoji' => ['type' => 'STRING'],
            'accent' => ['type' => 'STRING'],
            'headline' => ['type' => 'STRING'],
            'subheadline' => ['type' => 'STRING'],
            'paragraphs' => ['type' => 'ARRAY', 'items' => ['type' => 'STRING']],
            'highlights' => ['type' => 'ARRAY', 'items' => [
                'type' => 'OBJECT',
                'properties' => ['icon' => ['type' => 'STRING'], 'title' => ['type' => 'STRING'], 'text' => ['type' => 'STRING']],
                'required' => ['icon', 'title', 'text'],
            ]],
            'info_box' => ['type' => 'OBJECT', 'properties' => ['title' => ['type' => 'STRING'], 'text' => ['type' => 'STRING']]],
            'cta_text' => ['type' => 'STRING'],
            'cta_url' => ['type' => 'STRING'],
            'closing' => ['type' => 'STRING'],
        ],
        'required' => ['subject', 'preheader', 'badge', 'emoji', 'accent', 'headline', 'subheadline', 'paragraphs', 'cta_text', 'cta_url', 'closing'],
    ];


    private static function groqClient(string $key)
    {
        return Http::withToken($key)->acceptJson()->connectTimeout(5)->timeout(25);
    }

    private static function groqSchema(array $schema): array
    {
        $schema['type'] = strtolower($schema['type']);
        if (isset($schema['properties'])) {
            foreach ($schema['properties'] as &$property) {
                $property = self::groqSchema($property);
            }
            unset($property);
            $schema['required'] = array_keys($schema['properties']);
            $schema['additionalProperties'] = false;
        }
        if (isset($schema['items'])) $schema['items'] = self::groqSchema($schema['items']);
        return $schema;
    }

    private static function groqGenerate(string $key, string $model, string $prompt): array
    {
        $response = self::groqClient($key)->post('https://api.groq.com/openai/v1/chat/completions', [
            'model' => $model,
            'messages' => [
                ['role' => 'system', 'content' => self::SYSTEM],
                ['role' => 'user', 'content' => $prompt],
            ],
            'max_completion_tokens' => 4096,
            'response_format' => ['type' => 'json_schema', 'json_schema' => [
                'name' => 'announcement', 'strict' => true, 'schema' => self::groqSchema(self::SCHEMA),
            ]],
        ]);
        if (!$response->successful()) {
            throw new \RuntimeException('Groq: ' . mb_substr(str_replace($key, '[redacted]', (string) ($response->json('error.message') ?: 'HTTP '.$response->status())), 0, 300));
        }
        $data = json_decode((string) $response->json('choices.0.message.content'), true);
        if (!is_array($data) || empty($data['subject']) || !is_array($data['paragraphs'] ?? null)) {
            throw new \RuntimeException('Groq returned an incomplete announcement. Please try again.');
        }
        return AnnouncementMail::normalize($data);
    }

    private static function client(string $key)
    {
        return Http::withHeaders(['x-goog-api-key' => $key])->acceptJson();
    }

    private static function error(Response $response): \RuntimeException
    {
        $message = $response->json('error.message') ?: ('HTTP ' . $response->status());

        return new \RuntimeException('Gemini: ' . mb_substr((string) $message, 0, 300));
    }

    /**
     * @return array<int, array{id: string, name: string}> models that can write text
     */
    public static function models(string $key): array
    {
        if (str_starts_with($key, 'gsk_')) {
            $response = self::groqClient($key)->get('https://api.groq.com/openai/v1/models');
            if (!$response->successful()) {
                throw new \RuntimeException('Groq: ' . mb_substr(str_replace($key, '[redacted]', (string) ($response->json('error.message') ?: 'HTTP '.$response->status())), 0, 300));
            }
            $models = [];
            foreach ((array) $response->json('data', []) as $model) {
                if (in_array($model['id'], ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'], true)) {
                    $models[] = ['id' => $model['id'], 'name' => $model['id']];
                }
            }
            return $models;
        }
        $response = self::client($key)->timeout(20)->get(self::API . '/models', ['pageSize' => 200]);
        if (!$response->successful()) {
            throw self::error($response);
        }

        $models = [];
        foreach ((array) $response->json('models', []) as $model) {
            $id = substr((string) ($model['name'] ?? ''), strlen('models/'));
            if (str_starts_with($id, 'gemini') && in_array('generateContent', $model['supportedGenerationMethods'] ?? [], true)) {
                $models[] = ['id' => $id, 'name' => (string) ($model['displayName'] ?? $id)];
            }
        }

        return $models;
    }

    /**
     * $input: brief, type, tone, language, link, and optionally previous (content array) + tweak.
     */
    public static function generate(string $key, string $model, array $input): array
    {
        $prompt = "Type: {$input['type']}\nTone: {$input['tone']}\nWrite it in: {$input['language']}\n"
            . 'Button link (optional): ' . ($input['link'] ?: 'none given') . "\n\nNotes from the admin:\n" . $input['brief'];
        if (!empty($input['previous']) && !empty($input['tweak'])) {
            $prompt .= "\n\nThis is the current version:\n" . json_encode($input['previous'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)
                . "\n\nChange it like this, and keep everything else: " . $input['tweak'];
        }

        if (str_starts_with($key, 'gsk_')) return self::groqGenerate($key, $model, $prompt);

        $response = self::client($key)->connectTimeout(5)->timeout(15)->retry(3, 1000, function ($exception) {
            return $exception instanceof \Illuminate\Http\Client\RequestException
                && in_array($exception->response->status(), [502, 503, 504], true);
        }, throw: false)->post(self::API . '/models/' . rawurlencode($model) . ':generateContent', [
            'systemInstruction' => ['parts' => [['text' => self::SYSTEM]]],
            'contents' => [['role' => 'user', 'parts' => [['text' => $prompt]]]],
            'generationConfig' => [
                'temperature' => 0.9,
                'responseMimeType' => 'application/json',
                'responseSchema' => self::SCHEMA,
            ],
        ]);
        if (!$response->successful()) {
            throw self::error($response);
        }

        $text = '';
        foreach ((array) $response->json('candidates.0.content.parts', []) as $part) {
            if (empty($part['thought'])) {
                $text .= (string) ($part['text'] ?? '');
            }
        }
        $data = json_decode($text, true);
        if (!is_array($data)) {
            $reason = $response->json('candidates.0.finishReason') ?: $response->json('promptFeedback.blockReason');
            throw new \RuntimeException('The AI answer could not be read' . ($reason ? " ({$reason})" : '') . '. Please try again.');
        }

        return AnnouncementMail::normalize($data);
    }
}
