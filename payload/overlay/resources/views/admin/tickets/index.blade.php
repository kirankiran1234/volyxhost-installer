@extends('layouts.admin')

@section('title')
    Support Tickets
@endsection

@section('content-header')
    <h1>Support Tickets<small>Answer your customers without leaving the panel.</small></h1>
    <ol class="breadcrumb">
        <li><a href="{{ route('admin.index') }}">Admin</a></li>
        <li class="active">Support Tickets</li>
    </ol>
@endsection

@section('content')
@include('admin.tickets.partials.style')
@php
    $tabs = [
        'open' => 'Needs Reply',
        'answered' => 'Answered',
        'closed' => 'Closed',
        'all' => 'All',
    ];
    $link = fn ($status) => route('admin.tickets', array_filter(['status' => $status, 'q' => $search ?: null]));
@endphp
<div class="bxt">
    <div class="bxt-stats">
        <a href="{{ $link('open') }}" class="bxt-card bxt-stat is-open {{ $tab === 'open' ? 'is-active' : '' }}">
            <span class="bxt-stat-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v4"/><path d="M12 14h.01"/></svg>
            </span>
            <div><strong>{{ $counts['open'] }}</strong><span>Needs reply</span></div>
        </a>
        <a href="{{ $link('answered') }}" class="bxt-card bxt-stat is-answered {{ $tab === 'answered' ? 'is-active' : '' }}">
            <span class="bxt-stat-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="m8 10 2.5 2.5L16 7"/></svg>
            </span>
            <div><strong>{{ $counts['answered'] }}</strong><span>Waiting on customer</span></div>
        </a>
        <a href="{{ $link('closed') }}" class="bxt-card bxt-stat is-closed {{ $tab === 'closed' ? 'is-active' : '' }}">
            <span class="bxt-stat-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            </span>
            <div><strong>{{ $counts['closed'] }}</strong><span>Closed</span></div>
        </a>
        <a href="{{ $link('all') }}" class="bxt-card bxt-stat is-all {{ $tab === 'all' ? 'is-active' : '' }}">
            <span class="bxt-stat-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/></svg>
            </span>
            <div><strong>{{ $counts['all'] }}</strong><span>All tickets</span></div>
        </a>
    </div>

    <div class="bxt-card">
        <div class="bxt-toolbar">
            <nav class="bxt-tabs">
                @foreach($tabs as $key => $label)
                    <a href="{{ $link($key) }}" class="bxt-tab is-{{ $key }} {{ $tab === $key ? 'is-active' : '' }}">
                        {{ $label }}<em>{{ $counts[$key] }}</em>
                    </a>
                @endforeach
            </nav>
            <form class="bxt-search" method="GET" action="{{ route('admin.tickets') }}">
                <input type="hidden" name="status" value="{{ $tab }}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
                <input class="bxt-input" type="search" name="q" value="{{ $search }}" placeholder="Search subject, user, email, server or #id">
            </form>
        </div>

        @if($tickets->isEmpty())
            <div class="bxt-empty">
                <div class="bxt-empty-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><path d="m4.93 4.93 4.24 4.24"/><path d="m14.83 9.17 4.24-4.24"/><path d="m14.83 14.83 4.24 4.24"/><path d="m9.17 14.83-4.24 4.24"/></svg>
                </div>
                @if($search !== '')
                    <h4>No tickets match "{{ $search }}"</h4>
                    <p>Try another word, or search all tickets.</p>
                @elseif($tab === 'open')
                    <h4>Inbox zero</h4>
                    <p>No customer is waiting for a reply right now.</p>
                @else
                    <h4>No tickets here yet</h4>
                    <p>Tickets your customers open from the Help button show up here.</p>
                @endif
            </div>
        @else
            <div class="bxt-table-head">
                <span>Ticket</span>
                <span>Customer</span>
                <span>Server</span>
                <span>Category</span>
                <span>Priority</span>
                <span>Status</span>
                <span style="text-align: right">Last activity</span>
            </div>
            @foreach($tickets as $ticket)
                @php
                    $last = $latest->get($ticket->id);
                    $name = trim(($ticket->name_first ?? '') . ' ' . ($ticket->name_last ?? '')) ?: $ticket->username;
                    $lastAt = \Carbon\CarbonImmutable::parse($ticket->last_reply_at ?? $ticket->created_at);
                    $waitingLong = $ticket->status === 'open' && $lastAt->lt(now()->subHours(6));
                @endphp
                <a class="bxt-row" href="{{ route('admin.tickets.view', $ticket->id) }}">
                    <div style="min-width: 0">
                        <div class="bxt-row-title">
                            <span class="bxt-id">#{{ $ticket->id }}</span>
                            <strong>{{ $ticket->subject }}</strong>
                        </div>
                        @if($last)
                            <div class="bxt-row-preview">
                                @if($last->is_staff)<b>Staff:</b> @endif{{ \Illuminate\Support\Str::limit(preg_replace('/\s+/', ' ', $last->message), 120) }}
                            </div>
                        @endif
                    </div>
                    <div class="bxt-person">
                        <span class="bxt-avatar sm">{{ mb_substr($ticket->username, 0, 1) }}</span>
                        <div>
                            <strong>{{ $name }}</strong>
                            <span>{{ $ticket->email }}</span>
                        </div>
                    </div>
                    <div class="bxt-row-server {{ $ticket->server_name ? '' : 'none' }}">{{ $ticket->server_name ?? 'Not linked' }}</div>
                    <div><span class="bxt-chip">{{ $categories[$ticket->category] ?? ucfirst($ticket->category) }}</span></div>
                    <div><span class="bxt-pri pri-{{ $ticket->priority }}">{{ $priorities[$ticket->priority] ?? ucfirst($ticket->priority) }}</span></div>
                    <div><span class="bxt-status st-{{ $ticket->status }}">{{ $statuses[$ticket->status] ?? ucfirst($ticket->status) }}</span></div>
                    <div class="bxt-row-time {{ $waitingLong ? 'bxt-waiting' : '' }}" title="{{ $lastAt->toDayDateTimeString() }}">
                        {{ $lastAt->diffForHumans(null, true, true) }} ago
                    </div>
                </a>
            @endforeach
            @if($tickets->hasPages())
                <div class="bxt-pages">{!! $tickets->render() !!}</div>
            @endif
        @endif
    </div>
</div>
@endsection
