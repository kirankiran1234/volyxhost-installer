<?php

// Volyx Drive Backups: start the daily run (or a "Run now") in the background.
// Loaded by Pterodactyl\BlueprintFramework\GetExtensionSchedules ($schedule is in scope).
$schedule->command('volyx:backup-run')
    ->everyMinute()
    ->when(fn () => \Pterodactyl\BlueprintFramework\Extensions\volyxbackup\BackupStore::isDue())
    ->withoutOverlapping(720)
    ->runInBackground();
