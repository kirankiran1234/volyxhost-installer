<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxbackup;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Server;

/**
 * Admin page "Drive Backups": settings, Google Drive connection, live status, history.
 */
class BackupController extends Controller
{
    private const PAGE = '/extensions/volyxbackup/admin';

    public function page()
    {
        BackupStore::ensureTables();

        return view('volyxbackup.page', [
            'settings' => [
                'enabled' => BackupStore::get('enabled') === '1',
                'time' => BackupStore::time(),
                'selection' => BackupStore::selection(),
                'clientId' => BackupStore::get('client_id', ''),
                'hasSecret' => BackupStore::secret('client_secret') !== null,
                'connected' => BackupStore::connected(),
                'account' => BackupStore::get('account', ''),
            ],
            'redirectUri' => BackupStore::redirectUri(),
            'folder' => BackupStore::FOLDER_NAME,
            'timezone' => config('app.timezone'),
            'nodes' => Node::query()->withCount('servers')->orderBy('name')->get(['id', 'name']),
            'servers' => Server::query()->with('node:id,name')->orderBy('name')->get(['id', 'name', 'uuidShort', 'node_id', 'disk']),
        ]);
    }

    public function save(Request $request): JsonResponse
    {
        $time = (string) $request->input('time', '03:00');
        if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $time)) {
            return new JsonResponse(['error' => 'Pick a time like 03:00.'], 422);
        }
        $mode = (string) $request->input('mode', 'all');
        if (!in_array($mode, ['all', 'nodes', 'servers'], true)) {
            return new JsonResponse(['error' => 'Pick which servers to back up.'], 422);
        }
        $nodes = array_values(array_unique(array_map('intval', (array) $request->input('nodes', []))));
        $servers = array_values(array_unique(array_map('intval', (array) $request->input('servers', []))));
        if (($mode === 'nodes' && !$nodes) || ($mode === 'servers' && !$servers)) {
            return new JsonResponse(['error' => $mode === 'nodes' ? 'Tick at least one node.' : 'Tick at least one server.'], 422);
        }

        $wasEnabled = BackupStore::get('enabled') === '1';
        $enabled = $request->boolean('enabled');
        BackupStore::put('enabled', $enabled ? '1' : null);
        BackupStore::put('time', $time);
        BackupStore::put('selection', json_encode(['mode' => $mode, 'nodes' => $nodes, 'servers' => $servers]));
        // Turned on after today's time has passed: the first daily run is tomorrow (use "Run now" for today).
        if ($enabled && (!$wasEnabled || BackupStore::get('last_scheduled_date') === null) && now()->format('H:i') >= $time) {
            BackupStore::put('last_scheduled_date', now()->toDateString());
        }

        $clientId = trim((string) $request->input('client_id', ''));
        if ($clientId !== '' && $clientId !== BackupStore::get('client_id')) {
            if (!preg_match('/^[\w.\-]+\.apps\.googleusercontent\.com$/', $clientId)) {
                return new JsonResponse(['error' => 'The Client ID should end with .apps.googleusercontent.com'], 422);
            }
            BackupStore::put('client_id', $clientId);
        }
        $secret = trim((string) $request->input('client_secret', ''));
        if ($secret !== '') {
            if (strlen($secret) > 200 || preg_match('/\s/', $secret)) {
                return new JsonResponse(['error' => 'That does not look like a client secret.'], 422);
            }
            BackupStore::putSecret('client_secret', $secret);
        }

        return new JsonResponse(['ok' => true, 'count' => BackupStore::selectedServers()->count(), 'nextRun' => BackupStore::nextRun()]);
    }

    // ---- Google sign-in

    public function connect(Request $request): RedirectResponse
    {
        $clientId = BackupStore::get('client_id');
        if (!$clientId || BackupStore::secret('client_secret') === null) {
            return redirect(self::PAGE . '?drive=missing');
        }
        $state = Str::random(40);
        $request->session()->put('volyxbackup_oauth_state', $state);

        return redirect()->away(GoogleDrive::authUrl($clientId, $state));
    }

    public function callback(Request $request): RedirectResponse
    {
        $expected = $request->session()->pull('volyxbackup_oauth_state');
        if (!$expected || !hash_equals($expected, (string) $request->query('state'))) {
            return redirect(self::PAGE . '?drive=error&reason=' . rawurlencode('The sign-in link expired. Press Connect again.'));
        }
        if ($request->query('error')) {
            return redirect(self::PAGE . '?drive=error&reason=' . rawurlencode('Google said: ' . $request->query('error')));
        }
        try {
            $result = GoogleDrive::exchangeCode(BackupStore::get('client_id'), BackupStore::secret('client_secret'), (string) $request->query('code'));
        } catch (\Throwable $e) {
            return redirect(self::PAGE . '?drive=error&reason=' . rawurlencode($e->getMessage()));
        }
        BackupStore::putSecret('refresh_token', $result['refresh_token']);
        BackupStore::put('account', $result['email']);
        BackupStore::put('folder_id', null);
        Cache::forget('volyxbackup:storage');

        return redirect(self::PAGE . '?drive=connected');
    }

    public function disconnect(): JsonResponse
    {
        $token = BackupStore::secret('refresh_token');
        if ($token) {
            try {
                GoogleDrive::revoke($token);
            } catch (\Throwable $e) {
                // the token is forgotten below either way
            }
        }
        BackupStore::putSecret('refresh_token', null);
        BackupStore::put('account', null);
        BackupStore::put('folder_id', null);
        Cache::forget('volyxbackup:storage');

        return new JsonResponse(['ok' => true]);
    }

    // ---- runs

    public function runNow(): JsonResponse
    {
        if (!BackupStore::connected()) {
            return new JsonResponse(['error' => 'Connect Google Drive first.'], 422);
        }
        if (BackupStore::selectedServers()->isEmpty()) {
            return new JsonResponse(['error' => 'No servers are selected. Save your settings first.'], 422);
        }
        BackupStore::put('run_requested', '1');

        return new JsonResponse(['ok' => true]);
    }

    public function cancel(): JsonResponse
    {
        BackupStore::put('run_requested', null);
        BackupStore::put('cancel', '1');

        return new JsonResponse(['ok' => true]);
    }

    public function status(): JsonResponse
    {
        BackupStore::ensureTables();
        $runs = DB::table(BackupStore::RUNS)->orderByDesc('id')->limit(10)->get();
        $latest = $runs->first();
        $storage = null;
        if (BackupStore::connected()) {
            $storage = Cache::remember('volyxbackup:storage', 600, function () {
                try {
                    return (new GoogleDrive(BackupStore::secret('refresh_token')))->storage();
                } catch (\Throwable $e) {
                    return null;
                }
            });
        }

        return new JsonResponse([
            'connected' => BackupStore::connected(),
            'account' => BackupStore::get('account', ''),
            'storage' => $storage,
            'enabled' => BackupStore::get('enabled') === '1',
            'time' => BackupStore::time(),
            'nextRun' => BackupStore::nextRun(),
            'requested' => BackupStore::get('run_requested') === '1',
            'cancelling' => BackupStore::get('cancel') === '1',
            'latest' => $latest,
            'items' => $latest ? DB::table(BackupStore::ITEMS)->where('run_id', $latest->id)->orderBy('id')->get() : [],
            'runs' => $runs,
        ]);
    }
}
