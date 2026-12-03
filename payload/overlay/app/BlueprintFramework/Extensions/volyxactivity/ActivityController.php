<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxactivity;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;

/**
 * Admin page "Activity Logs": browse the panel's activity log (the same entries
 * as each server's Activity tab), filter it, and delete selected or matching entries.
 */
class ActivityController extends Controller
{
    private const PER_PAGE = 50;

    private function query(Request $request)
    {
        $query = DB::table('activity_logs as a')
            ->leftJoin('activity_log_subjects as s', function ($join) {
                $join->on('s.activity_log_id', '=', 'a.id')->where('s.subject_type', '=', 'server');
            })
            ->leftJoin('servers as sv', 'sv.id', '=', 's.subject_id')
            ->leftJoin('users as u', function ($join) {
                $join->on('u.id', '=', 'a.actor_id')->where('a.actor_type', '=', 'user');
            });

        if ($server = (int) $request->input('server')) {
            $query->where('s.subject_id', $server);
        }
        if ($event = trim((string) $request->input('event'))) {
            str_ends_with($event, '*')
                ? $query->where('a.event', 'like', rtrim($event, '*') . '%')
                : $query->where('a.event', $event);
        }
        if ($user = trim((string) $request->input('user'))) {
            $query->where('u.username', $user);
        }
        if ($from = $this->time($request->input('from'))) {
            $query->where('a.timestamp', '>=', $from);
        }
        if ($to = $this->time($request->input('to'))) {
            $query->where('a.timestamp', '<=', $to);
        }
        if ($search = trim((string) $request->input('search'))) {
            $query->where('a.properties', 'like', '%' . addcslashes($search, '%_\\') . '%');
        }

        return $query;
    }

    private function time($value): ?string
    {
        if (!is_string($value) || trim($value) === '') {
            return null;
        }
        try {
            return (new \DateTimeImmutable($value, new \DateTimeZone(config('app.timezone'))))->format('Y-m-d H:i:s');
        } catch (\Throwable $e) {
            return null;
        }
    }

    public function page(Request $request)
    {
        $rows = $this->query($request)
            ->select(['a.id', 'a.event', 'a.ip', 'a.properties', 'a.timestamp', 'sv.id as server_id', 'sv.name as server_name', 'u.username'])
            ->orderByDesc('a.id')
            ->paginate(self::PER_PAGE)
            ->withQueryString();

        return view('volyxactivity.page', [
            'rows' => $rows,
            'total' => $this->query($request)->distinct()->count('a.id'),
            'filters' => $request->only(['server', 'event', 'user', 'from', 'to', 'search']),
            'servers' => Server::query()->orderBy('name')->get(['id', 'name', 'uuidShort']),
            'events' => Cache::remember('volyxactivity:events', 600, fn () => DB::table('activity_logs')->distinct()->orderBy('event')->pluck('event')),
        ]);
    }

    public function delete(Request $request): JsonResponse
    {
        if ($request->input('mode') === 'selected') {
            $ids = array_values(array_unique(array_filter(array_map('intval', (array) $request->input('ids', [])))));
            if (!$ids) {
                return new JsonResponse(['error' => 'Tick the entries to delete first.'], 422);
            }
        } else {
            $ids = $this->query($request)->distinct()->pluck('a.id')->all();
            if (count($ids) !== (int) $request->input('expected')) {
                return new JsonResponse(['error' => 'The list changed since you loaded it. Reload the page and try again.'], 409);
            }
        }

        $deleted = 0;
        foreach (array_chunk($ids, 1000) as $chunk) {
            $deleted += DB::table('activity_logs')->whereIn('id', $chunk)->delete(); // subjects go with them (ON DELETE CASCADE)
        }
        Cache::forget('volyxactivity:events');
        logger()->info('volyxactivity: admin ' . $request->user()->id . ' deleted ' . $deleted . ' activity log entries');

        return new JsonResponse(['ok' => true, 'deleted' => $deleted]);
    }

    // Short text for the "Details" column.
    public static function details(?string $properties): string
    {
        $data = json_decode((string) $properties, true);
        if (!is_array($data) || !$data) {
            return '';
        }
        foreach (['command', 'file', 'directory', 'name', 'action', 'signal', 'email', 'username'] as $key) {
            if (isset($data[$key]) && is_scalar($data[$key])) {
                $extra = isset($data['files']) && is_array($data['files']) ? ' (' . implode(', ', array_slice(array_map('strval', $data['files']), 0, 3)) . ')' : '';

                return $key . ': ' . $data[$key] . $extra;
            }
        }

        return mb_substr(json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), 0, 160);
    }
}
