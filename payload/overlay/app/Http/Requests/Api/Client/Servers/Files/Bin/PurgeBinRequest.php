<?php

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Files\Bin;

use Pterodactyl\Models\Permission;
use Pterodactyl\Contracts\Http\ClientPermissionsRequest;
use Pterodactyl\Http\Requests\Api\Client\ClientApiRequest;

class PurgeBinRequest extends ClientApiRequest implements ClientPermissionsRequest
{
    public function permission(): string
    {
        return Permission::ACTION_FILE_DELETE;
    }

    public function rules(): array
    {
        return [
            'items' => 'sometimes|array|min:1',
            'items.*' => 'integer',
        ];
    }
}
