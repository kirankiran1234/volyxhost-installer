<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxai;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Pool of Gemini API keys: priority order, cooldowns after quota / credit
 * errors, optional daily limits, and exact token usage per key and model.
 */
class KeyPool
{
    private const COOL = 'volyxai:kc:';

    private static ?bool $ready = null;

    public static function ready(): bool
    {
        if (self::$ready === null) {
            try {
                self::$ready = Schema::hasTable('volyxai_keys') && Schema::hasTable('volyxai_key_usage');
            } catch (\Throwable) {
                self::$ready = false;
            }
        }

        return self::$ready;
    }

    public static function today(): string
    {
        return CarbonImmutable::now()->toDateString();
    }

    /** All keys in priority order (secrets stay encrypted). */
    public static function rows()
    {
        return self::ready()
            ? DB::table('volyxai_keys')->orderBy('priority')->orderBy('id')->get()
            : collect();
    }

    public static function decrypt(?string $secret): string
    {
        if (!$secret) {
            return '';
        }
        try {
            return (string) decrypt($secret);
        } catch (\Throwable) {
            return '';
        }
    }

    /** Whether at least one key is enabled. */
    public static function hasKeys(): bool
    {
        return self::ready() && DB::table('volyxai_keys')->where('enabled', true)->exists();
    }

    /** Today's totals per key: [key_id => ['requests' => n, 'tokens' => n]]. */
    public static function todayTotals(): array
    {
        if (!self::ready()) {
            return [];
        }

        return DB::table('volyxai_key_usage')
            ->where('day', self::today())
            ->groupBy('key_id')
            ->select('key_id', DB::raw('SUM(requests) as requests'), DB::raw('SUM(total_tokens) as tokens'))
            ->get()
            ->mapWithKeys(fn ($r) => [(int) $r->key_id => ['requests' => (int) $r->requests, 'tokens' => (int) $r->tokens]])
            ->all();
    }

    /** Reason the key is over its own daily limit, or null. */
    public static function overLimit(object $row, array $totals): ?string
    {
        $t = $totals[(int) $row->id] ?? ['requests' => 0, 'tokens' => 0];
        if ($row->daily_token_limit && $t['tokens'] >= (int) $row->daily_token_limit) {
            return 'daily token limit reached';
        }
        if ($row->daily_request_limit && $t['requests'] >= (int) $row->daily_request_limit) {
            return 'daily request limit reached';
        }

        return null;
    }

    /**
     * Keys the AI may use right now, in priority order.
     *
     * @return array<int, array{id: int, name: string, key: string}>
     */
    public static function candidates(): array
    {
        $totals = self::todayTotals();
        $out = [];
        foreach (self::rows() as $row) {
            if (!$row->enabled || self::overLimit($row, $totals)) {
                continue;
            }
            $plain = self::decrypt($row->secret);
            if ($plain !== '') {
                $out[] = ['id' => (int) $row->id, 'name' => (string) $row->name, 'key' => $plain];
            }
        }

        return $out;
    }

    // ------------------------------------------------------------------
    // Cooldowns (kept in the cache so they expire on their own)
    // ------------------------------------------------------------------

    /** @return array{reason: string, until: int}|null */
    public static function cooling(int $id, ?string $model = null): ?array
    {
        $value = Cache::get(self::COOL . $id . ($model ? ':' . $model : ''));

        return is_array($value) && ($value['until'] ?? 0) > time() ? $value : null;
    }

    /** Key-wide cooldown, or the cooldown for one model on this key. */
    public static function cool(int $id, ?string $model, int $seconds, string $reason): void
    {
        $seconds = max(30, $seconds);
        $value = ['reason' => $reason, 'until' => time() + $seconds, 'model' => $model];
        Cache::put(self::COOL . $id . ($model ? ':' . $model : ''), $value, $seconds);

        if ($model) {
            $models = Cache::get(self::COOL . $id . ':models', []);
            $models[$model] = $value['until'];
            Cache::put(self::COOL . $id . ':models', $models, 2 * 86400);
        }
    }

    /** Active model cooldowns on a key: [model => ['reason' => .., 'until' => ..]]. */
    public static function modelCooldowns(int $id): array
    {
        $out = [];
        foreach (array_keys(Cache::get(self::COOL . $id . ':models', [])) as $model) {
            if ($c = self::cooling($id, $model)) {
                $out[$model] = $c;
            }
        }

        return $out;
    }

    public static function clearCooldowns(int $id): void
    {
        Cache::forget(self::COOL . $id);
        foreach (array_keys(Cache::get(self::COOL . $id . ':models', [])) as $model) {
            Cache::forget(self::COOL . $id . ':' . $model);
        }
        Cache::forget(self::COOL . $id . ':models');
    }

    // ------------------------------------------------------------------
    // Usage
    // ------------------------------------------------------------------

    /** Records a successful request with the token counts Gemini reported. */
    public static function recordSuccess(int $id, string $model, array $usage): void
    {
        if (!self::ready()) {
            return;
        }
        $input = (int) ($usage['promptTokenCount'] ?? 0) + (int) ($usage['toolUsePromptTokenCount'] ?? 0);
        $output = (int) ($usage['candidatesTokenCount'] ?? 0) + (int) ($usage['thoughtsTokenCount'] ?? 0);
        $total = (int) ($usage['totalTokenCount'] ?? ($input + $output));

        self::bump($id, $model, ['requests' => 1, 'input_tokens' => $input, 'output_tokens' => $output, 'total_tokens' => $total]);
        DB::table('volyxai_keys')->where('id', $id)->update(['last_used_at' => CarbonImmutable::now()]);
    }

    public static function recordFailure(int $id, string $model, string $reason): void
    {
        if (!self::ready()) {
            return;
        }
        self::bump($id, $model, ['failures' => 1]);
        DB::table('volyxai_keys')->where('id', $id)->update([
            'last_error' => mb_substr($model . ': ' . $reason, 0, 255),
            'last_error_at' => CarbonImmutable::now(),
        ]);
    }

    private static function bump(int $id, string $model, array $add): void
    {
        $day = self::today();
        $now = CarbonImmutable::now();
        $model = mb_substr($model, 0, 100);

        DB::table('volyxai_key_usage')->insertOrIgnore([
            'key_id' => $id, 'day' => $day, 'model' => $model,
            'requests' => 0, 'failures' => 0, 'input_tokens' => 0, 'output_tokens' => 0, 'total_tokens' => 0,
            'created_at' => $now, 'updated_at' => $now,
        ]);

        $set = ['updated_at' => $now];
        foreach ($add as $column => $value) {
            $set[$column] = DB::raw($column . ' + ' . max(0, (int) $value));
        }
        DB::table('volyxai_key_usage')->where('key_id', $id)->where('day', $day)->where('model', $model)->update($set);
    }

    /** Seconds until Gemini's daily quotas reset (midnight Pacific time). */
    public static function secondsToQuotaReset(): int
    {
        $now = CarbonImmutable::now('America/Los_Angeles');

        return (int) $now->diffInSeconds($now->addDay()->startOfDay()) + 60;
    }
}
