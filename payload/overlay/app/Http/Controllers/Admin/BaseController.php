<?php

namespace Pterodactyl\Http\Controllers\Admin;

use Illuminate\View\View;
use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Models\Node;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Services\Helpers\SoftwareVersionService;

class BaseController extends Controller
{
    /**
     * BaseController constructor.
     */
    public function __construct(private SoftwareVersionService $version)
    {
    }

    /**
     * Return the admin index view.
     */
    public function index(): View
    {
        return view('admin.index', [
            'version' => $this->version,
            'overview' => $this->capacityOverview(),
        ]);
    }

    /**
     * Assigned RAM and disk against each node's capacity.
     *
     * Memory and disk are stored in MiB. Overallocation above 0 raises the
     * cap the same way node placement already does. Below 0 means no cap.
     *
     * @return array<string, mixed>
     */
    private function capacityOverview(): array
    {
        $nodes = Node::query()
            ->with('location:id,short')
            ->withCount('servers')
            ->orderBy('name')
            ->get();

        $usage = Node::query()
            ->select('nodes.id')
            ->selectRaw('IFNULL(SUM(servers.memory), 0) as sum_memory')
            ->selectRaw('IFNULL(SUM(servers.disk), 0) as sum_disk')
            ->leftJoin('servers', 'servers.node_id', '=', 'nodes.id')
            ->groupBy('nodes.id')
            ->get()
            ->keyBy('id');

        $live = $this->liveMemory($nodes);
        $diskSizes = $this->diskSizes();
        $diskLiveUsed = 0.0;
        $diskKnownUsed = 0.0;
        $diskKnownTotal = 0.0;
        $diskKnown = 0;

        $rows = [];
        $liveUsed = 0.0;
        $liveTotal = 0.0;
        $liveOnline = 0;
        $usedMemory = 0.0;
        $usedDisk = 0.0;
        $maxMemory = 0.0;
        $maxDisk = 0.0;
        $memoryUnlimited = false;
        $diskUnlimited = false;
        $servers = 0;

        foreach ($nodes as $node) {
            $row = $usage->get($node->id);
            $memoryUsed = (float) ($row->sum_memory ?? 0);
            $diskUsed = (float) ($row->sum_disk ?? 0);

            $memory = $this->meter($memoryUsed, (float) $node->memory, (int) $node->memory_overallocate);
            $disk = $this->meter($diskUsed, (float) $node->disk, (int) $node->disk_overallocate);

            $ram = $live[$node->id] ?? null;
            if ($ram !== null) {
                $liveUsed += $ram['used'];
                $liveTotal += $ram['total'];
                ++$liveOnline;
            }

            $diskSize = $diskSizes[$node->id] ?? null;
            $liveDisk = ['online' => false];
            if ($ram !== null) {
                $diskLiveUsed += $ram['disk_used'];
                if ($diskSize === null) {
                    $liveDisk = ['online' => true, 'known' => false, 'used_label' => $this->formatMib($ram['disk_used'])];
                } else {
                    $liveDisk = ['online' => true, 'known' => true] + $this->present($ram['disk_used'], $diskSize, null);
                    $diskKnownUsed += $ram['disk_used'];
                    $diskKnownTotal += $diskSize;
                    ++$diskKnown;
                }
            }

            $usedMemory += $memoryUsed;
            $usedDisk += $diskUsed;
            $servers += (int) $node->servers_count;

            if ($memory['unlimited']) {
                $memoryUnlimited = true;
            } else {
                $maxMemory += $memory['max'];
            }

            if ($disk['unlimited']) {
                $diskUnlimited = true;
            } else {
                $maxDisk += $disk['max'];
            }

            $rows[] = [
                'id' => $node->id,
                'name' => $node->name,
                'fqdn' => $node->fqdn,
                'location' => $node->location->short ?? null,
                'servers' => (int) $node->servers_count,
                'maintenance' => (bool) $node->maintenance_mode,
                'url' => route('admin.nodes.view', $node->id),
                'memory' => $memory,
                'disk' => $disk,
                'ram' => $ram === null
                    ? ['online' => false]
                    : ['online' => true] + $this->present($ram['used'], $ram['total'], null),
                'assigned_label' => $this->formatMib($memoryUsed),
                'live_disk' => $liveDisk,
                'disk_assigned_label' => $this->formatMib($diskUsed),
            ];
        }

        return [
            'nodes' => $rows,
            'node_count' => $nodes->count(),
            'server_count' => $servers,
            'memory' => $this->fleetMeter($usedMemory, $memoryUnlimited ? null : $maxMemory),
            'disk' => $this->fleetMeter($usedDisk, $diskUnlimited ? null : $maxDisk),
            'ram' => ['online' => $liveOnline] + $this->present($liveUsed, $liveTotal, null),
            'live_disk' => [
                'online' => $liveOnline,
                'known' => $diskKnown,
                'used_label' => $this->formatMib($diskLiveUsed),
                'sized' => $diskKnown > 0 ? $this->present($diskKnownUsed, $diskKnownTotal, null) : null,
            ],
        ];
    }

    /**
     * Physical RAM and live RAM usage per node, read from Wings.
     *
     * Total is the node's physical memory. Used is what its servers are
     * using right now. Nodes that do not answer are left out. Values are
     * in MiB and cached for 30 seconds so the page stays fast.
     *
     * disk_used is what the node's servers take on disk right now.
     *
     * @return array<int, array{total: float, used: float, disk_used: float}>
     */
    private function liveMemory(Collection $nodes): array
    {
        $key = 'vx:admin:live-res:' . $nodes->pluck('id')->implode(',');

        return Cache::remember($key, 30, function () use ($nodes) {
            $responses = Http::pool(function (Pool $pool) use ($nodes) {
                $requests = [];
                foreach ($nodes as $node) {
                    $headers = [
                        'Authorization' => 'Bearer ' . $node->getDecryptedKey(),
                        'Accept' => 'application/json',
                    ];
                    $base = $node->getConnectionAddress();

                    $requests[] = $pool->as("system:{$node->id}")->withHeaders($headers)
                        ->connectTimeout(3)->timeout(5)->get("{$base}/api/system", ['v' => 2]);
                    $requests[] = $pool->as("servers:{$node->id}")->withHeaders($headers)
                        ->connectTimeout(3)->timeout(5)->get("{$base}/api/servers");
                }

                return $requests;
            });

            $out = [];
            foreach ($nodes as $node) {
                $system = $responses["system:{$node->id}"] ?? null;
                $servers = $responses["servers:{$node->id}"] ?? null;
                if (!$system instanceof Response || !$system->successful()
                    || !$servers instanceof Response || !$servers->successful()) {
                    continue;
                }

                $total = (float) ($system->json('system.memory_bytes') ?? 0);
                if ($total <= 0) {
                    continue;
                }

                $used = 0.0;
                $diskUsed = 0.0;
                foreach ((array) $servers->json() as $server) {
                    $used += (float) ($server['utilization']['memory_bytes'] ?? 0);
                    $diskUsed += (float) ($server['utilization']['disk_bytes'] ?? 0);
                }

                $out[$node->id] = [
                    'total' => $total / 1048576,
                    'used' => $used / 1048576,
                    'disk_used' => $diskUsed / 1048576,
                ];
            }

            return $out;
        });
    }

    /**
     * Real disk size per node, in MiB.
     *
     * Wings does not report disk size, so it is kept in the settings table
     * under the key "vx:node_disk_gb" as JSON: {"<node id>": <size in GB>}.
     *
     * @return array<int, float>
     */
    private function diskSizes(): array
    {
        $raw = DB::table('settings')->where('key', 'vx:node_disk_gb')->value('value');

        $sizes = [];
        foreach ((array) json_decode((string) $raw, true) as $id => $gb) {
            if (is_numeric($gb) && $gb > 0) {
                $sizes[(int) $id] = (float) $gb * 1024;
            }
        }

        return $sizes;
    }

    /**
     * @return array<string, mixed>
     */
    private function meter(float $used, float $base, int $overallocate): array
    {
        $unlimited = $overallocate < 0;
        $max = $unlimited ? 0.0 : ($overallocate > 0 ? $base * (1 + ($overallocate / 100)) : $base);

        return $this->present($used, $unlimited ? null : $max, $overallocate > 0 ? $overallocate : null);
    }

    /**
     * @return array<string, mixed>
     */
    private function fleetMeter(float $used, ?float $max): array
    {
        return $this->present($used, $max, null);
    }

    /**
     * @return array<string, mixed>
     */
    private function present(float $used, ?float $max, ?int $overallocate): array
    {
        $unlimited = $max === null;
        $left = $unlimited ? null : max(0.0, $max - $used);
        $percent = (!$unlimited && $max > 0) ? ($used / $max) * 100 : null;

        $tone = 'ok';
        if ($percent !== null) {
            if ($percent > 90) {
                $tone = 'hot';
            } elseif ($percent > 70) {
                $tone = 'warn';
            }
        }

        return [
            'used' => $used,
            'max' => $unlimited ? 0.0 : $max,
            'unlimited' => $unlimited,
            'overallocate' => $overallocate,
            'used_label' => $this->formatMib($used),
            'max_label' => $unlimited ? 'Unlimited' : $this->formatMib($max),
            'left_label' => $unlimited ? 'Unlimited' : $this->formatMib((float) $left),
            'percent_label' => $percent === null ? '—' : $this->formatPercent($percent),
            'bar' => $this->barWidth($percent, $used),
            'left_bar' => $percent === null ? 0 : (int) round(min(100, max(0, 100 - min(100, $percent)))),
            'tone' => $tone,
            'over' => $percent !== null && $percent > 100,
        ];
    }

    private function barWidth(?float $percent, float $used): int
    {
        if ($percent === null || $used <= 0) {
            return 0;
        }

        return max(1, (int) round(min(100, max(0, $percent))));
    }

    private function formatPercent(float $percent): string
    {
        if ($percent > 0 && $percent < 0.01) {
            return '<0.01%';
        }

        if ($percent < 1) {
            return number_format($percent, 2) . '%';
        }

        if ($percent < 10) {
            return number_format($percent, 1) . '%';
        }

        return number_format($percent, 0) . '%';
    }

    private function formatMib(float $mib): string
    {
        $sign = $mib < 0 ? '-' : '';
        $abs = abs($mib);

        if ($abs >= 1024 * 1024) {
            return $sign . number_format($abs / (1024 * 1024), 2) . ' TB';
        }

        if ($abs >= 1024) {
            return $sign . number_format($abs / 1024, 1) . ' GB';
        }

        return $sign . number_format($abs, 0) . ' MB';
    }
}
