<?php

use Illuminate\Support\Facades\Schema;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Database\Migrations\Migration;

/**
 * In-panel support tickets: customers open them from the "Help" button,
 * staff answer them from Admin → Support Tickets.
 */
return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasTable('bx_tickets')) {
            Schema::create('bx_tickets', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('user_id');
                $table->unsignedInteger('server_id')->nullable();
                $table->string('subject', 150);
                $table->string('category', 20)->default('general');
                $table->string('priority', 10)->default('normal');
                // open = waiting for staff, answered = waiting for the customer, closed.
                $table->string('status', 12)->default('open');
                $table->timestamp('last_reply_at')->nullable();
                $table->timestamp('last_staff_reply_at')->nullable();
                $table->timestamp('user_seen_at')->nullable();
                $table->timestamps();

                $table->index(['user_id', 'status']);
                $table->index(['status', 'last_reply_at']);
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
                $table->foreign('server_id')->references('id')->on('servers')->nullOnDelete();
            });
        }

        if (!Schema::hasTable('bx_ticket_messages')) {
            Schema::create('bx_ticket_messages', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('ticket_id');
                $table->unsignedInteger('user_id')->nullable();
                $table->boolean('is_staff')->default(false);
                $table->text('message');
                $table->timestamps();

                $table->index('ticket_id');
                $table->foreign('ticket_id')->references('id')->on('bx_tickets')->cascadeOnDelete();
                $table->foreign('user_id')->references('id')->on('users')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('bx_ticket_messages');
        Schema::dropIfExists('bx_tickets');
    }
};
