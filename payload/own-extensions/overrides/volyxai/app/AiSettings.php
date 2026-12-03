<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxai;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Contracts\Repository\SettingsRepositoryInterface;
use Pterodactyl\Models\User;

/**
 * Central place for Volyx AI settings, quota / timer logic and usage accounting.
 */
class AiSettings
{
    public const PREFIX = 'volyxai::';

    public const DEFAULTS = [
        'enabled' => '1',
        'api_key' => '',
        'model' => 'gemini-3.5-flash',
        'fallback_models' => 'gemini-3.5-flash,gemini-3.1-flash-lite,gemini-flash-latest',
        'period' => 'daily',
        'default_minutes' => '30',
        'admin_unlimited' => '1',
        'temperature' => '0.4',
        'max_steps' => '12',
        'allow_downloads' => '1',
        'extra_prompt' => '',
        'assistant_name' => 'VolyxHost AI',
    ];

    /** Max seconds credited per heartbeat (client pings every ~30s). */
    public const MAX_TICK = 40;

    private array $cache = [];

    public function __construct(private SettingsRepositoryInterface $settings)
    {
    }

    public function get(string $key): string
    {
        if (array_key_exists($key, $this->cache)) {
            return $this->cache[$key];
        }
        $value = $this->settings->get(self::PREFIX . $key, self::DEFAULTS[$key] ?? '');

        return $this->cache[$key] = (string) ($value ?? (self::DEFAULTS[$key] ?? ''));
    }

    public function set(string $key, ?string $value): void
    {
        $this->settings->set(self::PREFIX . $key, $value ?? '');
        $this->cache[$key] = (string) ($value ?? '');
    }

    /** First usable key (used for listing models). Falls back to the old single key. */
    public function apiKey(): string
    {
        if (KeyPool::ready()) {
            $first = KeyPool::candidates()[0]['key'] ?? null;
            if ($first !== null) {
                return $first;
            }
            $row = KeyPool::rows()->firstWhere('enabled', true);

            return $row ? KeyPool::decrypt($row->secret) : '';
        }

        $raw = $this->get('api_key');
        if ($raw === '') {
            return '';
        }
        try {
            return decrypt($raw);
        } catch (\Throwable) {
            return '';
        }
    }

    /**
     * Keys the AI may use right now, highest priority first.
     *
     * @return array<int, array{id: ?int, name: string, key: string}>
     */
    public function keys(): array
    {
        if (KeyPool::ready()) {
            return KeyPool::candidates();
        }
        $legacy = $this->apiKey();

        return $legacy === '' ? [] : [['id' => null, 'name' => 'API key', 'key' => $legacy]];
    }

    public function setApiKey(string $plain): void
    {
        $this->set('api_key', $plain === '' ? '' : encrypt($plain));
    }

    public function enabled(): bool
    {
        return $this->get('enabled') === '1';
    }

    public function configured(): bool
    {
        return KeyPool::ready() ? KeyPool::hasKeys() : $this->apiKey() !== '';
    }

    public function model(): string
    {
        $m = trim($this->get('model'));

        return $m !== '' ? $m : self::DEFAULTS['model'];
    }

    /** @return string[] */
    public function fallbackModels(): array
    {
        return array_values(array_filter(array_map('trim', explode(',', $this->get('fallback_models')))));
    }

    public function client(): GeminiClient
    {
        return new GeminiClient($this->keys(), $this->model(), $this->fallbackModels());
    }

    public function assistantName(): string
    {
        $n = trim($this->get('assistant_name'));

        return $n !== '' ? $n : 'VolyxHost AI';
    }

    // ------------------------------------------------------------------
    // Quota / timer
    // ------------------------------------------------------------------

    public function period(): string
    {
        $p = $this->get('period');

        return in_array($p, ['daily', 'weekly', 'monthly', 'lifetime'], true) ? $p : 'daily';
    }

    /** @return array{0: ?CarbonImmutable, 1: ?CarbonImmutable} [start, resetsAt] */
    public function periodWindow(): array
    {
        $now = CarbonImmutable::now();

        return match ($this->period()) {
            'weekly' => [$now->startOfWeek(), $now->startOfWeek()->addWeek()],
            'monthly' => [$now->startOfMonth(), $now->startOfMonth()->addMonth()],
            'lifetime' => [null, null],
            default => [$now->startOfDay(), $now->startOfDay()->addDay()],
        };
    }

    /**
     * Returns the limit in minutes for the user: -1 = unlimited, 0 = blocked, >0 minutes.
     */
    public function limitMinutesFor(User $user): int
    {
        if ($user->root_admin && $this->get('admin_unlimited') === '1') {
            return -1;
        }

        $override = DB::table('volyxai_limits')->where('user_id', $user->id)->value('minutes');
        if ($override !== null) {
            return (int) $override;
        }

        return (int) $this->get('default_minutes');
    }

    public function usedSeconds(User $user): int
    {
        [$start] = $this->periodWindow();
        $q = DB::table('volyxai_usage')->where('user_id', $user->id);
        if ($start) {
            $q->where('day', '>=', $start->toDateString());
        }

        return (int) $q->sum('seconds');
    }

    public function usage(User $user): array
    {
        $limit = $this->limitMinutesFor($user);
        $used = $this->usedSeconds($user);
        [, $resets] = $this->periodWindow();

        return [
            'unlimited' => $limit < 0,
            'blocked' => $limit === 0,
            'limit_seconds' => $limit < 0 ? null : $limit * 60,
            'used_seconds' => $used,
            'remaining_seconds' => $limit < 0 ? null : max(0, $limit * 60 - $used),
            'period' => $this->period(),
            'resets_at' => $resets?->toIso8601String(),
        ];
    }

    public function hasTimeLeft(User $user): bool
    {
        $u = $this->usage($user);

        return $u['unlimited'] || ($u['remaining_seconds'] ?? 0) > 0;
    }

    /**
     * Credit active time since the last heartbeat (capped) to the user's usage.
     */
    public function tick(User $user, int $minimum = 0): void
    {
        $key = 'volyxai:ping:' . $user->id;
        $now = time();
        $last = Cache::get($key);
        Cache::put($key, $now, 600);

        $elapsed = $last ? max(0, min(self::MAX_TICK, $now - (int) $last)) : 0;
        $elapsed = max($elapsed, $minimum);
        if ($elapsed > 0) {
            $this->addUsage($user, seconds: $elapsed);
        }
    }

    public function addUsage(User $user, int $seconds = 0, int $messages = 0, int $tokens = 0): void
    {
        $day = CarbonImmutable::now()->toDateString();
        $now = CarbonImmutable::now();

        DB::table('volyxai_usage')->insertOrIgnore([
            'user_id' => $user->id,
            'day' => $day,
            'seconds' => 0,
            'messages' => 0,
            'tokens' => 0,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        DB::table('volyxai_usage')
            ->where('user_id', $user->id)
            ->where('day', $day)
            ->update([
                'seconds' => DB::raw('seconds + ' . max(0, $seconds)),
                'messages' => DB::raw('messages + ' . max(0, $messages)),
                'tokens' => DB::raw('tokens + ' . max(0, $tokens)),
                'updated_at' => $now,
            ]);
    }
}
