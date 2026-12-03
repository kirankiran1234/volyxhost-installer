<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxtimer;

use Illuminate\Support\Facades\DB;

/**
 * One timer per server, kept in the panel's settings table under
 * "volyxtimer::server_<id>" as JSON:
 *   expires_at, starts_at, status, renew_url, updated_at,
 *   source ("whmcs" or "manual"), suspended_by_timer (manual timers only).
 */
class VolyxTimerStore
{
    public const KEY_PREFIX = 'volyxtimer::server_';

    public static function get(int $serverId): ?array
    {
        $value = DB::table('settings')->where('key', self::KEY_PREFIX . $serverId)->value('value');
        $data = is_string($value) ? json_decode($value, true) : null;

        return is_array($data) ? $data : null;
    }

    /**
     * @return array<int, array> timers keyed by server id
     */
    public static function all(): array
    {
        $timers = [];
        foreach (DB::table('settings')->where('key', 'like', 'volyxtimer::server%')->get() as $row) {
            $data = json_decode($row->value, true);
            if (is_array($data)) {
                $timers[(int) substr($row->key, strlen(self::KEY_PREFIX))] = $data;
            }
        }

        return $timers;
    }

    public static function put(int $serverId, array $data): void
    {
        $data['updated_at'] = now()->toAtomString();
        DB::table('settings')->updateOrInsert(
            ['key' => self::KEY_PREFIX . $serverId],
            ['value' => json_encode($data)],
        );
    }

    public static function forget(int $serverId): void
    {
        DB::table('settings')->where('key', self::KEY_PREFIX . $serverId)->delete();
    }

    public static function parseDate($value): ?string
    {
        if (!is_string($value) || $value === '') {
            return null;
        }

        try {
            return (new \DateTimeImmutable($value))->format(DATE_ATOM);
        } catch (\Throwable $e) {
            return null;
        }
    }

    public static function cleanUrl($value): string
    {
        $url = trim((string) $value);

        return filter_var($url, FILTER_VALIDATE_URL) && stripos($url, 'https://') === 0 ? $url : '';
    }
}
