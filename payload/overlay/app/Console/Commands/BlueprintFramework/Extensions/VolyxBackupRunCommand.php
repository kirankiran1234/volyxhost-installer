<?php

namespace Pterodactyl\Console\Commands\BlueprintFramework\Extensions;

use Illuminate\Console\Command;
use Pterodactyl\BlueprintFramework\Extensions\volyxbackup\BackupRunner;
use Pterodactyl\BlueprintFramework\Extensions\volyxbackup\BackupStore;

class VolyxBackupRunCommand extends Command
{
    protected $signature = 'volyx:backup-run {--now : Run even when it is not time yet}';

    protected $description = 'VolyxHost: back up the selected servers to Google Drive.';

    public function handle(BackupRunner $runner): int
    {
        if (!$this->option('now') && !BackupStore::isDue()) {
            $this->line('Nothing to do right now.');

            return self::SUCCESS;
        }

        $runId = $runner->run(BackupStore::markStarted());
        $this->info("Backup run #{$runId} finished.");

        return self::SUCCESS;
    }
}
