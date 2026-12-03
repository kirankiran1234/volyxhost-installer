<?php

namespace Pterodactyl\Http\Controllers\Admin;

use Carbon\CarbonImmutable;
use Illuminate\View\View;
use Illuminate\Http\Request;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Prologue\Alerts\AlertsMessageBag;
use Pterodactyl\Http\Controllers\Controller;

/**
 * Badges such as "New" shown next to items in the client sidebar.
 */
class SidebarBadgeController extends Controller
{
    public const KEY = 'vx:sidebar_badges';

    public const COLORS = [
        'yellow' => 'Yellow',
        'green' => 'Green',
        'purple' => 'Purple',
        'blue' => 'Blue',
        'red' => 'Red',
    ];

    /** Items the badge can be attached to, by the name shown in the sidebar. */
    public const TARGETS = [
        'Server' => ['Home', 'Console', 'Files', 'Startup'],
        'Minecraft' => [
            'Minecraft Jar', 'Config Files', 'Server Properties', 'Plugins', 'Players',
            'Performance', 'MOTD Maker', 'Server Icon', 'Votifier',
        ],
        'Tools' => ['AI Assistant', 'Backups', 'Databases', 'Schedules', 'Importer', 'Splitter', 'Subdomain'],
        'Manage' => ['Users', 'Network', 'Settings', 'Activity'],
        'Account' => ['Account', 'API Credentials', 'SSH Keys', 'Admin'],
        'Top bar' => ['VolyxHost AI button'],
    ];

    public function __construct(private AlertsMessageBag $alert)
    {
    }

    public function index(): View
    {
        return view('admin.badges.index', [
            'badges' => self::load(),
            'targets' => self::TARGETS,
            'colors' => self::COLORS,
            'today' => CarbonImmutable::now()->toDateString(),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'badges' => 'nullable|array|max:50',
            'badges.*.target' => 'required|string|max:60',
            'badges.*.label' => 'nullable|string|max:12',
            'badges.*.color' => 'required|in:' . implode(',', array_keys(self::COLORS)),
            'badges.*.until' => 'nullable|date_format:Y-m-d',
        ], [
            'badges.*.target.required' => 'Choose an item for every badge.',
            'badges.*.label.max' => 'Badge text can be at most 12 characters.',
        ]);

        $rows = [];
        foreach ($data['badges'] ?? [] as $badge) {
            $target = trim($badge['target']);
            if ($target === '') {
                continue;
            }

            $rows[$target] = [
                'target' => $target,
                'label' => trim((string) ($badge['label'] ?? '')) ?: 'New',
                'color' => $badge['color'],
                'until' => $badge['until'] ?? null,
            ];
        }

        DB::table('settings')->updateOrInsert(['key' => self::KEY], ['value' => json_encode(array_values($rows))]);

        $this->alert->success(count($rows) === 1 ? 'Saved 1 badge.' : 'Saved ' . count($rows) . ' badges.')->flash();

        return redirect()->route('admin.badges');
    }

    /**
     * @return array<int, array{target: string, label: string, color: string, until: ?string}>
     */
    public static function load(): array
    {
        $raw = DB::table('settings')->where('key', self::KEY)->value('value');
        $rows = json_decode((string) $raw, true);

        return is_array($rows) ? array_values(array_filter($rows, fn ($row) => !empty($row['target']))) : [];
    }

    /**
     * Badges to show right now, keyed by sidebar item name. A badge with an
     * end date stays visible until the end of that day.
     *
     * @return array<string, array{label: string, color: string}>
     */
    public static function active(): array
    {
        $now = CarbonImmutable::now();
        $active = [];

        foreach (self::load() as $row) {
            if (!empty($row['until'])) {
                try {
                    if (CarbonImmutable::parse($row['until'])->endOfDay()->lt($now)) {
                        continue;
                    }
                } catch (\Throwable) {
                    continue;
                }
            }

            $active[$row['target']] = [
                'label' => $row['label'] ?: 'New',
                'color' => array_key_exists($row['color'] ?? '', self::COLORS) ? $row['color'] : 'yellow',
            ];
        }

        return $active;
    }
}
