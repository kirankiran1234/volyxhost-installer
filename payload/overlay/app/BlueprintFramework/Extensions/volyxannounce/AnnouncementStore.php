<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxannounce;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Pterodactyl\Models\User;

/**
 * Storage for the announcement feature:
 * - table volyx_announcements: every announcement sent, with live counters;
 * - table volyx_announcement_optouts: users who clicked "unsubscribe";
 * - settings rows volyxannounce::* : the Gemini key (encrypted) and model.
 */
class AnnouncementStore
{
    public const TABLE = 'volyx_announcements';
    public const OPTOUTS = 'volyx_announcement_optouts';
    public const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
    public const AUDIENCES = ['all' => 'All users', 'servers' => 'Users with a server', 'admins' => 'Admins only'];

    public static function ensureTables(): void
    {
        if (!Schema::hasTable(self::TABLE)) {
            Schema::create(self::TABLE, function (Blueprint $table) {
                $table->increments('id');
                $table->string('subject', 191);
                $table->longText('content');
                $table->text('prompt')->nullable();
                $table->string('audience', 16);
                $table->string('status', 16)->default('sending');
                $table->unsignedInteger('recipients')->default(0);
                $table->unsignedInteger('sent')->default(0);
                $table->unsignedInteger('failed')->default(0);
                $table->unsignedInteger('skipped')->default(0);
                $table->unsignedInteger('created_by')->nullable();
                $table->timestamps();
            });
        }
        if (!Schema::hasTable(self::OPTOUTS)) {
            Schema::create(self::OPTOUTS, function (Blueprint $table) {
                $table->unsignedInteger('user_id')->primary();
                $table->timestamp('created_at')->nullable();
            });
        }
    }

    // ---- settings

    private static function setting(string $name): ?string
    {
        $value = DB::table('settings')->where('key', 'volyxannounce::' . $name)->value('value');

        return is_string($value) && $value !== '' ? $value : null;
    }

    private static function setSetting(string $name, ?string $value): void
    {
        if ($value === null) {
            DB::table('settings')->where('key', 'volyxannounce::' . $name)->delete();

            return;
        }
        DB::table('settings')->updateOrInsert(['key' => 'volyxannounce::' . $name], ['value' => $value]);
    }

    public static function geminiKey(): ?string
    {
        $stored = self::setting('gemini_key');
        if ($stored === null) {
            return null;
        }
        try {
            return Crypt::decryptString($stored);
        } catch (\Throwable $e) {
            return null;
        }
    }

    public static function setGeminiKey(?string $key): void
    {
        self::setSetting('gemini_key', $key === null ? null : Crypt::encryptString($key));
    }

    // "…qxrew" - enough to recognise the key without showing it.
    public static function keyHint(): ?string
    {
        $key = self::geminiKey();

        return $key === null ? null : '…' . substr($key, -5);
    }

    public static function model(): string
    {
        return self::setting('gemini_model') ?? self::DEFAULT_MODEL;
    }

    public static function setModel(string $model): void
    {
        self::setSetting('gemini_model', $model);
    }

    // ---- recipients

    public static function optedOut(int $userId): bool
    {
        return DB::table(self::OPTOUTS)->where('user_id', $userId)->exists();
    }

    public static function optOut(int $userId): void
    {
        DB::table(self::OPTOUTS)->updateOrInsert(['user_id' => $userId], ['created_at' => now()]);
    }

    public static function recipients(string $audience)
    {
        $query = User::query()->whereNotIn('id', DB::table(self::OPTOUTS)->select('user_id'));
        if ($audience === 'servers') {
            $query->has('servers');
        } elseif ($audience === 'admins') {
            $query->where('root_admin', true);
        }

        return $query;
    }

    public static function counts(): array
    {
        $counts = [];
        foreach (array_keys(self::AUDIENCES) as $audience) {
            $counts[$audience] = self::recipients($audience)->count();
        }
        $counts['optedOut'] = DB::table(self::OPTOUTS)->count();

        return $counts;
    }
}
