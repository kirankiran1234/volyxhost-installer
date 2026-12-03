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
 * Staff side of the in-panel support tickets: Admin → Support Tickets.
 */
class SupportTicketController extends Controller
{
    public const STATUSES = ['open' => 'Needs Reply', 'answered' => 'Answered', 'closed' => 'Closed'];
    public const PRIORITIES = ['low' => 'Low', 'normal' => 'Normal', 'high' => 'High', 'urgent' => 'Urgent'];
    public const CATEGORIES = [
        'general' => 'General',
        'technical' => 'Technical',
        'billing' => 'Billing',
        'server' => 'Server Issue',
        'other' => 'Other',
    ];

    public function __construct(private AlertsMessageBag $alert)
    {
    }

    /** Tickets waiting for a staff reply; shown as the red count in the admin sidebar. */
    public static function waitingCount(): int
    {
        try {
            return DB::table('bx_tickets')->where('status', 'open')->count();
        } catch (\Throwable) {
            return 0;
        }
    }

    public function index(Request $request): View
    {
        $tab = in_array($request->query('status'), ['open', 'answered', 'closed', 'all'], true)
            ? $request->query('status')
            : 'open';
        $search = trim((string) $request->query('q', ''));

        $query = DB::table('bx_tickets as t')
            ->join('users as u', 'u.id', '=', 't.user_id')
            ->leftJoin('servers as s', 's.id', '=', 't.server_id')
            ->select([
                't.*',
                'u.username', 'u.email', 'u.name_first', 'u.name_last',
                's.name as server_name', 's.uuidShort as server_identifier',
            ]);

        if ($tab !== 'all') {
            $query->where('t.status', $tab);
        }

        if ($search !== '') {
            $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $search) . '%';
            $query->where(function ($q) use ($search, $like) {
                $q->where('t.subject', 'like', $like)
                    ->orWhere('u.username', 'like', $like)
                    ->orWhere('u.email', 'like', $like)
                    ->orWhere('s.name', 'like', $like);
                if (ctype_digit(ltrim($search, '#'))) {
                    $q->orWhere('t.id', (int) ltrim($search, '#'));
                }
            });
        }

        if ($tab === 'open') {
            // The queue: most urgent first, then whoever has been waiting longest.
            $query->orderByRaw("FIELD(t.priority, 'urgent', 'high', 'normal', 'low')")->orderBy('t.last_reply_at');
        } else {
            $query->orderByDesc('t.last_reply_at');
        }

        $tickets = $query->paginate(25)->withQueryString();

        $latest = $tickets->isEmpty() ? collect() : DB::table('bx_ticket_messages')
            ->whereIn('id', function ($q) use ($tickets) {
                $q->selectRaw('MAX(id)')
                    ->from('bx_ticket_messages')
                    ->whereIn('ticket_id', collect($tickets->items())->pluck('id'))
                    ->groupBy('ticket_id');
            })
            ->get()
            ->keyBy('ticket_id');

        $counts = DB::table('bx_tickets')
            ->selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        return view('admin.tickets.index', [
            'tickets' => $tickets,
            'latest' => $latest,
            'tab' => $tab,
            'search' => $search,
            'counts' => [
                'open' => (int) ($counts['open'] ?? 0),
                'answered' => (int) ($counts['answered'] ?? 0),
                'closed' => (int) ($counts['closed'] ?? 0),
                'all' => (int) $counts->sum(),
            ],
            'statuses' => self::STATUSES,
            'priorities' => self::PRIORITIES,
            'categories' => self::CATEGORIES,
        ]);
    }

    public function view(int $ticket): View
    {
        $row = $this->find($ticket);

        $messages = DB::table('bx_ticket_messages as m')
            ->leftJoin('users as u', 'u.id', '=', 'm.user_id')
            ->where('m.ticket_id', $ticket)
            ->orderBy('m.id')
            ->get(['m.*', 'u.username', 'u.name_first', 'u.name_last']);

        $history = DB::table('bx_tickets')
            ->where('user_id', $row->user_id)
            ->where('id', '!=', $row->id)
            ->orderByDesc('id')
            ->limit(5)
            ->get(['id', 'subject', 'status', 'created_at']);

        return view('admin.tickets.view', [
            'ticket' => $row,
            'messages' => $messages,
            'history' => $history,
            'statuses' => self::STATUSES,
            'priorities' => self::PRIORITIES,
            'categories' => self::CATEGORIES,
        ]);
    }

    public function reply(Request $request, int $ticket): RedirectResponse
    {
        $this->find($ticket);
        $data = $request->validate([
            'message' => 'required|string|min:1|max:5000',
            'after' => 'nullable|string|in:answered,closed',
        ]);

        $now = CarbonImmutable::now();
        $status = ($data['after'] ?? 'answered') === 'closed' ? 'closed' : 'answered';

        DB::transaction(function () use ($request, $ticket, $data, $now, $status) {
            DB::table('bx_ticket_messages')->insert([
                'ticket_id' => $ticket,
                'user_id' => $request->user()->id,
                'is_staff' => true,
                'message' => trim($data['message']),
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            DB::table('bx_tickets')->where('id', $ticket)->update([
                'status' => $status,
                'last_reply_at' => $now,
                'last_staff_reply_at' => $now,
                'updated_at' => $now,
            ]);
        });

        $this->alert->success($status === 'closed' ? 'Reply sent and ticket closed.' : 'Reply sent to the customer.')->flash();

        return redirect()->route('admin.tickets.view', $ticket);
    }

    public function update(Request $request, int $ticket): RedirectResponse
    {
        $this->find($ticket);
        $data = $request->validate([
            'status' => 'nullable|string|in:' . implode(',', array_keys(self::STATUSES)),
            'priority' => 'nullable|string|in:' . implode(',', array_keys(self::PRIORITIES)),
        ]);

        $changes = array_filter([
            'status' => $data['status'] ?? null,
            'priority' => $data['priority'] ?? null,
        ]);

        if ($changes) {
            DB::table('bx_tickets')->where('id', $ticket)->update($changes + ['updated_at' => CarbonImmutable::now()]);
            $this->alert->success('Ticket updated.')->flash();
        }

        return redirect()->route('admin.tickets.view', $ticket);
    }

    public function delete(int $ticket): RedirectResponse
    {
        $this->find($ticket);
        DB::table('bx_tickets')->where('id', $ticket)->delete();
        $this->alert->success("Ticket #{$ticket} was deleted.")->flash();

        return redirect()->route('admin.tickets');
    }

    private function find(int $ticket): object
    {
        $row = DB::table('bx_tickets as t')
            ->join('users as u', 'u.id', '=', 't.user_id')
            ->leftJoin('servers as s', 's.id', '=', 't.server_id')
            ->leftJoin('nodes as n', 'n.id', '=', 's.node_id')
            ->where('t.id', $ticket)
            ->first([
                't.*',
                'u.username', 'u.email', 'u.name_first', 'u.name_last', 'u.root_admin', 'u.created_at as user_created_at',
                's.name as server_name', 's.uuidShort as server_identifier', 's.status as server_status',
                'n.name as node_name',
            ]);
        abort_if(!$row, 404, 'Ticket not found.');

        return $row;
    }
}
