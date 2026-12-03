<?php

namespace Pterodactyl\Http\Controllers\Api\Client;

use Carbon\CarbonImmutable;
use Illuminate\Support\Str;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Models\User;
use Pterodactyl\Models\Server;
use Pterodactyl\Http\Controllers\Controller;

/**
 * Customer side of the in-panel support tickets (the "Help" button).
 * Every query is scoped to the signed-in user, so nobody can read another user's tickets.
 */
class SupportTicketController extends Controller
{
    public const CATEGORIES = ['general', 'technical', 'billing', 'server', 'other'];
    public const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
    public const MAX_OPEN_TICKETS = 10;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $tickets = DB::table('bx_tickets as t')
            ->leftJoin('servers as s', 's.id', '=', 't.server_id')
            ->where('t.user_id', $user->id)
            ->orderByRaw("CASE WHEN t.status = 'closed' THEN 1 ELSE 0 END")
            ->orderByDesc('t.last_reply_at')
            ->orderByDesc('t.id')
            ->limit(100)
            ->get(['t.*', 's.uuidShort as server_identifier', 's.name as server_name']);

        $latest = $tickets->isEmpty() ? collect() : DB::table('bx_ticket_messages')
            ->whereIn('id', function ($query) use ($tickets) {
                $query->selectRaw('MAX(id)')
                    ->from('bx_ticket_messages')
                    ->whereIn('ticket_id', $tickets->pluck('id'))
                    ->groupBy('ticket_id');
            })
            ->get()
            ->keyBy('ticket_id');

        $data = $tickets->map(fn ($ticket) => $this->presentTicket($ticket, $latest->get($ticket->id)))->values();

        return new JsonResponse([
            'data' => $data,
            'unread' => $data->where('unread', true)->count(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'subject' => 'required|string|min:4|max:150',
            'category' => 'required|string|in:' . implode(',', self::CATEGORIES),
            'priority' => 'required|string|in:' . implode(',', self::PRIORITIES),
            'server' => 'nullable|string|max:36',
            'message' => 'required|string|min:10|max:5000',
        ]);

        $open = DB::table('bx_tickets')->where('user_id', $user->id)->where('status', '!=', 'closed')->count();
        if ($open >= self::MAX_OPEN_TICKETS) {
            return new JsonResponse([
                'errors' => [['code' => 'TooManyTickets', 'status' => '422', 'detail' => 'You already have ' . self::MAX_OPEN_TICKETS . ' open tickets. Please close one before opening another.']],
            ], 422);
        }

        $serverId = null;
        if (!empty($data['server'])) {
            $server = $this->findAccessibleServer($user, $data['server']);
            if (!$server) {
                return new JsonResponse([
                    'errors' => [['code' => 'ServerNotFound', 'status' => '422', 'detail' => 'That server could not be found on your account.']],
                ], 422);
            }
            $serverId = $server->id;
        }

        $now = CarbonImmutable::now();
        $id = DB::transaction(function () use ($user, $data, $serverId, $now) {
            $id = DB::table('bx_tickets')->insertGetId([
                'user_id' => $user->id,
                'server_id' => $serverId,
                'subject' => trim($data['subject']),
                'category' => $data['category'],
                'priority' => $data['priority'],
                'status' => 'open',
                'last_reply_at' => $now,
                'user_seen_at' => $now,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            DB::table('bx_ticket_messages')->insert([
                'ticket_id' => $id,
                'user_id' => $user->id,
                'is_staff' => false,
                'message' => trim($data['message']),
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            return $id;
        });

        return $this->showPayload($user, $id, 201);
    }

    public function show(Request $request, int $ticket): JsonResponse
    {
        $user = $request->user();
        $this->findOwnTicket($user, $ticket);

        DB::table('bx_tickets')->where('id', $ticket)->update(['user_seen_at' => CarbonImmutable::now()]);

        return $this->showPayload($user, $ticket);
    }

    public function reply(Request $request, int $ticket): JsonResponse
    {
        $user = $request->user();
        $this->findOwnTicket($user, $ticket);
        $data = $request->validate(['message' => 'required|string|min:1|max:5000']);

        $now = CarbonImmutable::now();
        DB::transaction(function () use ($user, $ticket, $data, $now) {
            DB::table('bx_ticket_messages')->insert([
                'ticket_id' => $ticket,
                'user_id' => $user->id,
                'is_staff' => false,
                'message' => trim($data['message']),
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            // A customer reply (even on a closed ticket) puts it back in the staff queue.
            DB::table('bx_tickets')->where('id', $ticket)->update([
                'status' => 'open',
                'last_reply_at' => $now,
                'user_seen_at' => $now,
                'updated_at' => $now,
            ]);
        });

        return $this->showPayload($user, $ticket);
    }

    public function close(Request $request, int $ticket): JsonResponse
    {
        $user = $request->user();
        $this->findOwnTicket($user, $ticket);

        DB::table('bx_tickets')->where('id', $ticket)->update([
            'status' => 'closed',
            'user_seen_at' => CarbonImmutable::now(),
            'updated_at' => CarbonImmutable::now(),
        ]);

        return $this->showPayload($user, $ticket);
    }

    private function findOwnTicket(User $user, int $ticket): object
    {
        $row = DB::table('bx_tickets')->where('id', $ticket)->where('user_id', $user->id)->first();
        abort_if(!$row, 404, 'Ticket not found.');

        return $row;
    }

    private function findAccessibleServer(User $user, string $identifier): ?Server
    {
        $query = $user->root_admin ? Server::query() : $user->accessibleServers();

        return $query
            ->where(fn ($q) => $q->where('servers.uuidShort', $identifier)->orWhere('servers.uuid', $identifier))
            ->first();
    }

    private function showPayload(User $user, int $ticket, int $status = 200): JsonResponse
    {
        $row = DB::table('bx_tickets as t')
            ->leftJoin('servers as s', 's.id', '=', 't.server_id')
            ->where('t.id', $ticket)
            ->where('t.user_id', $user->id)
            ->first(['t.*', 's.uuidShort as server_identifier', 's.name as server_name']);
        abort_if(!$row, 404, 'Ticket not found.');

        $messages = DB::table('bx_ticket_messages as m')
            ->leftJoin('users as u', 'u.id', '=', 'm.user_id')
            ->where('m.ticket_id', $ticket)
            ->orderBy('m.id')
            ->get(['m.*', 'u.username', 'u.name_first']);

        return new JsonResponse([
            'ticket' => $this->presentTicket($row, $messages->last()),
            'messages' => $messages->map(fn ($message) => [
                'id' => (int) $message->id,
                'message' => $message->message,
                'is_staff' => (bool) $message->is_staff,
                'author' => $message->is_staff
                    ? ($message->name_first ?: $message->username ?: 'Support Team')
                    : ($message->username ?: 'You'),
                'created_at' => $this->iso($message->created_at),
            ])->values(),
        ], $status);
    }

    private function presentTicket(object $ticket, ?object $latest = null): array
    {
        $unread = $ticket->last_staff_reply_at !== null
            && ($ticket->user_seen_at === null || $ticket->user_seen_at < $ticket->last_staff_reply_at);

        return [
            'id' => (int) $ticket->id,
            'subject' => $ticket->subject,
            'category' => $ticket->category,
            'priority' => $ticket->priority,
            'status' => $ticket->status,
            'server' => $ticket->server_id && !empty($ticket->server_identifier)
                ? ['identifier' => $ticket->server_identifier, 'name' => $ticket->server_name]
                : null,
            'unread' => $unread,
            'preview' => $latest ? Str::limit(preg_replace('/\s+/', ' ', $latest->message), 110) : null,
            'preview_is_staff' => $latest ? (bool) $latest->is_staff : false,
            'created_at' => $this->iso($ticket->created_at),
            'last_reply_at' => $this->iso($ticket->last_reply_at ?? $ticket->created_at),
        ];
    }

    private function iso(?string $value): ?string
    {
        return $value ? CarbonImmutable::parse($value)->toIso8601String() : null;
    }
}
