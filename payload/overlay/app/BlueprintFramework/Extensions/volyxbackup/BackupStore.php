<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxbackup;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Pterodactyl\Models\Server;

/**
 * Settings and history for the Google Drive backups.
 * - settings rows volyxbackup::* (Google client secret and refresh token are encrypted);
 * - table volyx_backup_runs: one row per daily / manual run;
 * - table volyx_backup_items: one row per server in a run (live status).
 */
class BackupStore
{
    public const RUNS = 'volyx_backup_runs';
    public const ITEMS = 'volyx_backup_items';
    public const FOLDER_NAME = 'SERVER BACKUP';
    public const CALLBACK_PATH = '/extensions/volyxbackup/admin/oauth/callback';

    public static function ensureTables(): void
    {
        if (!Schema::hasTable(self::RUNS)) {
            Schema::create(self::RUNS, function (Blueprint $table) {
                $table->increments('id');
                $table->string('trigger', 16);
                $table->string('status', 16)->default('running');
                $table->unsignedInteger('total')->default(0);
                $table->unsignedInteger('ok')->default(0);
                $table->unsignedInteger('failed')->default(0);
                $table->text('error')->nullable();
                $table->timestamp('started_at')->nullable();
                $table->timestamp('finished_at')->nullable();
            });
        }
        if (!Schema::hasTable(self::ITEMS)) {
            Schema::create(self::ITEMS, function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('run_id')->index();
                $table->unsignedInteger('server_id');
                $table->string('server_name', 191);
                $table->string('server_short', 16);
                $table->string('node_name', 191)->default('');
                $table->string('status', 16)->default('queued');
                $table->unsignedBigInteger('bytes')->default(0);
                $table->unsignedBigInteger('uploaded')->default(0);
                $table->string('drive_file_id', 191)->nullable();
                $table->string('drive_link', 512)->nullable();
                $table->text('error')->nullable();
                $table->timestamp('started_at')->nullable();
                $table->timestamp('finished_at')->nullable();
            });
        }
    }

    // ---- settings

    public static function get(string $name, ?string $default = null): ?string
    {
        $value = DB::table('settings')->where('key', 'volyxbackup::' . $name)->value('value');

        return is_string($value) && $value !== '' ? $value : $default;
    }

    public static function put(string $name, ?string $value): void
    {
        if ($value === null || $value === '') {
            DB::table('settings')->where('key', 'volyxbackup::' . $name)->delete();

            return;
        }
        DB::table('settings')->updateOrInsert(['key' => 'volyxbackup::' . $name], ['value' => $value]);
    }

    public static function secret(string $name): ?string
    {
        $stored = self::get($name);
        if ($stored === null) {
            return null;
        }
        try {
            return Crypt::decryptString($stored);
        } catch (\Throwable $e) {
            return null;
        }
    }

    public static function putSecret(string $name, ?string $value): void
    {
        self::put($name, $value === null || $value === '' ? null : Crypt::encryptString($value));
    }

    public static function connected(): bool
    {
        return self::secret('refresh_token') !== null;
    }

    public static function time(): string
    {
        $time = self::get('time', '03:00');

        return preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $time) ? $time : '03:00';
    }

    public static function selection(): array
    {
        $selection = json_decode(self::get('selection', '') ?? '', true);
        $selection = is_array($selection) ? $selection : [];

        return [
            'mode' => in_array($selection['mode'] ?? '', ['all', 'nodes', 'servers'], true) ? $selection['mode'] : 'all',
            'nodes' => array_values(array_map('intval', (array) ($selection['nodes'] ?? []))),
            'servers' => array_values(array_map('intval', (array) ($selection['servers'] ?? []))),
        ];
    }

    public static function redirectUri(): string
    {
        return rtrim((string) config('app.url'), '/') . self::CALLBACK_PATH;
    }

    public static function selectedServers()
    {
        $selection = self::selection();
        $query = Server::query()->with('node')->orderBy('name');
        if ($selection['mode'] === 'nodes') {
            $query->whereIn('node_id', $selection['nodes'] ?: [0]);
        } elseif ($selection['mode'] === 'servers') {
            $query->whereIn('id', $selection['servers'] ?: [0]);
        }

        return $query->get();
    }

    // ---- schedule

    // True when the scheduler should start a run now (checked every minute).
    public static function isDue(): bool
    {
        if (!self::connected()) {
            return false;
        }
        if (self::get('run_requested') === '1') {
            return true;
        }
        $now = now();

        return self::get('enabled') === '1'
            && $now->format('H:i') >= self::time()
            && self::get('last_scheduled_date') !== $now->toDateString();
    }

    public static function markStarted(): string
    {
        $manual = self::get('run_requested') === '1';
        self::put('run_requested', null);
        self::put('cancel', null);
        if (now()->format('H:i') >= self::time()) {
            self::put('last_scheduled_date', now()->toDateString());
        }

        return $manual ? 'manual' : 'schedule';
    }

    public static function nextRun(): ?string
    {
        if (self::get('enabled') !== '1') {
            return null;
        }
        [$hour, $minute] = array_map('intval', explode(':', self::time()));
        $next = now()->setTime($hour, $minute);
        if ($next->isPast() || self::get('last_scheduled_date') === now()->toDateString()) {
            $next = $next->addDay();
        }

        return $next->toAtomString();
    }
}
