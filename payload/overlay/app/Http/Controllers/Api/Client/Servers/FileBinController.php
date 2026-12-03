<?php

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Http\Response;
use Pterodactyl\Models\Server;
use Illuminate\Http\JsonResponse;
use Pterodactyl\Models\FileBinItem;
use Pterodactyl\Services\Files\FileBinService;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Http\Requests\Api\Client\Servers\Files\ListFilesRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Files\Bin\PurgeBinRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Files\Bin\RestoreBinRequest;

class FileBinController extends ClientApiController
{
    public function __construct(private FileBinService $binService)
    {
        parent::__construct();
    }

    /**
     * Lists the files in the server's bin along with how full it is.
     */
    public function index(ListFilesRequest $request, Server $server): array
    {
        $items = $this->binService->items($server);

        return [
            'object' => 'list',
            'data' => $items->map(fn (FileBinItem $item) => [
                'object' => 'bin_item',
                'attributes' => [
                    'id' => $item->id,
                    'name' => $item->name,
                    'directory' => $item->original_directory,
                    'size' => $item->size,
                    'is_file' => $item->is_file,
                    'deleted_at' => $item->created_at->toAtomString(),
                ],
            ])->values()->all(),
            'meta' => [
                'used' => (int) $items->sum('size'),
                'capacity' => $this->binService->capacity(),
            ],
        ];
    }

    /**
     * Restores items from the bin to where they were deleted from.
     */
    public function restore(RestoreBinRequest $request, Server $server): JsonResponse
    {
        $this->binService->restore($server, $request->input('items'));

        return new JsonResponse([], Response::HTTP_NO_CONTENT);
    }

    /**
     * Permanently deletes items from the bin.
     */
    public function purge(PurgeBinRequest $request, Server $server): JsonResponse
    {
        $this->binService->purge($server, $request->input('items'));

        return new JsonResponse([], Response::HTTP_NO_CONTENT);
    }

    /**
     * Permanently deletes everything in the bin.
     */
    public function empty(PurgeBinRequest $request, Server $server): JsonResponse
    {
        $this->binService->empty($server);

        return new JsonResponse([], Response::HTTP_NO_CONTENT);
    }
}
