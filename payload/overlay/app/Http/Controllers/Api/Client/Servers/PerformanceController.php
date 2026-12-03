<?php

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Pterodactyl\Models\Server;
use Pterodactyl\Facades\Activity;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;
use Pterodactyl\Http\Requests\Api\Client\Servers\Performance\GetPerformanceRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Performance\UpdatePerformanceJvmRequest;

/**
 * Adds or removes Aikar's G1GC flags on a Minecraft server's startup command.
 * The original command is stored so it can be restored exactly.
 */
class PerformanceController extends ClientApiController
{
    /** Added to the command so the optimized flags can be recognised later. */
    private const MARKER = '-Dvolyx.optimized=true';

    public function index(GetPerformanceRequest $request, Server $server): array
    {
        return $this->state($server);
    }

    /**
     * @throws \Throwable
     */
    public function jvm(UpdatePerformanceJvmRequest $request, Server $server): array
    {
        $startup = (string) $server->startup;

        if (!$this->isJava($startup)) {
            throw new BadRequestHttpException('This server does not start with Java.');
        }

        if ($request->boolean('enabled')) {
            if (!str_contains($startup, self::MARKER)) {
                if ($this->hasCustomGc($startup)) {
                    throw new BadRequestHttpException('This server already uses custom JVM flags.');
                }

                $updated = $this->withFlags($startup, (int) $server->memory);
                DB::table('settings')->updateOrInsert(['key' => $this->key($server)], ['value' => $startup]);
                $server->forceFill(['startup' => $updated])->save();

                Activity::event('server:startup.optimize')->log();
            }
        } elseif (str_contains($startup, self::MARKER)) {
            $original = DB::table('settings')->where('key', $this->key($server))->value('value');
            $server->forceFill(['startup' => $original ?: $this->withoutFlags($startup)])->save();
            DB::table('settings')->where('key', $this->key($server))->delete();

            Activity::event('server:startup.unoptimize')->log();
        }

        return $this->state($server->refresh());
    }

    private function state(Server $server): array
    {
        $startup = (string) $server->startup;
        $optimized = str_contains($startup, self::MARKER);

        return [
            'object' => 'server_performance',
            'attributes' => [
                'java' => $this->isJava($startup),
                'optimized' => $optimized,
                'custom_flags' => !$optimized && $this->hasCustomGc($startup),
                'memory' => (int) $server->memory,
                'can_revert' => $optimized,
            ],
        ];
    }

    private function key(Server $server): string
    {
        return 'vx:perf:startup:' . $server->uuid;
    }

    private function isJava(string $startup): bool
    {
        return (bool) preg_match('/^\s*java\s/', $startup);
    }

    private function hasCustomGc(string $startup): bool
    {
        return (bool) preg_match('/-XX:\+Use\w*GC\b/', $startup);
    }

    /**
     * Aikar's flags (https://mcflags.emc.gs). Heap sizing stays as the egg set it.
     * IgnoreUnrecognizedVMOptions keeps newer Java versions from refusing to
     * start if a flag is ever removed from the JVM.
     *
     * @return string[]
     */
    private function flags(int $memory): array
    {
        $large = $memory <= 0 || $memory >= 12288;

        return [
            '-XX:+IgnoreUnrecognizedVMOptions',
            '-XX:+UseG1GC',
            '-XX:+ParallelRefProcEnabled',
            '-XX:MaxGCPauseMillis=200',
            '-XX:+UnlockExperimentalVMOptions',
            '-XX:+DisableExplicitGC',
            '-XX:+AlwaysPreTouch',
            $large ? '-XX:G1NewSizePercent=40' : '-XX:G1NewSizePercent=30',
            $large ? '-XX:G1MaxNewSizePercent=50' : '-XX:G1MaxNewSizePercent=40',
            $large ? '-XX:G1HeapRegionSize=16M' : '-XX:G1HeapRegionSize=8M',
            $large ? '-XX:G1ReservePercent=15' : '-XX:G1ReservePercent=20',
            '-XX:G1HeapWastePercent=5',
            '-XX:G1MixedGCCountTarget=4',
            $large ? '-XX:InitiatingHeapOccupancyPercent=20' : '-XX:InitiatingHeapOccupancyPercent=15',
            '-XX:G1MixedGCLiveThresholdPercent=90',
            '-XX:G1RSetUpdatingPauseTimePercent=5',
            '-XX:SurvivorRatio=32',
            '-XX:+PerfDisableSharedMem',
            '-XX:MaxTenuringThreshold=1',
            '-Dusing.aikars.flags=https://mcflags.emc.gs',
            '-Daikars.new.flags=true',
            self::MARKER,
        ];
    }

    private function withFlags(string $startup, int $memory): string
    {
        $flags = ' ' . implode(' ', $this->flags($memory));

        if (preg_match('/-XX:MaxRAMPercentage=\S+|-Xmx\S+/', $startup, $match, PREG_OFFSET_CAPTURE)) {
            $position = $match[0][1] + strlen($match[0][0]);
        } else {
            preg_match('/^\s*java/', $startup, $match, PREG_OFFSET_CAPTURE);
            $position = $match[0][1] + strlen($match[0][0]);
        }

        return substr($startup, 0, $position) . $flags . substr($startup, $position);
    }

    private function withoutFlags(string $startup): string
    {
        $all = array_unique(array_merge($this->flags(4096), $this->flags(0)));
        foreach ($all as $flag) {
            $startup = str_replace(' ' . $flag, '', $startup);
        }

        return $startup;
    }
}
