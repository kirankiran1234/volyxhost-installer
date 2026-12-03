<?php

namespace Pterodactyl\Models;

use Illuminate\Database\Eloquent\Model as EloquentModel;

/**
 * A file or directory that was deleted from a server's file manager and is
 * currently sitting in that server's bin (the ".bin" directory in its root).
 *
 * @property int $id
 * @property int $server_id
 * @property int|null $user_id
 * @property string $batch
 * @property string $name
 * @property string $original_directory
 * @property string $bin_path
 * @property int $size
 * @property bool $is_file
 * @property \Illuminate\Support\Carbon $created_at
 * @property \Illuminate\Support\Carbon $updated_at
 */
class FileBinItem extends EloquentModel
{
    protected $table = 'file_bin_items';

    protected $guarded = ['id'];

    protected $casts = [
        'server_id' => 'int',
        'user_id' => 'int',
        'size' => 'int',
        'is_file' => 'bool',
    ];
}
