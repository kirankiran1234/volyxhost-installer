<?php

use Illuminate\Support\Facades\Schema;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Database\Migrations\Migration;

return new class () extends Migration {
    public function up(): void
    {
        Schema::create('file_bin_items', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('server_id');
            $table->unsignedInteger('user_id')->nullable();
            $table->string('batch', 40);
            $table->string('name', 255);
            // Directory the item lived in before it was deleted, e.g. "/plugins".
            $table->text('original_directory');
            // Where the item lives now, relative to the server root, e.g. ".bin/<batch>/0/<name>".
            $table->text('bin_path');
            $table->unsignedBigInteger('size')->default(0);
            $table->boolean('is_file')->default(true);
            $table->timestamps();

            $table->index(['server_id', 'batch']);
            $table->foreign('server_id')->references('id')->on('servers')->onDelete('cascade');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('file_bin_items');
    }
};
