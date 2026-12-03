@extends('layouts.admin')

@section('title')
    Activity Logs
@endsection

@section('content-header')
    <h1>Activity Logs<small>See and delete the activity shown on each server's Activity tab.</small></h1>
    <ol class="breadcrumb">
        <li><a href="{{ route('admin.index') }}">Admin</a></li>
        <li class="active">Activity Logs</li>
    </ol>
@endsection

@section('content')
<style>
  .vxl-filters .form-group { margin-bottom:10px; }
  .vxl-table td { vertical-align:middle !important; font-size:13px; }
  .vxl-table input[type=checkbox], #vxl-all { width:16px; height:16px; accent-color:#7C5CFF; cursor:pointer; margin:0; }
  .vxl-details { font-family:Consolas,monospace; font-size:12px; word-break:break-all; max-width:460px; }
  .vxl-muted { opacity:.6; font-size:12px; }
  .vxl-bar { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
</style>

<div class="row">
  <div class="col-xs-12">
    <div class="box box-primary">
      <div class="box-header with-border"><h3 class="box-title"><i class="fa fa-filter"></i> Filter</h3></div>
      <form method="GET" action="{{ url('/extensions/volyxactivity/admin') }}" class="box-body vxl-filters">
        <div class="row">
          <div class="form-group col-md-3">
            <label>Server</label>
            <select name="server" class="form-control">
              <option value="">All servers</option>
              @foreach ($servers as $server)
                <option value="{{ $server->id }}" {{ (string) ($filters['server'] ?? '') === (string) $server->id ? 'selected' : '' }}>{{ $server->name }} ({{ $server->uuidShort }})</option>
              @endforeach
            </select>
          </div>
          <div class="form-group col-md-3">
            <label>Event</label>
            <select name="event" class="form-control">
              <option value="">All events</option>
              <option value="server:console*" {{ ($filters['event'] ?? '') === 'server:console*' ? 'selected' : '' }}>Console commands</option>
              <option value="server:file*" {{ ($filters['event'] ?? '') === 'server:file*' ? 'selected' : '' }}>File changes</option>
              <option value="server:power*" {{ ($filters['event'] ?? '') === 'server:power*' ? 'selected' : '' }}>Power (start / stop)</option>
              <option value="server:backup*" {{ ($filters['event'] ?? '') === 'server:backup*' ? 'selected' : '' }}>Backups</option>
              <optgroup label="Exact event">
                @foreach ($events as $event)
                  <option value="{{ $event }}" {{ ($filters['event'] ?? '') === $event ? 'selected' : '' }}>{{ $event }}</option>
                @endforeach
              </optgroup>
            </select>
          </div>
          <div class="form-group col-md-2">
            <label>User</label>
            <input name="user" class="form-control" value="{{ $filters['user'] ?? '' }}" placeholder="username">
          </div>
          <div class="form-group col-md-2">
            <label>From</label>
            <input name="from" type="datetime-local" class="form-control" value="{{ $filters['from'] ?? '' }}">
          </div>
          <div class="form-group col-md-2">
            <label>To</label>
            <input name="to" type="datetime-local" class="form-control" value="{{ $filters['to'] ?? '' }}">
          </div>
        </div>
        <div class="row">
          <div class="form-group col-md-6">
            <label>Text in details</label>
            <input name="search" class="form-control" value="{{ $filters['search'] ?? '' }}" placeholder="e.g. give, givexp, a file name…">
          </div>
          <div class="form-group col-md-6" style="padding-top:25px;">
            <button type="submit" class="btn btn-primary"><i class="fa fa-search"></i> Show</button>
            <a href="{{ url('/extensions/volyxactivity/admin') }}" class="btn btn-default">Clear filters</a>
          </div>
        </div>
      </form>
    </div>
  </div>
</div>

<div class="row">
  <div class="col-xs-12">
    <div class="box box-default">
      <div class="box-header with-border">
        <h3 class="box-title"><i class="fa fa-list"></i> {{ number_format($total) }} {{ $total === 1 ? 'entry' : 'entries' }} match</h3>
        <div class="box-tools pull-right vxl-bar">
          <button id="vxl-del-selected" type="button" class="btn btn-default btn-sm" disabled><i class="fa fa-trash"></i> Delete selected (<span id="vxl-count">0</span>)</button>
          <button id="vxl-del-all" type="button" class="btn btn-danger btn-sm" {{ $total ? '' : 'disabled' }}><i class="fa fa-trash"></i> Delete all {{ number_format($total) }} matching</button>
        </div>
      </div>
      <div class="box-body table-responsive no-padding">
        <table class="table table-hover vxl-table">
          <thead><tr><th style="width:30px;"><input type="checkbox" id="vxl-all" title="Select all on this page"></th><th>When</th><th>Server</th><th>User</th><th>Event</th><th>Details</th><th>IP</th></tr></thead>
          <tbody>
            @forelse ($rows as $row)
              <tr>
                <td><input type="checkbox" class="vxl-row" value="{{ $row->id }}"></td>
                <td title="{{ $row->timestamp }}">{{ \Illuminate\Support\Carbon::parse($row->timestamp)->format('d M H:i') }}<div class="vxl-muted">{{ \Illuminate\Support\Carbon::parse($row->timestamp)->diffForHumans() }}</div></td>
                <td>{{ $row->server_name ?? '—' }}</td>
                <td>{{ $row->username ?? 'system' }}</td>
                <td><code>{{ $row->event }}</code></td>
                <td class="vxl-details">{{ \Pterodactyl\BlueprintFramework\Extensions\volyxactivity\ActivityController::details($row->properties) }}</td>
                <td class="vxl-muted">{{ $row->ip }}</td>
              </tr>
            @empty
              <tr><td colspan="7" class="text-center text-muted" style="padding:30px;">No activity matches these filters.</td></tr>
            @endforelse
          </tbody>
        </table>
      </div>
      @if ($rows->hasPages())
        <div class="box-footer">{{ $rows->links() }}</div>
      @endif
    </div>
  </div>
</div>
@endsection

@section('footer-scripts')
  @parent
  <script>
  (function () {
    var FILTERS = {!! json_encode($filters, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) !!};
    var TOTAL = {{ (int) $total }};
    var token = (document.querySelector('meta[name="_token"]') || {}).content || '';
    var boxes = Array.prototype.slice.call(document.querySelectorAll('.vxl-row'));
    var all = document.getElementById('vxl-all');
    var delSelected = document.getElementById('vxl-del-selected');

    function picked() { return boxes.filter(function (b) { return b.checked; }).map(function (b) { return +b.value; }); }
    function update() {
      var n = picked().length;
      document.getElementById('vxl-count').textContent = n;
      delSelected.disabled = n === 0;
      delSelected.className = 'btn btn-sm ' + (n ? 'btn-warning' : 'btn-default');
    }
    all.addEventListener('change', function () { boxes.forEach(function (b) { b.checked = all.checked; }); update(); });
    boxes.forEach(function (b) { b.addEventListener('change', update); });

    function send(body, button) {
      button.disabled = true;
      return fetch('/extensions/volyxactivity/admin/delete', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': token },
        body: JSON.stringify(Object.assign({}, FILTERS, body))
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (d) {
          if (!res.ok) throw new Error(d.error || d.message || ('HTTP ' + res.status));
          return d;
        });
      }).then(function (d) {
        alert('Deleted ' + d.deleted + ' entr' + (d.deleted === 1 ? 'y' : 'ies') + '.');
        window.location.reload();
      }).catch(function (e) { alert(e.message); button.disabled = false; });
    }

    delSelected.addEventListener('click', function () {
      var ids = picked();
      if (ids.length && confirm('Delete ' + ids.length + ' selected entr' + (ids.length === 1 ? 'y' : 'ies') + '? This cannot be undone.')) send({ mode: 'selected', ids: ids }, this);
    });
    document.getElementById('vxl-del-all').addEventListener('click', function () {
      if (!TOTAL) return;
      if (confirm('Delete ALL ' + TOTAL + ' entries that match the current filters?\n\nThey disappear from the servers\' Activity tabs too. This cannot be undone.')) send({ mode: 'matching', expected: TOTAL }, this);
    });
  })();
  </script>
@endsection
