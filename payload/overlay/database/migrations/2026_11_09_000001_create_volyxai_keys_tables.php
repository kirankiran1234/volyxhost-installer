<?php

use Carbon\CarbonImmutable;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * VolyxHost AI: several Gemini API keys with priorities, and token usage per key.
 */
return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasTable('volyxai_keys')) {
            Schema::create('volyxai_keys', function (Blueprint $table) {
                $table->increments('id');
                $table->string('name', 60);
                $table->text('secret');
                $table->string('fingerprint', 64)->unique();
                $table->unsignedInteger('priority')->default(1);
                $table->boolean('enabled')->default(true);
                $table->unsignedBigInteger('daily_token_limit')->nullable();
                $table->unsignedInteger('daily_request_limit')->nullable();
                $table->string('last_error', 255)->nullable();
                $table->timestamp('last_error_at')->nullable();
                $table->timestamp('last_used_at')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('volyxai_key_usage')) {
            Schema::create('volyxai_key_usage', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('key_id');
                $table->date('day');
                $table->string('model', 100);
                $table->unsignedInteger('requests')->default(0);
                $table->unsignedInteger('failures')->default(0);
                $table->unsignedBigInteger('input_tokens')->default(0);
                $table->unsignedBigInteger('output_tokens')->default(0);
                $table->unsignedBigInteger('total_tokens')->default(0);
                $table->timestamps();

                $table->unique(['key_id', 'day', 'model']);
                $table->index(['day']);
                $table->foreign('key_id')->references('id')->on('volyxai_keys')->cascadeOnDelete();
            });
        }

        // Move the existing single key into the pool as the first key.
        $legacy = DB::table('settings')->where('key', 'volyxai::api_key')->value('value');
        if ($legacy && DB::table('volyxai_keys')->count() === 0) {
            try {
                $plain = decrypt($legacy);
            } catch (\Throwable) {
                $plain = '';
            }
            if ($plain !== '') {
                $now = CarbonImmutable::now();
                DB::table('volyxai_keys')->insert([
                    'name' => 'Primary key',
                    'secret' => $legacy,
                    'fingerprint' => hash('sha256', $plain),
                    'priority' => 1,
                    'enabled' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                DB::table('settings')->where('key', 'volyxai::api_key')->update(['value' => '']);
            }
        }
    }

    public function down(): void
    {
        // Keep keys on rollback by restoring the highest-priority one as the single key.
        if (Schema::hasTable('volyxai_keys')) {
            $first = DB::table('volyxai_keys')->orderBy('priority')->orderBy('id')->value('secret');
            if ($first) {
                DB::table('settings')->updateOrInsert(['key' => 'volyxai::api_key'], ['value' => $first]);
            }
        }
        Schema::dropIfExists('volyxai_key_usage');
        Schema::dropIfExists('volyxai_keys');
    }
};
