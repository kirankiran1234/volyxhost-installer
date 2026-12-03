@extends('layouts.admin')

@section('title')
    Drive Backups
@endsection

@section('content-header')
    <h1>Drive Backups<small>Daily server backups to your Google Drive.</small></h1>
    <ol class="breadcrumb">
        <li><a href="{{ route('admin.index') }}">Admin</a></li>
        <li class="active">Drive Backups</li>
    </ol>
@endsection

@section('content')
<style>
  /* Cards use the theme's own .box colours (AdminLTE info-boxes stay white in the dark theme). */
  .vxb-card { display:flex; align-items:stretch; min-height:92px; margin-bottom:20px; overflow:hidden; border-top-width:0; }
  .vxb-card-icon { flex:0 0 84px; display:flex; align-items:center; justify-content:center; font-size:34px; color:#fff; }
  .vxb-card-body { padding:12px 14px; min-width:0; flex:1; }
  .vxb-card-label { font-size:12px; text-transform:uppercase; letter-spacing:.06em; opacity:.6; }
  .vxb-card-value { font-size:18px; font-weight:700; margin-top:2px; }
  .vxb-card-sub { font-size:12px; opacity:.75; margin-top:2px; word-break:break-word; }
  .vxb-card .progress { background:rgba(255,255,255,.1); box-shadow:none; }
  .vxb-help { color:#8b93b7; font-size:12px; margin:4px 0 0; }
  /* Own tick boxes: the admin theme hides inputs inside .checkbox/.radio and never draws the tick. */
  .vxb-check label { display:flex; align-items:center; gap:8px; margin:5px 0; font-weight:normal; cursor:pointer; }
  .vxb-check input, .vxb-list input { width:16px; height:16px; margin:0; accent-color:#7C5CFF; cursor:pointer; flex:none; }
  .vxb-list label { display:flex; align-items:center; gap:8px; }
  .vxb-list { max-height:260px; overflow:auto; border:1px solid rgba(255,255,255,.08); border-radius:6px; padding:6px 10px; margin-top:8px; }
  .vxb-list label { display:block; font-weight:normal; margin:4px 0; cursor:pointer; }
  .vxb-list small { opacity:.6; }
  .vxb-steps li { margin-bottom:8px; line-height:1.6; }
  .vxb-steps code { word-break:break-all; }
  .vxb-status td { vertical-align:middle !important; }
  .vxb-bar { height:6px; margin:6px 0 0; border-radius:3px; }
  .vxb-err { color:#f87171; font-size:12px; display:block; margin-top:3px; }
  .vxb-empty { text-align:center; color:#8b93b7; padding:30px 10px; }
</style>

<div id="vxb-alert"></div>

<div class="row vxb-cards">
  <div class="col-md-3 col-sm-6"><div class="box vxb-card"><div class="vxb-card-icon" style="background:#2563EB;"><i class="fa fa-google"></i></div>
    <div class="vxb-card-body"><div class="vxb-card-label">Google Drive</div><div class="vxb-card-value" id="vxb-c-drive">…</div><div class="vxb-card-sub" id="vxb-c-drive-sub"></div></div></div></div>
  <div class="col-md-3 col-sm-6"><div class="box vxb-card"><div class="vxb-card-icon" style="background:#7C5CFF;"><i class="fa fa-clock-o"></i></div>
    <div class="vxb-card-body"><div class="vxb-card-label">Schedule</div><div class="vxb-card-value" id="vxb-c-schedule">…</div><div class="vxb-card-sub" id="vxb-c-schedule-sub"></div></div></div></div>
  <div class="col-md-3 col-sm-6"><div class="box vxb-card"><div class="vxb-card-icon" style="background:#16A34A;"><i class="fa fa-check-circle"></i></div>
    <div class="vxb-card-body"><div class="vxb-card-label">Last run</div><div class="vxb-card-value" id="vxb-c-last">…</div><div class="vxb-card-sub" id="vxb-c-last-sub"></div></div></div></div>
  <div class="col-md-3 col-sm-6"><div class="box vxb-card"><div class="vxb-card-icon" style="background:#D97706;"><i class="fa fa-database"></i></div>
    <div class="vxb-card-body"><div class="vxb-card-label">Drive storage</div><div class="vxb-card-value" id="vxb-c-storage">…</div>
      <div class="progress" style="margin:6px 0 2px;height:4px;"><div class="progress-bar progress-bar-warning" id="vxb-c-storage-bar" style="width:0%"></div></div>
      <div class="vxb-card-sub" id="vxb-c-storage-sub"></div></div></div></div>
</div>

<div class="row">
  <div class="col-md-7">
    <div class="box box-primary">
      <div class="box-header with-border">
        <h3 class="box-title"><i class="fa fa-heartbeat"></i> Live status <small id="vxb-run-title"></small></h3>
        <div class="box-tools pull-right">
          <button id="vxb-run" type="button" class="btn btn-primary btn-sm"><i class="fa fa-play"></i> Run now</button>
          <button id="vxb-cancel" type="button" class="btn btn-danger btn-sm" style="display:none;"><i class="fa fa-stop"></i> Cancel</button>
        </div>
      </div>
      <div class="box-body table-responsive no-padding">
        <table class="table table-hover vxb-status">
          <thead><tr><th>Server</th><th>Node</th><th>Status</th><th style="width:30%;">Size</th><th>Drive</th></tr></thead>
          <tbody id="vxb-items"><tr><td colspan="5" class="vxb-empty">Loading…</td></tr></tbody>
        </table>
      </div>
      <div class="box-footer"><p class="vxb-help" style="margin:0;">
        For each server: the node makes a backup → the panel streams it straight into Google Drive (nothing is stored on the panel's disk) →
        yesterday's file is replaced → the backup is deleted from the node. Servers are done one at a time.</p></div>
    </div>

    <div class="box box-default">
      <div class="box-header with-border"><h3 class="box-title"><i class="fa fa-history"></i> Recent runs</h3></div>
      <div class="box-body table-responsive no-padding">
        <table class="table table-hover">
          <thead><tr><th>#</th><th>Started</th><th>How</th><th>Result</th><th>Took</th></tr></thead>
          <tbody id="vxb-runs"><tr><td colspan="5" class="vxb-empty">No runs yet.</td></tr></tbody>
        </table>
      </div>
    </div>
  </div>

  <div class="col-md-5">
    <div class="box box-success">
      <div class="box-header with-border"><h3 class="box-title"><i class="fa fa-cog"></i> Settings</h3></div>
      <div class="box-body">
        <div class="vxb-check" style="margin-bottom:10px;"><label><input type="checkbox" id="vxb-enabled" {{ $settings['enabled'] ? 'checked' : '' }}> <strong>Back up every day</strong></label></div>
        <div class="form-group">
          <label for="vxb-time">Time</label>
          <input id="vxb-time" type="time" class="form-control" value="{{ $settings['time'] }}" style="max-width:160px;">
          <p class="vxb-help">Panel time ({{ $timezone }}). Pick a quiet hour, e.g. 03:00.</p>
        </div>
        <div class="form-group">
          <label>Which servers?</label>
          <div class="vxb-check"><label><input type="radio" name="vxb-mode" value="all"> All servers <small class="text-muted">({{ $servers->count() }})</small></label></div>
          <div class="vxb-check"><label><input type="radio" name="vxb-mode" value="nodes"> All servers on the nodes I tick</label></div>
          <div class="vxb-check"><label><input type="radio" name="vxb-mode" value="servers"> Only the servers I tick</label></div>
          <div class="vxb-list" id="vxb-nodes" style="display:none;">
            @foreach ($nodes as $node)
              <label><input type="checkbox" value="{{ $node->id }}"> {{ $node->name }} <small>({{ $node->servers_count }} {{ $node->servers_count === 1 ? 'server' : 'servers' }})</small></label>
            @endforeach
          </div>
          <div id="vxb-servers-wrap" style="display:none;">
            <input id="vxb-search" type="search" class="form-control input-sm" placeholder="Search servers…" style="margin-top:8px;">
            <div class="vxb-list" id="vxb-servers">
              @foreach ($servers as $server)
                <label data-name="{{ strtolower($server->name . ' ' . $server->uuidShort . ' ' . optional($server->node)->name) }}"><input type="checkbox" value="{{ $server->id }}">
                  {{ $server->name }} <small>· {{ optional($server->node)->name }} · {{ $server->uuidShort }}</small></label>
              @endforeach
            </div>
          </div>
        </div>
        <button id="vxb-save" type="button" class="btn btn-success"><i class="fa fa-save"></i> Save settings</button>
        <span id="vxb-save-msg" class="vxb-help" style="margin-left:10px;"></span>
      </div>
    </div>

    <div class="box box-primary">
      <div class="box-header with-border"><h3 class="box-title"><i class="fa fa-google"></i> Google Drive account</h3></div>
      <div class="box-body">
        <div id="vxb-account"></div>

        <p style="margin-top:10px;"><a href="#" id="vxb-toggle-steps"><i class="fa fa-question-circle"></i> How do I connect my Google Drive? (one-time, ~5 minutes)</a></p>
        <ol class="vxb-steps" id="vxb-steps" style="display:none;padding-left:18px;">
          <li>Open <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener">Google Cloud Console</a> with the Google account whose Drive should get the backups, and create a project (e.g. <em>VolyxHost Backups</em>).</li>
          <li>Go to <a href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noopener">Google Drive API</a> and press <strong>Enable</strong>.</li>
          <li>Open <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noopener">Google Auth Platform</a> → <strong>Get started</strong>: app name <em>VolyxHost Backups</em>, your email, audience <strong>External</strong>, then create.</li>
          <li>In <strong>Audience</strong>, press <strong>Publish app</strong> (status <em>In production</em>). <br><small class="text-muted">In "Testing" mode Google disconnects the panel after 7 days.</small></li>
          <li>In <strong>Clients</strong> → <strong>Create client</strong> → type <strong>Web application</strong>. Under <em>Authorized redirect URIs</em> add exactly:<br><code id="vxb-redirect">{{ $redirectUri }}</code> <a href="#" id="vxb-copy-redirect"><i class="fa fa-copy"></i> copy</a></li>
          <li>Press <strong>Create</strong>, then paste the <strong>Client ID</strong> and <strong>Client secret</strong> below and press <strong>Save &amp; connect</strong>.</li>
          <li>Pick your Google account and allow access. If Google shows <em>"Google hasn't verified this app"</em>, press <strong>Advanced → Go to VolyxHost Backups</strong> — it is your own app.</li>
        </ol>

        <div class="form-group">
          <label for="vxb-client-id">Client ID</label>
          <input id="vxb-client-id" type="text" class="form-control" value="{{ $settings['clientId'] }}" placeholder="1234-abc.apps.googleusercontent.com">
        </div>
        <div class="form-group">
          <label for="vxb-client-secret">Client secret</label>
          <input id="vxb-client-secret" type="password" class="form-control" autocomplete="new-password" placeholder="{{ $settings['hasSecret'] ? 'Saved - paste a new one to replace it' : 'GOCSPX-…' }}">
          <p class="vxb-help">Stored encrypted. The panel only gets access to files it creates itself (the <strong>{{ $folder }}</strong> folder), nothing else in your Drive.</p>
        </div>
        <button id="vxb-connect" type="button" class="btn btn-primary"><i class="fa fa-link"></i> Save &amp; connect Google Drive</button>
        <button id="vxb-disconnect" type="button" class="btn btn-default" style="display:none;"><i class="fa fa-unlink"></i> Disconnect</button>
      </div>
    </div>
  </div>
</div>
@endsection

@section('footer-scripts')
  @parent
  <script>
  (function () {
    var BASE = '/extensions/volyxbackup/admin';
    var START = {!! json_encode(['selection' => $settings['selection'], 'connected' => $settings['connected'], 'folder' => $folder], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) !!};
    var $ = function (s) { return document.querySelector(s); };
    var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
    var token = (document.querySelector('meta[name="_token"]') || {}).content || '';
    var timer = null;

    function api(method, path, body) {
      return fetch(BASE + path, {
        method: method, credentials: 'same-origin',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': token },
        body: body ? JSON.stringify(body) : undefined
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (d) {
          if (!res.ok) throw new Error(d.error || d.message || ('Request failed (HTTP ' + res.status + ')'));
          return d;
        });
      });
    }
    function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
    function size(b) {
      b = Number(b) || 0;
      if (b >= 1099511627776) return (b / 1099511627776).toFixed(2) + ' TB';
      if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
      if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
      return Math.round(b / 1024) + ' KB';
    }
    function when(iso) {
      if (!iso) return '';
      var d = new Date(String(iso).replace(' ', 'T')), s = (Date.now() - d.getTime()) / 1000;
      if (isNaN(s)) return iso;
      var future = s < 0; s = Math.abs(s);
      var t = s < 60 ? Math.round(s) + 's' : s < 3600 ? Math.round(s / 60) + 'm' : s < 86400 ? Math.floor(s / 3600) + 'h ' + Math.round(s % 3600 / 60) + 'm' : Math.round(s / 86400) + 'd';
      return future ? 'in ' + t : t + ' ago';
    }
    function took(a, b) {
      if (!a || !b) return '';
      var s = (new Date(String(b).replace(' ', 'T')) - new Date(String(a).replace(' ', 'T'))) / 1000;
      return s < 60 ? Math.round(s) + 's' : s < 3600 ? Math.round(s / 60) + 'm' : Math.floor(s / 3600) + 'h ' + Math.round(s % 3600 / 60) + 'm';
    }
    function alertBox(kind, html) {
      var box = $('#vxb-alert');
      box.className = 'alert alert-' + kind;
      box.innerHTML = '';
      box.appendChild(document.createTextNode(html));
    }

    // ---- result of the Google sign-in redirect
    var q = new URLSearchParams(window.location.search);
    if (q.get('drive') === 'connected') alertBox('success', '✓ Google Drive connected. Backups go to the "' + START.folder + '" folder.');
    if (q.get('drive') === 'error') alertBox('danger', 'Could not connect Google Drive: ' + (q.get('reason') || 'unknown error'));
    if (q.get('drive') === 'missing') alertBox('warning', 'Save the Client ID and Client secret first.');
    if (q.get('drive')) history.replaceState(null, '', window.location.pathname);

    // ---- settings form
    function mode() { var r = $('input[name="vxb-mode"]:checked'); return r ? r.value : 'all'; }
    function showLists() {
      $('#vxb-nodes').style.display = mode() === 'nodes' ? '' : 'none';
      $('#vxb-servers-wrap').style.display = mode() === 'servers' ? '' : 'none';
    }
    $$('input[name="vxb-mode"]').forEach(function (r) { r.checked = r.value === START.selection.mode; r.addEventListener('change', showLists); });
    $$('#vxb-nodes input').forEach(function (c) { c.checked = START.selection.nodes.indexOf(+c.value) !== -1; });
    $$('#vxb-servers input').forEach(function (c) { c.checked = START.selection.servers.indexOf(+c.value) !== -1; });
    showLists();
    $('#vxb-search').addEventListener('input', function () {
      var s = this.value.toLowerCase().trim();
      $$('#vxb-servers label').forEach(function (l) { l.style.display = !s || l.getAttribute('data-name').indexOf(s) !== -1 ? '' : 'none'; });
    });

    function settingsBody() {
      return {
        enabled: $('#vxb-enabled').checked, time: $('#vxb-time').value || '03:00', mode: mode(),
        nodes: $$('#vxb-nodes input:checked').map(function (c) { return +c.value; }),
        servers: $$('#vxb-servers input:checked').map(function (c) { return +c.value; }),
        client_id: $('#vxb-client-id').value.trim(), client_secret: $('#vxb-client-secret').value.trim()
      };
    }
    $('#vxb-save').addEventListener('click', function () {
      var btn = this, msg = $('#vxb-save-msg');
      btn.disabled = true; msg.className = 'vxb-help'; msg.textContent = 'Saving…';
      api('POST', '/settings', settingsBody()).then(function (d) {
        $('#vxb-client-secret').value = '';
        msg.className = 'text-success'; msg.textContent = '✓ Saved · ' + d.count + ' server' + (d.count === 1 ? '' : 's') + ' selected';
        refresh();
      }).catch(function (e) { msg.className = 'text-danger'; msg.textContent = e.message; }).then(function () { btn.disabled = false; });
    });

    // ---- Google account
    $('#vxb-toggle-steps').addEventListener('click', function (e) { e.preventDefault(); var s = $('#vxb-steps'); s.style.display = s.style.display === 'none' ? '' : 'none'; });
    $('#vxb-copy-redirect').addEventListener('click', function (e) {
      e.preventDefault();
      var t = $('#vxb-redirect').textContent, a = this;
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { a.innerHTML = '<i class="fa fa-check"></i> copied'; }).catch(function () { window.prompt('Copy this:', t); });
    });
    $('#vxb-connect').addEventListener('click', function () {
      var btn = this;
      if (!$('#vxb-client-id').value.trim()) { alertBox('warning', 'Paste the Client ID first (see "How do I connect my Google Drive?").'); $('#vxb-steps').style.display = ''; return; }
      btn.disabled = true;
      api('POST', '/settings', settingsBody()).then(function () { window.location = BASE + '/oauth/connect'; })
        .catch(function (e) { alertBox('danger', e.message); btn.disabled = false; });
    });
    $('#vxb-disconnect').addEventListener('click', function () {
      if (!confirm('Disconnect Google Drive? Daily backups stop until you connect again. Files already in Drive stay there.')) return;
      api('POST', '/oauth/disconnect').then(refresh).catch(function (e) { alertBox('danger', e.message); });
    });

    // ---- runs
    $('#vxb-run').addEventListener('click', function () {
      var btn = this;
      if (!confirm('Back up the selected servers to Google Drive now?')) return;
      btn.disabled = true;
      api('POST', '/run').then(function () { alertBox('info', 'Starting… the run begins within a minute.'); refresh(); })
        .catch(function (e) { alertBox('danger', e.message); }).then(function () { btn.disabled = false; });
    });
    $('#vxb-cancel').addEventListener('click', function () {
      if (!confirm('Stop after the current server? Servers not started yet are skipped.')) return;
      api('POST', '/cancel').then(refresh);
    });

    var LABELS = {
      queued: ['default', 'Waiting'], backing_up: ['info', 'Backing up on node'], uploading: ['primary', 'Uploading to Drive'],
      done: ['success', 'Done'], failed: ['danger', 'Failed'], skipped: ['warning', 'Skipped'], cancelled: ['default', 'Cancelled']
    };

    function render(d) {
      // cards
      $('#vxb-c-drive').textContent = d.connected ? 'Connected' : 'Not connected';
      $('#vxb-c-drive-sub').textContent = d.connected ? (d.account || 'Google account') + ' · folder "' + START.folder + '"' : 'Set it up on the right →';
      $('#vxb-c-schedule').textContent = d.enabled ? 'Daily at ' + d.time : 'Off';
      $('#vxb-c-schedule-sub').textContent = d.requested ? 'Manual run starting…' : (d.nextRun ? 'Next run ' + when(d.nextRun) : 'Tick "Back up every day" and save');
      var last = d.runs && d.runs.find(function (r) { return r.status !== 'running'; });
      $('#vxb-c-last').textContent = last ? '✅ ' + last.ok + ' · ❌ ' + last.failed : '—';
      $('#vxb-c-last-sub').textContent = last ? when(last.finished_at) + (last.error ? ' · ' + last.error : '') : 'No finished runs yet';
      if (d.storage && d.storage.usage) {
        var used = Number(d.storage.usage), lim = Number(d.storage.limit || 0);
        $('#vxb-c-storage').textContent = size(used) + (lim ? ' / ' + size(lim) : '');
        $('#vxb-c-storage-bar').style.width = (lim ? Math.min(100, used / lim * 100) : 0) + '%';
        $('#vxb-c-storage-sub').textContent = lim ? Math.round(used / lim * 100) + '% of your Google storage used' : 'unlimited storage';
      } else {
        $('#vxb-c-storage').textContent = d.connected ? 'n/a' : '—';
        $('#vxb-c-storage-sub').textContent = d.connected ? 'Google did not report storage' : '';
      }

      // account box
      var acc = $('#vxb-account');
      acc.innerHTML = '';
      var p = el('p', d.connected ? 'text-success' : 'text-warning');
      p.style.fontWeight = '600';
      p.textContent = d.connected ? '✓ Connected' + (d.account ? ' as ' + d.account : '') : '⚠ Not connected yet';
      acc.appendChild(p);
      $('#vxb-disconnect').style.display = d.connected ? '' : 'none';
      $('#vxb-connect').innerHTML = d.connected ? '<i class="fa fa-refresh"></i> Reconnect / switch account' : '<i class="fa fa-link"></i> Save &amp; connect Google Drive';

      // live status
      var running = d.latest && d.latest.status === 'running';
      $('#vxb-cancel').style.display = running || d.requested ? '' : 'none';
      $('#vxb-run').disabled = running || d.requested;
      $('#vxb-run-title').textContent = d.latest ? '· run #' + d.latest.id + ' ' + (running ? '(running)' : '(' + d.latest.status + ', ' + when(d.latest.finished_at) + ')') : '';
      var body = $('#vxb-items');
      body.innerHTML = '';
      if (!d.items || !d.items.length) {
        var tr = el('tr'), td = el('td', 'vxb-empty', d.connected ? 'No runs yet. Save your settings, then press "Run now" to test.' : 'Connect Google Drive first.');
        td.colSpan = 5; tr.appendChild(td); body.appendChild(tr);
      }
      (d.items || []).forEach(function (it) {
        var tr = el('tr');
        var name = el('td'); name.appendChild(el('strong', '', it.server_name)); name.appendChild(el('div', 'vxb-help', it.server_short)); tr.appendChild(name);
        tr.appendChild(el('td', '', it.node_name));
        var st = el('td'), lab = LABELS[it.status] || ['default', it.status];
        var badge = el('span', 'label label-' + lab[0], lab[1]);
        if (it.status === 'backing_up' || it.status === 'uploading') { var sp = el('i', 'fa fa-spinner fa-spin'); badge.insertBefore(document.createTextNode(' '), badge.firstChild); badge.insertBefore(sp, badge.firstChild); }
        st.appendChild(badge);
        if (it.error) st.appendChild(el('span', 'vxb-err', it.error));
        tr.appendChild(st);
        var sz = el('td');
        if (it.status === 'uploading' && Number(it.bytes) > 0) {
          sz.appendChild(el('span', '', size(it.uploaded) + ' / ' + size(it.bytes)));
          var bar = el('div', 'progress vxb-bar'), fill = el('div', 'progress-bar progress-bar-striped active');
          fill.style.width = Math.min(100, it.uploaded / it.bytes * 100) + '%'; bar.appendChild(fill); sz.appendChild(bar);
        } else if (it.status === 'done') {
          sz.textContent = size(it.uploaded || it.bytes) + ' · ' + took(it.started_at, it.finished_at);
        } else if (Number(it.bytes) > 0) {
          sz.textContent = size(it.bytes);
        }
        tr.appendChild(sz);
        var dr = el('td');
        if (it.drive_link) { var a = el('a', '', 'Open'); a.href = it.drive_link; a.target = '_blank'; a.rel = 'noopener'; dr.appendChild(a); }
        tr.appendChild(dr);
        body.appendChild(tr);
      });

      // history
      var hist = $('#vxb-runs');
      hist.innerHTML = '';
      (d.runs || []).forEach(function (r) {
        var tr = el('tr');
        tr.appendChild(el('td', '', '#' + r.id));
        tr.appendChild(el('td', '', when(r.started_at)));
        tr.appendChild(el('td', '', r.trigger === 'manual' ? 'Run now' : 'Daily'));
        var res = el('td');
        if (r.status === 'running') res.appendChild(el('span', 'label label-info', 'Running'));
        else res.appendChild(el('span', 'label label-' + (r.failed ? (r.ok ? 'warning' : 'danger') : 'success'), r.ok + ' ok · ' + r.failed + ' failed' + (r.status === 'cancelled' ? ' · cancelled' : '')));
        if (r.error) res.appendChild(el('span', 'vxb-err', r.error));
        tr.appendChild(res);
        tr.appendChild(el('td', '', took(r.started_at, r.finished_at)));
        hist.appendChild(tr);
      });
      if (!d.runs || !d.runs.length) { var e = el('tr'), c = el('td', 'vxb-empty', 'No runs yet.'); c.colSpan = 5; e.appendChild(c); hist.appendChild(e); }

      return running || d.requested;
    }

    function refresh() {
      clearTimeout(timer);
      api('GET', '/status').then(function (d) {
        var busy = render(d);
        timer = setTimeout(refresh, busy ? 4000 : 30000);
      }).catch(function () { timer = setTimeout(refresh, 10000); });
    }
    refresh();
  })();
  </script>
@endsection
