<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxbackup;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Pterodactyl\Extensions\Backups\BackupManager;
use Pterodactyl\Models\Backup;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Repositories\Wings\DaemonBackupRepository;
use Pterodactyl\Services\Backups\DeleteBackupService;
use Pterodactyl\Services\Backups\DownloadLinkService;

/**
 * One run = every selected server, one after another:
 * Wings makes a backup on the node -> the panel streams it from Wings straight
 * into Google Drive (16 MB pieces in memory, nothing on the panel's disk) ->
 * older copies of that server in Drive are deleted -> the backup is removed from the node.
 */
class BackupRunner
{
    private const WAIT_LIMIT = 3 * 3600; // longest time to wait for Wings to finish a backup

    public function __construct(
        private DaemonBackupRepository $daemon,
        private BackupManager $backupManager,
        private DownloadLinkService $downloadLinks,
        private DeleteBackupService $deleteBackup,
    ) {
    }

    public function run(string $trigger): int
    {
        BackupStore::ensureTables();
        $servers = BackupStore::selectedServers();
        $runId = DB::table(BackupStore::RUNS)->insertGetId([
            'trigger' => $trigger,
            'status' => 'running',
            'total' => $servers->count(),
            'started_at' => now(),
        ]);
        foreach ($servers as $server) {
            DB::table(BackupStore::ITEMS)->insert([
                'run_id' => $runId,
                'server_id' => $server->id,
                'server_name' => mb_substr($server->name, 0, 191),
                'server_short' => $server->uuidShort,
                'node_name' => mb_substr((string) optional($server->node)->name, 0, 191),
                'status' => 'queued',
            ]);
        }

        try {
            $refresh = BackupStore::secret('refresh_token');
            if ($refresh === null) {
                throw new \RuntimeException('Google Drive is not connected.');
            }
            $drive = new GoogleDrive($refresh);
            $folder = $drive->ensureFolder(BackupStore::get('folder_id'));
            BackupStore::put('folder_id', $folder);
            $admin = User::query()->where('root_admin', true)->orderBy('id')->firstOrFail();
        } catch (\Throwable $e) {
            DB::table(BackupStore::ITEMS)->where('run_id', $runId)->update(['status' => 'failed', 'error' => 'Run stopped: ' . $e->getMessage()]);
            $this->finish($runId, 'failed', $e->getMessage());

            return $runId;
        }

        foreach (DB::table(BackupStore::ITEMS)->where('run_id', $runId)->orderBy('id')->get() as $item) {
            if (BackupStore::get('cancel') === '1') {
                DB::table(BackupStore::ITEMS)->where('run_id', $runId)->where('status', 'queued')->update(['status' => 'cancelled']);
                break;
            }
            $this->backUp($item, $drive, $folder, $admin);
        }

        $this->finish($runId, BackupStore::get('cancel') === '1' ? 'cancelled' : 'done');
        BackupStore::put('cancel', null);

        return $runId;
    }

    private function finish(int $runId, string $status, ?string $error = null): void
    {
        $counts = DB::table(BackupStore::ITEMS)->where('run_id', $runId)->selectRaw("SUM(status = 'done') as ok, SUM(status = 'failed') as failed")->first();
        DB::table(BackupStore::RUNS)->where('id', $runId)->update([
            'status' => $status,
            'ok' => (int) $counts->ok,
            'failed' => (int) $counts->failed,
            'error' => $error ? mb_substr($error, 0, 1000) : null,
            'finished_at' => now(),
        ]);
    }

    private function item(object $item, array $values): void
    {
        DB::table(BackupStore::ITEMS)->where('id', $item->id)->update($values);
    }

    private function backUp(object $item, GoogleDrive $drive, string $folder, User $admin): void
    {
        $server = Server::query()->with('node')->find($item->server_id);
        if (!$server) {
            $this->item($item, ['status' => 'skipped', 'error' => 'The server no longer exists.', 'finished_at' => now()]);

            return;
        }
        if ($server->transfer) {
            $this->item($item, ['status' => 'skipped', 'error' => 'The server is being moved to another node.', 'finished_at' => now()]);

            return;
        }

        $backup = null;
        try {
            $this->item($item, ['status' => 'backing_up', 'started_at' => now()]);

            // Like the panel's own InitiateBackupService, but outside the customer's backup limit.
            $backup = Backup::query()->forceCreate([
                'server_id' => $server->id,
                'uuid' => Str::uuid()->toString(),
                'name' => 'Daily Drive backup ' . now()->format('Y-m-d H:i') . ' (removed automatically)',
                'ignored_files' => [],
                'disk' => $this->backupManager->getDefaultAdapter(),
                'is_locked' => false,
            ]);
            try {
                $this->daemon->setServer($server)->setBackupAdapter($backup->disk)->backup($backup);
            } catch (\Throwable $e) {
                throw new \RuntimeException('The node did not answer (is ' . optional($server->node)->name . ' online?).');
            }
            $backup = $this->waitFor($backup);

            $this->item($item, ['status' => 'uploading', 'bytes' => (int) $backup->bytes]);
            $download = Http::withOptions(['stream' => true, 'connect_timeout' => 20, 'read_timeout' => 600])
                ->timeout(0)
                ->get($this->downloadLinks->handle($backup, $admin));
            if (!$download->successful()) {
                throw new \RuntimeException('Could not download the backup from the node (HTTP ' . $download->status() . ').');
            }

            $lastSaved = 0;
            $file = $drive->upload(
                $folder,
                self::fileName($server),
                ['volyxServer' => $server->uuid],
                'Daily backup of ' . $server->name . ' (' . $server->uuidShort . ') on ' . optional($server->node)->name . ', made ' . now()->format('d M Y, H:i T') . '.',
                $download->toPsrResponse()->getBody(),
                $backup->bytes ?: null,
                function (int $uploaded) use ($item, &$lastSaved) {
                    if ($uploaded - $lastSaved >= 64 * 1024 * 1024 || $uploaded === 0) {
                        $this->item($item, ['uploaded' => $uploaded]);
                        $lastSaved = $uploaded;
                    }
                },
            );
            if (empty($file['id'])) {
                throw new \RuntimeException('Google Drive did not confirm the upload.');
            }
            $drive->deleteOthers($folder, $server->uuid, $file['id']);

            $this->item($item, [
                'status' => 'done',
                'uploaded' => (int) ($file['size'] ?? $backup->bytes),
                'drive_file_id' => $file['id'],
                'drive_link' => $file['webViewLink'] ?? null,
                'finished_at' => now(),
            ]);
        } catch (\Throwable $e) {
            $this->item($item, ['status' => 'failed', 'error' => mb_substr($e->getMessage(), 0, 1000), 'finished_at' => now()]);
            logger()->warning('volyxbackup: server ' . $server->id . ' failed: ' . $e->getMessage());
        } finally {
            if ($backup) {
                $this->removeFromNode($backup);
            }
        }
    }

    private function waitFor(Backup $backup): Backup
    {
        $deadline = time() + self::WAIT_LIMIT;
        while (time() < $deadline) {
            sleep(10);
            $fresh = Backup::query()->find($backup->id);
            if (!$fresh) {
                throw new \RuntimeException('The backup disappeared from the panel.');
            }
            if ($fresh->completed_at) {
                if (!$fresh->is_successful) {
                    throw new \RuntimeException('Wings could not make the backup (not enough disk space on the node?).');
                }

                return $fresh;
            }
            if (BackupStore::get('cancel') === '1') {
                throw new \RuntimeException('Cancelled.');
            }
        }

        throw new \RuntimeException('The node took more than 3 hours to make the backup.');
    }

    // The node only keeps the backup while it is being uploaded.
    private function removeFromNode(Backup $backup): void
    {
        $fresh = Backup::query()->find($backup->id);
        if (!$fresh) {
            return;
        }
        try {
            $this->deleteBackup->handle($fresh);
        } catch (\Throwable $e) {
            logger()->warning('volyxbackup: could not delete backup ' . $fresh->uuid . ' from the node: ' . $e->getMessage());
            if (!$fresh->completed_at) {
                $fresh->delete(); // never started on the node: just hide it from the customer's list
            }
        }
    }

    public static function fileName(Server $server): string
    {
        $name = trim(preg_replace('/[\\\\\/:*?"<>|]+/', '-', $server->name)) ?: 'server';

        return mb_substr($name, 0, 120) . ' (' . $server->uuidShort . ').tar.gz';
    }
}
