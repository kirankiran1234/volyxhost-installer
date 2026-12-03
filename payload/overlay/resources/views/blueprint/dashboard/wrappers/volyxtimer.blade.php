{{-- Volyx Server Timer: countdown to the WHMCS renew date on each server page.
     With the VolyxHost (Bisect) skin on, it shows as a pill in the top bar instead of a floating box. --}}
@php
  $vxtMap = [];
  $vxtUser = \Illuminate\Support\Facades\Auth::user();
  if ($vxtUser) {
    try {
      $vxtTimers = \Pterodactyl\BlueprintFramework\Extensions\volyxtimer\VolyxTimerStore::all();
      if (count($vxtTimers) > 0) {
        $vxtQuery = \Pterodactyl\Models\Server::query()->whereIn('id', array_keys($vxtTimers));
        if (!$vxtUser->root_admin) {
          $vxtSubIds = \Pterodactyl\Models\Subuser::query()->where('user_id', $vxtUser->id)->pluck('server_id')->all();
          $vxtQuery->where(function ($q) use ($vxtUser, $vxtSubIds) {
            $q->where('owner_id', $vxtUser->id)->orWhereIn('id', $vxtSubIds);
          });
        }
        foreach ($vxtQuery->get(['id', 'uuidShort', 'status']) as $vxtServer) {
          $vxtData = $vxtTimers[$vxtServer->id];
          if (empty($vxtData['expires_at'])) {
            continue;
          }
          $vxtStatus = ($vxtData['source'] ?? '') === 'manual'
            ? ($vxtServer->isSuspended() ? 'Suspended' : 'Active')
            : (string) ($vxtData['status'] ?? '');
          $vxtMap[$vxtServer->uuidShort] = [
            'expires' => (string) $vxtData['expires_at'],
            'starts' => (string) ($vxtData['starts_at'] ?? ''),
            'status' => $vxtStatus,
            'renew' => (string) ($vxtData['renew_url'] ?? ''),
          ];
        }
      }
    } catch (\Throwable $e) {
      $vxtMap = [];
    }
  }
@endphp
@if (count($vxtMap) > 0)
<script>
(function () {
  var timers = {!! json_encode($vxtMap, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) !!};
  var css = ''
    + '#vxt-timer{position:fixed;right:16px;bottom:16px;z-index:9999;width:280px;max-width:calc(100vw - 32px);box-sizing:border-box;padding:14px 16px;border-radius:12px;background:rgba(17,24,39,.96);color:#f3f4f6;border:1px solid rgba(255,255,255,.08);box-shadow:0 10px 30px rgba(0,0,0,.45);font-size:13px;line-height:1.4}'
    + '#vxt-timer .vxt-head{display:flex;align-items:center;justify-content:space-between;gap:8px}'
    + '#vxt-timer .vxt-label{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#9ca3af}'
    + '#vxt-timer .vxt-toggle{background:none;border:0;color:#9ca3af;cursor:pointer;font-size:18px;line-height:1;padding:0 4px}'
    + '#vxt-timer .vxt-toggle:hover{color:#fff}'
    + '#vxt-timer .vxt-count{margin-top:6px;font-size:22px;font-weight:700;color:#fff;font-variant-numeric:tabular-nums}'
    + '#vxt-timer .vxt-date{margin-top:2px;font-size:12px;color:#9ca3af}'
    + '#vxt-timer .vxt-bar{height:4px;margin:10px 0;border-radius:4px;background:rgba(255,255,255,.1);overflow:hidden}'
    + '#vxt-timer .vxt-bar span{display:block;height:100%;background:#22c55e;transition:width .5s}'
    + '#vxt-timer .vxt-renew{display:block;padding:8px 10px;border-radius:8px;background:#2563eb;color:#fff;font-weight:600;text-align:center;text-decoration:none}'
    + '#vxt-timer .vxt-renew:hover{background:#1d4ed8}'
    + '#vxt-timer.vxt-warn .vxt-count{color:#fbbf24}#vxt-timer.vxt-warn .vxt-bar span{background:#f59e0b}'
    + '#vxt-timer.vxt-expired{border-color:rgba(239,68,68,.55)}#vxt-timer.vxt-expired .vxt-count{color:#f87171;font-size:17px}#vxt-timer.vxt-expired .vxt-bar span{background:#ef4444}'
    + '#vxt-timer.vxt-min{width:auto;padding:8px 12px}#vxt-timer.vxt-min .vxt-body{display:none}'
    + '@media (max-width:640px){#vxt-timer{left:16px;right:16px;bottom:12px;width:auto}#vxt-timer.vxt-min{left:auto}}';

  var box = null, label, count, date, bar, renew, note, toggle, current = null;

  function storageGet(key) { try { return window.localStorage.getItem(key); } catch (e) { return null; } }
  function storageSet(key, value) { try { window.localStorage.setItem(key, value); } catch (e) {} }
  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function el(tag, cls, parent) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (parent) parent.appendChild(node);
    return node;
  }

  function build() {
    var style = el('style');
    style.textContent = css;
    document.head.appendChild(style);

    box = el('div');
    box.id = 'vxt-timer';
    box.setAttribute('role', 'status');
    var head = el('div', 'vxt-head', box);
    label = el('span', 'vxt-label', head);
    toggle = el('button', 'vxt-toggle', head);
    toggle.type = 'button';
    toggle.addEventListener('click', function () {
      var min = !box.classList.contains('vxt-min');
      storageSet('vxt-min', min ? '1' : '0');
      tick();
    });
    var body = el('div', 'vxt-body', box);
    count = el('div', 'vxt-count', body);
    date = el('div', 'vxt-date', body);
    bar = el('span', '', el('div', 'vxt-bar', body));
    renew = el('a', 'vxt-renew', body);
    renew.target = '_blank';
    renew.rel = 'noopener';
    note = el('div', 'vxt-date', body);
    note.textContent = 'Contact support to renew.';
    box.style.display = 'none';
    document.body.appendChild(box);
  }

  function format(ms) {
    var s = Math.floor(ms / 1000);
    var d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    return (d > 0 ? d + 'd ' : '') + pad(h) + 'h ' + pad(m) + 'm ' + pad(s % 60) + 's';
  }

  // VolyxHost skin: a countdown pill in the top bar (next to "VolyxHost AI") with a details
  // dropdown, instead of the floating box. Styles live in the skin's bisect.css. When the skin is
  // off, or the top bar isn't shown (phones), the floating box below is used as before.
  var chip = null, chipBtn, chipText, chipStatus, chipCount, chipDate, chipBar, chipStarted, chipPct, chipRenew, chipSupport, chipCurrent = null;
  var ICON_CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5"/><path d="M9 2h6"/></svg>';
  var ICON_CHEVRON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

  function bxSkin() { return document.documentElement.classList.contains('bx-skin'); }

  function shortLeft(ms) {
    var s = Math.floor(ms / 1000);
    var d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    if (d > 0) return d + 'd ' + pad(h) + 'h left';
    if (h > 0) return h + 'h ' + pad(m) + 'm left';
    return m + 'm ' + pad(s % 60) + 's left';
  }

  function closeChip() {
    if (!chip) return;
    chip.classList.remove('is-open');
    chipBtn.setAttribute('aria-expanded', 'false');
  }

  function buildChip() {
    chip = el('div', 'vxt-chip');
    chip.id = 'vxt-chip';
    chipBtn = el('button', 'vxt-chip-btn', chip);
    chipBtn.type = 'button';
    chipBtn.setAttribute('aria-haspopup', 'dialog');
    chipBtn.setAttribute('aria-expanded', 'false');
    chipBtn.innerHTML = ICON_CLOCK + '<span class="vxt-chip-text"></span>' + ICON_CHEVRON;
    chipText = chipBtn.querySelector('.vxt-chip-text');

    var pop = el('div', 'vxt-pop', chip);
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Server time left');
    var head = el('div', 'vxt-pop-head', pop);
    el('span', 'vxt-pop-label', head).textContent = 'Server time left';
    chipStatus = el('span', 'vxt-pop-status', head);
    chipCount = el('div', 'vxt-pop-count', pop);
    chipDate = el('div', 'vxt-pop-date', pop);
    chipBar = el('span', '', el('div', 'vxt-pop-bar', pop));
    var meta = el('div', 'vxt-pop-meta', pop);
    chipStarted = el('span', '', meta);
    chipPct = el('span', '', meta);
    chipRenew = el('a', 'vxt-pop-btn is-primary', pop);
    chipRenew.target = '_blank';
    chipRenew.rel = 'noopener';
    chipSupport = el('button', 'vxt-pop-btn', pop);
    chipSupport.type = 'button';
    chipSupport.textContent = 'Contact support to renew';

    chipBtn.addEventListener('click', function () {
      var open = !chip.classList.contains('is-open');
      chip.classList.toggle('is-open', open);
      chipBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    chipSupport.addEventListener('click', function () {
      closeChip();
      window.dispatchEvent(new CustomEvent('bx:support'));
    });
    document.addEventListener('click', function (event) {
      if (chip && event.target instanceof Node && !chip.contains(event.target)) closeChip();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closeChip();
    });
  }

  // Keeps the pill just before the "VolyxHost AI" button (or the bell group). The top bar is
  // redrawn on some page changes, so this runs on every tick.
  function placeChip() {
    var host = document.querySelector('.nebula-weblinks .weblink-container');
    if (!host || host.getClientRects().length === 0) return false;
    var anchor = host.querySelector('#vh-ai-launch') || host.querySelector('.bx-topright');
    if (!anchor) return false;
    if (chip.parentNode !== host || chip.nextSibling !== anchor) host.insertBefore(chip, anchor);
    return true;
  }

  function tickChip(id, timer, expires) {
    if (!chip) buildChip();
    if (!placeChip()) {
      chip.style.display = 'none';
      return false;
    }

    var starts = Date.parse(timer.starts);
    if (chipCurrent !== id) {
      chipCurrent = id;
      closeChip();
      chipDate.textContent = 'Expires ' + new Date(expires).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      chipStarted.textContent = isNaN(starts) ? '' : 'Started ' + new Date(starts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
      var hasLink = timer.renew.indexOf('https://') === 0;
      if (hasLink) chipRenew.href = timer.renew;
      chipRenew.style.display = hasLink ? '' : 'none';
      chipSupport.style.display = hasLink ? 'none' : '';
    }

    var left = expires - Date.now();
    var suspended = timer.status === 'Suspended';
    var expired = left <= 0 || suspended;
    var warn = !expired && left < 3 * 86400000;
    var total = isNaN(starts) ? 0 : expires - starts;
    var percent = expired ? 0 : (total > 0 ? Math.max(0, Math.min(100, (left / total) * 100)) : 100);

    chip.classList.toggle('is-expired', expired);
    chip.classList.toggle('is-warn', warn);
    chipText.textContent = expired ? (suspended ? 'Suspended' : 'Expired') : shortLeft(left);
    chipBtn.setAttribute('aria-label', 'Server time left: ' + (expired ? (suspended ? 'suspended' : 'expired') : format(left)));
    chipStatus.textContent = expired ? (suspended ? 'Suspended' : 'Expired') : (warn ? 'Expiring soon' : 'Active');
    chipCount.textContent = expired ? (suspended ? 'Suspended. Renew to restore it.' : 'Time is up. Renew now.') : format(left);
    chipBar.style.width = percent + '%';
    chipPct.textContent = total > 0 ? Math.round(percent) + '% of the period left' : '';
    chipRenew.textContent = expired ? 'Renew now' : 'Renew server';
    chip.style.display = '';

    return true;
  }

  function tick() {
    var match = window.location.pathname.match(/^\/server\/([0-9a-f]{8})(\/|$)/);
    var timer = match ? timers[match[1]] : null;
    var expires = timer ? Date.parse(timer.expires) : NaN;
    if (!timer || isNaN(expires)) {
      if (box) box.style.display = 'none';
      if (chip) chip.style.display = 'none';
      return;
    }
    if (bxSkin() && tickChip(match[1], timer, expires)) {
      if (box) box.style.display = 'none';
      return;
    }
    if (chip) chip.style.display = 'none';
    if (!box) build();

    if (current !== match[1]) {
      current = match[1];
      date.textContent = 'Expires ' + new Date(expires).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      var hasLink = timer.renew.indexOf('https://') === 0;
      if (hasLink) renew.href = timer.renew;
      renew.style.display = hasLink ? '' : 'none';
      note.style.display = hasLink ? 'none' : '';
    }

    var left = expires - Date.now();
    var expired = left <= 0 || timer.status === 'Suspended';
    var starts = Date.parse(timer.starts);
    var total = isNaN(starts) ? 0 : expires - starts;
    var minimized = storageGet('vxt-min') === '1';

    box.classList.toggle('vxt-expired', expired);
    box.classList.toggle('vxt-warn', !expired && left < 3 * 86400000);
    box.classList.toggle('vxt-min', minimized);

    if (expired) {
      count.textContent = timer.status === 'Suspended' ? 'Suspended - renew to restore' : 'Time is up - renew now';
    } else {
      count.textContent = format(left);
    }
    label.textContent = minimized ? (expired ? 'Expired' : format(left)) : 'Server time left';
    toggle.textContent = minimized ? '+' : '–';
    toggle.setAttribute('aria-label', minimized ? 'Show timer' : 'Hide timer');
    bar.style.width = (expired ? 0 : (total > 0 ? Math.max(0, Math.min(100, (left / total) * 100)) : 100)) + '%';
    renew.textContent = expired ? 'Renew now' : 'Renew server';
    box.style.display = '';
  }

  function start() {
    tick();
    setInterval(tick, 1000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
</script>
@endif
