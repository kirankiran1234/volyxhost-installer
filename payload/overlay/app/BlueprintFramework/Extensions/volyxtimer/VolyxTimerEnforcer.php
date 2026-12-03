<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxtimer;

use Pterodactyl\Models\Server;
use Pterodactyl\Services\Servers\SuspensionService;

/**
 * Suspends servers with a manual timer when their time runs out, and
 * unsuspends them when an admin moves the date forward. Only servers this
 * class suspended are unsuspended; a suspension done by hand is left alone.
 * Servers linked to WHMCS are skipped (WHMCS suspends those).
 */
class VolyxTimerEnforcer
{
    public function __construct(private SuspensionService $suspension)
    {
    }

    // Runs every minute from app/BlueprintFramework/Schedules/volyxtimer.php.
    public function run(): void
    {
        foreach (VolyxTimerStore::all() as $serverId => $data) {
            if (($data['source'] ?? 'whmcs') !== 'manual') {
                continue;
            }

            $server = Server::query()->find($serverId);
            if (!$server) {
                VolyxTimerStore::forget($serverId);
                continue;
            }
            if (!empty($server->external_id)) {
                continue;
            }

            $this->apply($server, $data);
        }
    }

    /**
     * @return array the timer data as stored afterwards
     */
    public function apply(Server $server, array $data): array
    {
        $expires = strtotime((string) ($data['expires_at'] ?? ''));
        if ($expires === false) {
            return $data;
        }

        $expired = $expires <= time();
        $ours = !empty($data['suspended_by_timer']);

        try {
            if ($expired && !$ours && !$server->isSuspended()) {
                $this->suspension->toggle($server, SuspensionService::ACTION_SUSPEND);
                $data['suspended_by_timer'] = true;
                VolyxTimerStore::put($server->id, $data);
                logger()->info('volyxtimer: suspended server ' . $server->id . ', time ran out at ' . $data['expires_at']);
            } elseif (!$expired && $ours) {
                $this->release($server, $data);
                $data['suspended_by_timer'] = false;
                VolyxTimerStore::put($server->id, $data);
                logger()->info('volyxtimer: unsuspended server ' . $server->id . ', new expiry ' . $data['expires_at']);
            }
        } catch (\Throwable $e) {
            logger()->error('volyxtimer: could not change suspension of server ' . $server->id . ': ' . $e->getMessage());
        }

        return $data;
    }

    /**
     * Set a manual expiry, or remove it when $raw is empty (unsuspending the
     * server if the timer had suspended it). Used by the admin box and the API.
     *
     * @return array|null the stored timer, or null when it was removed
     *
     * @throws \InvalidArgumentException when the date cannot be read
     */
    public function setManual(Server $server, string $raw, string $renewUrl = ''): ?array
    {
        $old = VolyxTimerStore::get($server->id) ?? [];
        $raw = trim($raw);

        if ($raw === '') {
            $this->release($server, $old);
            VolyxTimerStore::forget($server->id);

            return null;
        }

        $expiresAt = VolyxTimerStore::parseDate($raw);
        if ($expiresAt === null) {
            throw new \InvalidArgumentException('That date could not be read.');
        }

        $sameDate = ($old['expires_at'] ?? null) === $expiresAt;
        $data = [
            'expires_at' => $expiresAt,
            'starts_at' => $sameDate && !empty($old['starts_at']) ? $old['starts_at'] : now()->toAtomString(),
            'status' => '',
            'renew_url' => VolyxTimerStore::cleanUrl($renewUrl),
            'source' => 'manual',
            'suspended_by_timer' => !empty($old['suspended_by_timer']),
        ];
        VolyxTimerStore::put($server->id, $data);

        // Suspend right away if the date is already past; unsuspend if this renews it.
        return $this->apply($server, $data);
    }

    // Undo a suspension this timer made (used when the date moves forward or the timer is removed).
    public function release(Server $server, array $data): void
    {
        if (!empty($data['suspended_by_timer']) && $server->isSuspended()) {
            $this->suspension->toggle($server, SuspensionService::ACTION_UNSUSPEND);
        }
    }
}
