<?php

// Volyx Server Timer: suspend/unsuspend servers with a manual timer.
// Loaded by Pterodactyl\BlueprintFramework\GetExtensionSchedules ($schedule is in scope).
$schedule->call(function () {
    app(\Pterodactyl\BlueprintFramework\Extensions\volyxtimer\VolyxTimerEnforcer::class)->run();
})->everyMinute()->name('volyxtimer:enforce')->withoutOverlapping();
