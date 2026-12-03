<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxtimer;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;

/**
 * Application API (key of a root admin):
 * - WHMCS sends renew dates for the servers it bills (WHMCS suspends those itself);
 * - the Discord bot sets manual expiry dates on servers it creates.
 */
class VolyxTimerController extends Controller
{
    public function __construct(private VolyxTimerEnforcer $enforcer)
    {
    }

    // Manual expiry for a server that is not billed through WHMCS. Empty expires_at removes it.
    public function manual(Request $request, int $serverId): JsonResponse
    {
        $server = Server::query()->find($serverId);
        if (!$server) {
            return new JsonResponse(['error' => 'server_not_found'], 404);
        }
        if (!empty($server->external_id)) {
            return new JsonResponse(['error' => 'billed_through_whmcs'], 409);
        }

        try {
            $timer = $this->enforcer->setManual($server, (string) $request->input('expires_at', ''), (string) $request->input('renew_url', ''));
        } catch (\InvalidArgumentException $e) {
            return new JsonResponse(['error' => 'invalid_expires_at'], 422);
        }

        return new JsonResponse(['ok' => true, 'timer' => $timer]);
    }

    public function update(Request $request, string $externalId): JsonResponse
    {
        $server = Server::query()->where('external_id', $externalId)->first();
        if (!$server) {
            return new JsonResponse(['error' => 'server_not_found'], 404);
        }

        $expiresAt = VolyxTimerStore::parseDate($request->input('expires_at'));
        if ($expiresAt === null) {
            return new JsonResponse(['error' => 'invalid_expires_at'], 422);
        }

        $data = [
            'expires_at' => $expiresAt,
            'starts_at' => VolyxTimerStore::parseDate($request->input('starts_at')),
            'status' => substr(preg_replace('/[^A-Za-z ]/', '', (string) $request->input('status', '')), 0, 32),
            'renew_url' => VolyxTimerStore::cleanUrl($request->input('renew_url', '')),
            'source' => 'whmcs',
        ];
        VolyxTimerStore::put($server->id, $data);

        return new JsonResponse(['ok' => true, 'server' => $server->uuidShort] + $data);
    }

    public function destroy(string $externalId): JsonResponse
    {
        $server = Server::query()->where('external_id', $externalId)->first();
        if (!$server) {
            return new JsonResponse(['error' => 'server_not_found'], 404);
        }

        VolyxTimerStore::forget($server->id);

        return new JsonResponse(['ok' => true]);
    }
}
