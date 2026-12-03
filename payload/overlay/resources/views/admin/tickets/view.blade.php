@extends('layouts.admin')

@section('title')
    Ticket #{{ $ticket->id }}
@endsection

@section('content-header')
    <h1>Ticket #{{ $ticket->id }}<small>{{ \Illuminate\Support\Str::limit($ticket->subject, 60) }}</small></h1>
    <ol class="breadcrumb">
        <li><a href="{{ route('admin.index') }}">Admin</a></li>
        <li><a href="{{ route('admin.tickets') }}">Support Tickets</a></li>
        <li class="active">#{{ $ticket->id }}</li>
    </ol>
@endsection

@section('content')
@include('admin.tickets.partials.style')
@php
    $customerName = trim(($ticket->name_first ?? '') . ' ' . ($ticket->name_last ?? '')) ?: $ticket->username;
    $opened = \Carbon\CarbonImmutable::parse($ticket->created_at);
    $lastDay = null;
@endphp
<div class="bxt">
    <a href="{{ route('admin.tickets') }}" class="bxt-back">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
        All tickets
    </a>

    <div class="bxt-view">
        <div>
            <div class="bxt-card bxt-head">
                <div class="bxt-head-pills">
                    <span class="bxt-status st-{{ $ticket->status }}">{{ $statuses[$ticket->status] ?? ucfirst($ticket->status) }}</span>
                    <span class="bxt-pri pri-{{ $ticket->priority }}">{{ $priorities[$ticket->priority] ?? ucfirst($ticket->priority) }} priority</span>
                    <span class="bxt-chip">{{ $categories[$ticket->category] ?? ucfirst($ticket->category) }}</span>
                </div>
                <h2>{{ $ticket->subject }}</h2>
                <div class="bxt-head-meta">
                    <span>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>
                        {{ $customerName }}
                    </span>
                    <span title="{{ $opened->toDayDateTimeString() }}">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
                        Opened {{ $opened->diffForHumans() }}
                    </span>
                    @if($ticket->server_name)
                        <span>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01"/><path d="M7 16.5h.01"/></svg>
                            {{ $ticket->server_name }}
                        </span>
                    @endif
                    <span>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                        {{ $messages->count() }} {{ \Illuminate\Support\Str::plural('message', $messages->count()) }}
                    </span>
                </div>
            </div>

            <div class="bxt-card bxt-thread">
                @foreach($messages as $message)
                    @php
                        $at = \Carbon\CarbonImmutable::parse($message->created_at);
                        $day = $at->toDateString();
                        $author = trim(($message->name_first ?? '') . ' ' . ($message->name_last ?? '')) ?: ($message->username ?? 'Deleted user');
                    @endphp
                    @if($day !== $lastDay)
                        <div class="bxt-divider">{{ $at->isToday() ? 'Today' : ($at->isYesterday() ? 'Yesterday' : $at->format('j M Y')) }}</div>
                        @php $lastDay = $day; @endphp
                    @endif
                    <div class="bxt-msg {{ $message->is_staff ? 'is-staff' : 'is-customer' }}">
                        <span class="bxt-avatar {{ $message->is_staff ? 'is-staff' : '' }}">{{ mb_substr($message->username ?? '?', 0, 1) }}</span>
                        <div class="bxt-msg-body">
                            <div class="bxt-msg-meta">
                                <strong>{{ $author }}</strong>
                                @if($message->is_staff)<span class="bxt-role">Staff</span>@endif
                                <time title="{{ $at->toDayDateTimeString() }}">{{ $at->format('g:i A') }}</time>
                            </div>
                            <div class="bxt-bubble">{{ $message->message }}</div>
                        </div>
                    </div>
                @endforeach
            </div>

            <form class="bxt-card bxt-reply" method="POST" action="{{ route('admin.tickets.reply', $ticket->id) }}" id="bxtReplyForm">
                {!! csrf_field() !!}
                @if($ticket->status === 'closed')
                    <div class="bxt-closed-note">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                        This ticket is closed. Sending a reply reopens it for the customer.
                    </div>
                @endif
                <label class="bxt-label" for="bxtMessage">Reply to {{ $customerName }}</label>
                <textarea class="bxt-textarea" id="bxtMessage" name="message" maxlength="5000" required placeholder="Write your reply…">{{ old('message') }}</textarea>
                <div class="bxt-reply-foot">
                    <small><span id="bxtCount">0</span> / 5000 · Ctrl + Enter to send</small>
                    <div class="bxt-reply-actions">
                        <button type="submit" name="after" value="closed" class="bxt-btn bxt-btn-ghost">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                            Send &amp; Close
                        </button>
                        <button type="submit" name="after" value="answered" class="bxt-btn bxt-btn-primary">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>
                            Send Reply
                        </button>
                    </div>
                </div>
            </form>
        </div>

        <aside>
            <div class="bxt-card">
                <div class="bxt-card-head"><h3>Customer</h3></div>
                <div class="bxt-card-body">
                    <div class="bxt-side-person">
                        <span class="bxt-avatar">{{ mb_substr($ticket->username, 0, 1) }}</span>
                        <div>
                            <strong>{{ $customerName }}</strong>
                            <span>{{ $ticket->email }}</span>
                        </div>
                    </div>
                    <dl class="bxt-kv">
                        <div><dt>Username</dt><dd>{{ $ticket->username }}</dd></div>
                        <div><dt>Member since</dt><dd>{{ \Carbon\CarbonImmutable::parse($ticket->user_created_at)->format('j M Y') }}</dd></div>
                    </dl>
                    <div class="bxt-links">
                        <a class="bxt-btn bxt-btn-ghost" href="{{ route('admin.users.view', $ticket->user_id) }}">View user</a>
                    </div>
                </div>
            </div>

            <div class="bxt-card">
                <div class="bxt-card-head"><h3>Server</h3></div>
                <div class="bxt-card-body">
                    @if($ticket->server_name)
                        <dl class="bxt-kv">
                            <div><dt>Name</dt><dd>{{ $ticket->server_name }}</dd></div>
                            <div><dt>Node</dt><dd>{{ $ticket->node_name ?? '—' }}</dd></div>
                            <div><dt>Identifier</dt><dd>{{ $ticket->server_identifier }}</dd></div>
                        </dl>
                        <div class="bxt-links">
                            <a class="bxt-btn bxt-btn-ghost" href="{{ route('admin.servers.view', $ticket->server_id) }}">Manage in admin</a>
                            <a class="bxt-btn bxt-btn-ghost" href="/server/{{ $ticket->server_identifier }}" target="_blank" rel="noopener">Open server panel</a>
                        </div>
                    @else
                        <p class="bxt-muted" style="margin: 0">This ticket isn't linked to a server.</p>
                    @endif
                </div>
            </div>

            <form class="bxt-card" method="POST" action="{{ route('admin.tickets.update', $ticket->id) }}">
                {!! csrf_field() !!}
                <div class="bxt-card-head"><h3>Ticket</h3></div>
                <div class="bxt-card-body bxt-form-row">
                    <div>
                        <label class="bxt-label" for="bxtStatus">Status</label>
                        <select class="bxt-select" id="bxtStatus" name="status">
                            @foreach($statuses as $value => $label)
                                <option value="{{ $value }}" @selected($ticket->status === $value)>{{ $label }}</option>
                            @endforeach
                        </select>
                    </div>
                    <div>
                        <label class="bxt-label" for="bxtPriority">Priority</label>
                        <select class="bxt-select" id="bxtPriority" name="priority">
                            @foreach($priorities as $value => $label)
                                <option value="{{ $value }}" @selected($ticket->priority === $value)>{{ $label }}</option>
                            @endforeach
                        </select>
                    </div>
                    <button type="submit" class="bxt-btn bxt-btn-primary">Save changes</button>
                </div>
            </form>

            @if($history->isNotEmpty())
                <div class="bxt-card">
                    <div class="bxt-card-head"><h3>Other tickets</h3></div>
                    <div class="bxt-card-body bxt-history" style="padding-top: 6px; padding-bottom: 6px">
                        @foreach($history as $other)
                            <a href="{{ route('admin.tickets.view', $other->id) }}">
                                <strong>#{{ $other->id }} {{ $other->subject }}</strong>
                                <span class="bxt-status st-{{ $other->status }}">{{ $statuses[$other->status] ?? ucfirst($other->status) }}</span>
                            </a>
                        @endforeach
                    </div>
                </div>
            @endif

            <form class="bxt-card" method="POST" action="{{ route('admin.tickets.delete', $ticket->id) }}" onsubmit="return confirm('Delete ticket #{{ $ticket->id }} and all of its messages? This cannot be undone.');">
                {!! csrf_field() !!}
                {!! method_field('DELETE') !!}
                <div class="bxt-card-body">
                    <button type="submit" class="bxt-btn bxt-btn-danger" style="width: 100%">Delete ticket</button>
                </div>
            </form>
        </aside>
    </div>
</div>
@endsection

@section('footer-scripts')
    @parent
    <script>
        (function () {
            var form = document.getElementById('bxtReplyForm');
            var box = document.getElementById('bxtMessage');
            var count = document.getElementById('bxtCount');
            if (!form || !box) return;
            var sync = function () {
                count.textContent = box.value.length;
                box.style.height = 'auto';
                box.style.height = Math.min(Math.max(box.scrollHeight, 130), 420) + 'px';
            };
            box.addEventListener('input', sync);
            box.addEventListener('keydown', function (event) {
                if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && box.value.trim()) {
                    event.preventDefault();
                    form.querySelector('button[value="answered"]').click();
                }
            });
            form.addEventListener('submit', function () {
                form.querySelectorAll('button[type="submit"]').forEach(function (button) {
                    setTimeout(function () { button.disabled = true; }, 0);
                });
            });
            sync();
            var thread = document.querySelector('.bxt-thread');
            if (thread && thread.lastElementChild) thread.lastElementChild.scrollIntoView({ block: 'nearest' });
        })();
    </script>
@endsection
