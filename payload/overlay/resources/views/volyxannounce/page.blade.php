@extends('layouts.admin')

@section('title')
    Announcements
@endsection

@section('content-header')
    <h1>Announcements<small>Describe it, let AI write it, preview it, email every user.</small></h1>
    <ol class="breadcrumb">
        <li><a href="{{ route('admin.index') }}">Admin</a></li>
        <li class="active">Announcements</li>
    </ol>
@endsection

@section('content')
<style>
  .vxa-step { display:inline-block; width:24px; height:24px; line-height:24px; border-radius:50%; background:#7C5CFF; color:#fff; text-align:center; font-weight:700; margin-right:6px; font-size:13px; }
  .vxa-help { color:#8b93b7; font-size:12px; margin:4px 0 0; }
  .vxa-frame-wrap { background:#0B0C16; border-radius:8px; padding:12px; text-align:center; }
  .vxa-frame { width:100%; height:880px; border:0; border-radius:8px; background:#0B0C16; transition:width .25s; }
  .vxa-frame.vxa-mobile { width:390px; max-width:100%; }
  .vxa-empty { color:#8b93b7; padding:120px 20px; }
  .vxa-empty .fa { font-size:42px; display:block; margin-bottom:14px; opacity:.6; }
  .vxa-aud label { display:block; font-weight:normal; padding:10px 12px; border:1px solid rgba(255,255,255,.08); border-radius:8px; margin-bottom:8px; cursor:pointer; }
  .vxa-aud input { margin-right:8px; }
  .vxa-aud .label { float:right; margin-top:2px; }
  .vxa-msg { margin-top:10px; min-height:20px; }
  .vxa-progress { margin:12px 0 0; display:none; }
  .vxa-key-ok { color:#22C55E; font-weight:600; }
  .vxa-key-missing { color:#F59E0B; font-weight:600; }
  textarea.vxa-code { font-family:Consolas,monospace; font-size:12px; }
</style>

<div class="row">
  {{-- left: describe + fine-tune + AI settings --}}
  <div class="col-md-5">
    <div class="box box-primary">
      <div class="box-header with-border"><h3 class="box-title"><span class="vxa-step">1</span> Describe your announcement</h3></div>
      <div class="box-body">
        <div class="form-group">
          <label for="vxa-brief">What do you want to tell your users?</label>
          <textarea id="vxa-brief" class="form-control" rows="6" maxlength="3000" placeholder="Write it in your own simple words, e.g.&#10;panel maintenance this sunday 2am to 4am IST, panel will be down but game servers keep running. sorry for trouble"></textarea>
          <p class="vxa-help">Simple words are fine — the AI writes the full email. It keeps your facts (dates, prices, codes) as they are.</p>
        </div>
        <div class="row">
          <div class="form-group col-sm-4">
            <label for="vxa-type">Type</label>
            <select id="vxa-type" class="form-control">
              <option>General announcement</option><option>New feature</option><option>Maintenance</option><option>Offer / sale</option>
              <option>Outage / incident</option><option>Event / giveaway</option><option>Update / news</option>
            </select>
          </div>
          <div class="form-group col-sm-4">
            <label for="vxa-tone">Tone</label>
            <select id="vxa-tone" class="form-control"><option>Friendly</option><option>Professional</option><option>Exciting</option><option>Urgent</option></select>
          </div>
          <div class="form-group col-sm-4">
            <label for="vxa-language">Language</label>
            <select id="vxa-language" class="form-control"><option>English</option><option>Hindi</option><option value="Hinglish (Hindi in English letters)">Hinglish</option></select>
          </div>
        </div>
        <div class="form-group">
          <label for="vxa-link">Button link <small class="text-muted">(optional)</small></label>
          <input id="vxa-link" type="url" class="form-control" placeholder="https://billing.volyxhost.com/... — leave empty for the game panel">
        </div>
        <button id="vxa-generate" type="button" class="btn btn-primary btn-block btn-lg"><i class="fa fa-magic"></i> &nbsp;Write it with AI</button>
        <div id="vxa-generate-msg" class="vxa-msg"></div>
      </div>
    </div>

    <div class="box box-default" id="vxa-edit-box" style="display:none;">
      <div class="box-header with-border"><h3 class="box-title"><span class="vxa-step">2</span> Fine-tune <small>changes show in the preview right away</small></h3></div>
      <div class="box-body">
        <div class="form-group">
          <label>Ask the AI to change something</label>
          <div class="input-group">
            <input id="vxa-tweak" type="text" class="form-control" maxlength="500" placeholder="e.g. make it shorter, add code VOLYX20 for 20% off, more exciting">
            <span class="input-group-btn"><button id="vxa-rewrite" class="btn btn-primary" type="button"><i class="fa fa-refresh"></i> Rewrite</button></span>
          </div>
        </div>
        <hr>
        <div class="form-group"><label>Email subject</label><input data-f="subject" class="form-control" maxlength="150"></div>
        <div class="form-group"><label>Preview line <small class="text-muted">(grey text shown after the subject in the inbox)</small></label><input data-f="preheader" class="form-control" maxlength="150"></div>
        <div class="row">
          <div class="form-group col-sm-5"><label>Badge</label><input data-f="badge" class="form-control" maxlength="30"></div>
          <div class="form-group col-sm-3"><label>Emoji</label><input data-f="emoji" class="form-control" maxlength="8"></div>
          <div class="form-group col-sm-4"><label>Colour</label><input data-f="accent" type="color" class="form-control" style="padding:2px;height:34px;"></div>
        </div>
        <div class="form-group"><label>Headline</label><input data-f="headline" class="form-control" maxlength="120"></div>
        <div class="form-group"><label>Sub-headline</label><input data-f="subheadline" class="form-control" maxlength="200"></div>
        <div class="form-group"><label>Message <small class="text-muted">(blank line = new paragraph · **bold**)</small></label><textarea data-f="paragraphs" class="form-control" rows="7"></textarea></div>
        <div class="form-group"><label>Highlight cards <small class="text-muted">(one per line: emoji | title | text)</small></label><textarea data-f="highlights" class="form-control vxa-code" rows="4"></textarea></div>
        <div class="row">
          <div class="form-group col-sm-5"><label>Info box title</label><input data-f="info_title" class="form-control" maxlength="60"></div>
          <div class="form-group col-sm-7"><label>Info box text</label><input data-f="info_text" class="form-control" maxlength="500"></div>
        </div>
        <div class="row">
          <div class="form-group col-sm-5"><label>Button text</label><input data-f="cta_text" class="form-control" maxlength="40"></div>
          <div class="form-group col-sm-7"><label>Button link</label><input data-f="cta_url" type="url" class="form-control"></div>
        </div>
        <div class="form-group"><label>Closing line</label><input data-f="closing" class="form-control" maxlength="400"></div>
      </div>
    </div>

    <div class="box box-default collapsed-box" id="vxa-ai-box">
      <div class="box-header with-border">
        <h3 class="box-title"><i class="fa fa-cog"></i> AI settings &nbsp;
          @if ($keyHint)
            <small class="vxa-key-ok" id="vxa-key-status"><i class="fa fa-check-circle"></i> AI key saved ({{ $keyHint }})</small>
          @else
            <small class="vxa-key-missing" id="vxa-key-status"><i class="fa fa-exclamation-triangle"></i> add your AI API key (Groq or Gemini)</small>
          @endif
        </h3>
        <div class="box-tools pull-right"><button type="button" class="btn btn-box-tool" data-widget="collapse"><i class="fa fa-plus"></i></button></div>
      </div>
      <div class="box-body">
        <div class="form-group">
          <label for="vxa-key">AI API key (Groq or Gemini)</label>
          <input id="vxa-key" type="password" class="form-control" autocomplete="off" placeholder="{{ $keyHint ? 'Saved - paste a new key to replace it' : 'Paste your key from Groq Console or Google AI Studio' }}">
          <p class="vxa-help">Stored encrypted on the panel server. It is never shown again or sent to the browser.</p>
        </div>
        <div class="form-group">
          <label for="vxa-model">Model</label>
          <div class="input-group">
            <select id="vxa-model" class="form-control"><option value="{{ $model }}">{{ $model }}</option></select>
            <span class="input-group-btn"><button id="vxa-load-models" class="btn btn-default" type="button">Load list</button></span>
          </div>
        </div>
        <button id="vxa-save-settings" type="button" class="btn btn-success btn-sm"><i class="fa fa-save"></i> Save</button>
        @if ($keyHint)
          <button id="vxa-remove-key" type="button" class="btn btn-default btn-sm"><i class="fa fa-trash"></i> Remove key</button>
        @endif
        <div id="vxa-settings-msg" class="vxa-msg"></div>
      </div>
    </div>
  </div>

  {{-- right: preview + send --}}
  <div class="col-md-7">
    <div class="box box-primary">
      <div class="box-header with-border">
        <h3 class="box-title"><i class="fa fa-eye"></i> Preview</h3>
        <div class="box-tools pull-right">
          <div class="btn-group">
            <button type="button" class="btn btn-default btn-sm active" data-vxa-view="desktop"><i class="fa fa-desktop"></i> Desktop</button>
            <button type="button" class="btn btn-default btn-sm" data-vxa-view="mobile"><i class="fa fa-mobile"></i> Phone</button>
          </div>
        </div>
      </div>
      <div class="box-body">
        <div class="vxa-frame-wrap">
          <div id="vxa-empty" class="vxa-empty"><i class="fa fa-envelope-open-o"></i>Describe your announcement and press <strong>Write it with AI</strong>.<br>The finished email shows up here.</div>
          <iframe id="vxa-frame" class="vxa-frame" sandbox="allow-popups allow-popups-to-escape-sandbox" title="Email preview" style="display:none;"></iframe>
        </div>
      </div>
    </div>

    <div class="box box-success" id="vxa-send-box" style="display:none;">
      <div class="box-header with-border"><h3 class="box-title"><span class="vxa-step" style="background:#22C55E;">3</span> Send it</h3></div>
      <div class="box-body">
        <div class="vxa-aud">
          @foreach ($audiences as $key => $label)
            <label><input type="radio" name="vxa-audience" value="{{ $key }}" data-count="{{ $counts[$key] }}" {{ $key === 'all' ? 'checked' : '' }}>
              {{ $label }} <span class="label label-primary">{{ $counts[$key] }} {{ $counts[$key] === 1 ? 'person' : 'people' }}</span></label>
          @endforeach
          @if ($counts['optedOut'] > 0)
            <p class="vxa-help">{{ $counts['optedOut'] }} unsubscribed {{ $counts['optedOut'] === 1 ? 'user is' : 'users are' }} left out automatically.</p>
          @endif
        </div>
        <p class="vxa-help">Sent from <strong>{{ $mailFrom }}</strong> using the panel's mail settings. Each email says "Hi &lt;name&gt;" and has an unsubscribe link.</p>
        <div class="row" style="margin-top:12px;">
          <div class="col-sm-5"><button id="vxa-test" type="button" class="btn btn-default btn-block"><i class="fa fa-paper-plane-o"></i> Send a test to me</button>
            <p class="vxa-help text-center">{{ $adminEmail }}</p></div>
          <div class="col-sm-7"><button id="vxa-send" type="button" class="btn btn-success btn-block"><i class="fa fa-rocket"></i> <span id="vxa-send-label">Send to everyone</span></button></div>
        </div>
        <div id="vxa-send-msg" class="vxa-msg"></div>
        <div class="vxa-progress" id="vxa-progress">
          <div class="progress progress-sm active" style="margin-bottom:6px;"><div id="vxa-bar" class="progress-bar progress-bar-success progress-bar-striped" style="width:0%"></div></div>
          <span id="vxa-progress-text" class="vxa-help"></span>
        </div>
      </div>
    </div>
  </div>
</div>

<div class="row">
  <div class="col-xs-12">
    <div class="box box-default">
      <div class="box-header with-border"><h3 class="box-title"><i class="fa fa-history"></i> Sent announcements</h3></div>
      <div class="box-body table-responsive no-padding">
        <table class="table table-hover">
          <tr><th>Subject</th><th>To</th><th>Sent</th><th>Failed</th><th>Status</th><th>When</th></tr>
          @forelse ($history as $row)
            <tr>
              <td>{{ $row->subject }}</td>
              <td>{{ $audiences[$row->audience] ?? $row->audience }} ({{ $row->recipients }})</td>
              <td>{{ $row->sent }}</td>
              <td>{{ $row->failed }}{{ $row->skipped ? ' (+' . $row->skipped . ' skipped)' : '' }}</td>
              <td>@if ($row->status === 'done')<span class="label label-success">Done</span>@else<span class="label label-warning">Sending…</span>@endif</td>
              <td>{{ \Illuminate\Support\Carbon::parse($row->created_at)->diffForHumans() }}</td>
            </tr>
          @empty
            <tr><td colspan="6" class="text-center text-muted">Nothing sent yet.</td></tr>
          @endforelse
        </table>
      </div>
    </div>
  </div>
</div>
@endsection

@section('footer-scripts')
  @parent
  <script>
  (function () {
    var BASE = '/extensions/volyxannounce/admin';
    var content = null;
    var previewTimer = null;
    var $ = function (sel) { return document.querySelector(sel); };
    var token = (document.querySelector('meta[name="_token"]') || {}).content || '';

    function say(el, text, kind) {
      el.className = 'vxa-msg text-' + (kind || 'muted');
      el.textContent = text;
    }

    function api(method, path, body) {
      return fetch(BASE + path, {
        method: method,
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': token },
        body: body ? JSON.stringify(body) : undefined
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw new Error(data.error || data.message || ('Request failed (HTTP ' + res.status + ')'));
          return data;
        });
      });
    }

    function busy(button, on, label) {
      if (on) { button.dataset.label = button.innerHTML; button.innerHTML = '<i class="fa fa-spinner fa-spin"></i> ' + label; }
      else if (button.dataset.label) { button.innerHTML = button.dataset.label; }
      button.disabled = on;
    }

    // ---- content <-> form
    function field(name) { return document.querySelector('[data-f="' + name + '"]'); }

    function fillForm(c) {
      ['subject', 'preheader', 'badge', 'emoji', 'headline', 'subheadline', 'cta_text', 'cta_url', 'closing'].forEach(function (k) { field(k).value = c[k] || ''; });
      field('accent').value = c.accent || '#7C5CFF';
      field('paragraphs').value = (c.paragraphs || []).join('\n\n');
      field('highlights').value = (c.highlights || []).map(function (h) { return [h.icon, h.title, h.text].join(' | '); }).join('\n');
      field('info_title').value = (c.info_box || {}).title || '';
      field('info_text').value = (c.info_box || {}).text || '';
    }

    function readForm() {
      var c = {};
      ['subject', 'preheader', 'badge', 'emoji', 'accent', 'headline', 'subheadline', 'cta_text', 'cta_url', 'closing'].forEach(function (k) { c[k] = field(k).value; });
      c.paragraphs = field('paragraphs').value.split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean);
      c.highlights = field('highlights').value.split('\n').map(function (line) {
        var parts = line.split('|').map(function (p) { return p.trim(); });
        return parts[1] ? { icon: parts[0], title: parts[1], text: parts.slice(2).join(' | ') } : null;
      }).filter(Boolean);
      c.info_box = { title: field('info_title').value, text: field('info_text').value };
      return c;
    }

    function show(html, c) {
      content = c;
      $('#vxa-empty').style.display = 'none';
      $('#vxa-frame').style.display = '';
      $('#vxa-frame').srcdoc = html;
      $('#vxa-edit-box').style.display = '';
      $('#vxa-send-box').style.display = '';
      updateSendLabel();
    }

    function refreshPreview() {
      clearTimeout(previewTimer);
      previewTimer = setTimeout(function () {
        api('POST', '/preview', { content: readForm() }).then(function (data) { show(data.html, data.content); }).catch(function () {});
      }, 500);
    }
    document.querySelectorAll('[data-f]').forEach(function (el) { el.addEventListener('input', refreshPreview); });

    // ---- generate / rewrite
    function generate(button, tweak) {
      var brief = $('#vxa-brief').value.trim();
      var msg = $('#vxa-generate-msg');
      if (brief.length < 5) { say(msg, 'Write a few words about the announcement first.', 'warning'); $('#vxa-brief').focus(); return; }
      busy(button, true, tweak ? 'Rewriting…' : 'Writing your email…');
      say(msg, 'The AI is writing — this takes 5–20 seconds.', 'muted');
      api('POST', '/generate', {
        brief: brief, type: $('#vxa-type').value, tone: $('#vxa-tone').value, language: $('#vxa-language').value,
        link: $('#vxa-link').value.trim(), previous: tweak ? readForm() : null, tweak: tweak || ''
      }).then(function (data) {
        fillForm(data.content);
        show(data.html, data.content);
        say(msg, '✓ Done! Check the preview, fine-tune it, then send a test.', 'success');
        if (tweak) $('#vxa-tweak').value = '';
      }).catch(function (e) {
        say(msg, e.message, 'danger');
        if (/API key/i.test(e.message)) $('#vxa-ai-box').classList.remove('collapsed-box');
      }).then(function () { busy(button, false); });
    }
    $('#vxa-generate').addEventListener('click', function () { generate(this, ''); });
    $('#vxa-rewrite').addEventListener('click', function () {
      var tweak = $('#vxa-tweak').value.trim();
      if (!tweak) { $('#vxa-tweak').focus(); return; }
      generate(this, tweak);
    });
    $('#vxa-tweak').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('#vxa-rewrite').click(); } });

    // ---- preview size
    document.querySelectorAll('[data-vxa-view]').forEach(function (b) {
      b.addEventListener('click', function () {
        document.querySelectorAll('[data-vxa-view]').forEach(function (x) { x.classList.toggle('active', x === b); });
        $('#vxa-frame').classList.toggle('vxa-mobile', b.getAttribute('data-vxa-view') === 'mobile');
      });
    });

    // ---- AI settings
    $('#vxa-load-models').addEventListener('click', function () {
      var btn = this, msg = $('#vxa-settings-msg');
      busy(btn, true, 'Loading…');
      api('GET', '/models').then(function (data) {
        var select = $('#vxa-model');
        select.innerHTML = '';
        data.models.forEach(function (m) {
          var o = document.createElement('option');
          o.value = m.id; o.textContent = m.name + ' (' + m.id + ')';
          if (m.id === data.current) o.selected = true;
          select.appendChild(o);
        });
        say(msg, data.models.length + ' models found. Pick one and press Save.', 'success');
      }).catch(function (e) { say(msg, e.message, 'danger'); }).then(function () { busy(btn, false); });
    });
    function saveSettings(body) {
      var msg = $('#vxa-settings-msg');
      return api('POST', '/settings', body).then(function (data) {
        $('#vxa-key').value = '';
        var status = $('#vxa-key-status');
        status.className = data.keyHint ? 'vxa-key-ok' : 'vxa-key-missing';
        status.textContent = data.keyHint ? '✓ AI key saved (' + data.keyHint + ')' : '⚠ add your AI API key (Groq or Gemini)';
        say(msg, 'Saved. Model: ' + data.model, 'success');
      }).catch(function (e) { say(msg, e.message, 'danger'); });
    }
    $('#vxa-save-settings').addEventListener('click', function () { saveSettings({ key: $('#vxa-key').value.trim(), model: $('#vxa-model').value }); });
    if ($('#vxa-remove-key')) {
      $('#vxa-remove-key').addEventListener('click', function () { if (confirm('Remove the saved AI key?')) saveSettings({ remove_key: true }); });
    }

    // ---- sending
    function audience() { return document.querySelector('input[name="vxa-audience"]:checked'); }
    function updateSendLabel() {
      var a = audience(), n = a ? parseInt(a.getAttribute('data-count'), 10) : 0;
      $('#vxa-send-label').textContent = 'Send to ' + n + ' ' + (n === 1 ? 'person' : 'people');
    }
    document.querySelectorAll('input[name="vxa-audience"]').forEach(function (r) { r.addEventListener('change', updateSendLabel); });

    $('#vxa-test').addEventListener('click', function () {
      var btn = this, msg = $('#vxa-send-msg');
      busy(btn, true, 'Sending test…');
      api('POST', '/test', { content: readForm() }).then(function (data) {
        say(msg, '✓ Test sent to ' + data.to + ' — check your inbox (and spam folder).', 'success');
      }).catch(function (e) { say(msg, e.message, 'danger'); }).then(function () { busy(btn, false); });
    });

    $('#vxa-send').addEventListener('click', function () {
      var btn = this, msg = $('#vxa-send-msg'), a = audience();
      var n = parseInt(a.getAttribute('data-count'), 10), c = readForm();
      if (!c.subject.trim()) { say(msg, 'Add an email subject first.', 'warning'); return; }
      if (!confirm('Send "' + c.subject + '" to ' + n + ' ' + (n === 1 ? 'person' : 'people') + ' now?\n\nThis cannot be undone.')) return;
      busy(btn, true, 'Queuing…');
      api('POST', '/send', { content: c, audience: a.value, expected: n, brief: $('#vxa-brief').value }).then(function (data) {
        say(msg, '🚀 On its way to ' + data.recipients + ' ' + (data.recipients === 1 ? 'person' : 'people') + '. You can leave this page — it keeps sending.', 'success');
        track(data.id);
      }).catch(function (e) { say(msg, e.message, 'danger'); busy(btn, false); });
    });

    function track(id) {
      $('#vxa-progress').style.display = 'block';
      var tick = function () {
        api('GET', '/status/' + id).then(function (s) {
          var done = s.sent + s.failed + s.skipped;
          $('#vxa-bar').style.width = (s.recipients ? Math.round(done / s.recipients * 100) : 100) + '%';
          $('#vxa-progress-text').textContent = '✅ ' + s.sent + ' sent · ❌ ' + s.failed + ' failed' + (s.skipped ? ' · ⏭ ' + s.skipped + ' skipped' : '') + ' · ' + s.recipients + ' total';
          if (s.status === 'done') {
            $('#vxa-bar').classList.remove('progress-bar-striped');
            say($('#vxa-send-msg'), s.failed ? '⚠ Finished with ' + s.failed + ' failed (check the panel log).' : '🎉 All done — everyone got it!', s.failed ? 'warning' : 'success');
            busy($('#vxa-send'), false);
          } else {
            setTimeout(tick, 2000);
          }
        }).catch(function () { setTimeout(tick, 4000); });
      };
      tick();
    }
  })();
  </script>
@endsection
