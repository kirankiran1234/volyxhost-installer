<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxtimer;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;

/**
 * Admin-only: set or remove the expiry date of a server that is not billed
 * through WHMCS (used by the box on the admin server pages).
 */
class VolyxTimerAdminController extends Controller
{
    public function __construct(private VolyxTimerEnforcer $enforcer)
    {
    }

    public function update(Request $request, int $serverId): JsonResponse
    {
        $server = Server::query()->find($serverId);
        if (!$server) {
            return new JsonResponse(['error' => 'Server not found.'], 404);
        }
        if (!empty($server->external_id)) {
            return new JsonResponse(['error' => 'This server is billed through WHMCS (service #' . $server->external_id . '), so its date comes from WHMCS.'], 409);
        }

        try {
            $timer = $this->enforcer->setManual($server, (string) $request->input('expires_at', ''), (string) $request->input('renew_url', ''));
        } catch (\InvalidArgumentException $e) {
            return new JsonResponse(['error' => $e->getMessage()], 422);
        } catch (\Throwable $e) {
            return new JsonResponse(['error' => 'Timer kept: could not unsuspend the server (' . $e->getMessage() . ').'], 502);
        }

        return new JsonResponse(['ok' => true, 'timer' => $timer, 'suspended' => $server->fresh()->isSuspended()]);
    }
}
