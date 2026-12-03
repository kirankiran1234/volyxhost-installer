{{--
    VolyxHost Bisect-style skin loader.
    Loaded before every other dashboard wrapper (file name starts with "aa") so Nebula's
    sidebar script can see window.BxSkinOn.

    On for everyone  : storage/app/bisect-theme.enabled exists
    Preview only     : open any panel page with ?bxpreview=1 (and ?bxpreview=0 to leave)
--}}
@if(Auth::check())
@php
    $bxEnabled = file_exists(storage_path('app/bisect-theme.enabled'));
    $bxSetting = function ($key) use ($blueprint) {
        $value = $blueprint->dbGet('nebula', $key);

        return is_string($value) && trim($value) !== '' ? trim($value) : null;
    };
    $bxUser = Auth::user();
    $bxAlertOn = $blueprint->dbGet('nebula', 'alert') == '1';
    $bxAlertText = $bxAlertOn ? trim((string) $blueprint->dbGet('nebula', 'alert_text')) : '';
    $bxCssVersion = @filemtime(public_path('themes/bisect/bisect.css')) ?: 1;
@endphp
<script>
    window.BxConfig = {!! json_encode([
        'enabled' => $bxEnabled,
        'links' => [
            'billing' => $bxSetting('weblink_billing'),
            'support' => $bxSetting('weblink_support'),
            'discord' => $bxSetting('weblink_social_discord'),
        ],
    ], JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) !!};
    (function () {
        var on = !!window.BxConfig.enabled;
        try {
            var preview = new URLSearchParams(window.location.search).get('bxpreview');
            if (preview === '1') localStorage.setItem('bx-preview', '1');
            if (preview === '0') localStorage.removeItem('bx-preview');
            if (localStorage.getItem('bx-preview') === '1') on = true;
        } catch (e) {}
        window.BxSkinOn = on;
        if (on) document.documentElement.classList.add('bx-skin');
    })();
</script>
<link rel="stylesheet" href="/themes/bisect/bisect.css?v={{ $bxCssVersion }}">
<template id="bx-topright-tpl">
    <div class="bx-topright">
        <span class="bx-tr-sep"></span>
        <div class="bx-tr-group{{ $bxAlertOn && $bxAlertText !== '' ? ' has-alerts' : '' }}" data-bx-base-count="{{ $bxAlertOn && $bxAlertText !== '' ? 1 : 0 }}">
            <span class="bx-tr-count">{{ $bxAlertOn && $bxAlertText !== '' ? 1 : 0 }}</span>
            <button type="button" class="bx-tr-bell" data-bx-toggle aria-label="Notifications" aria-haspopup="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
                <svg class="bx-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <div class="bx-menu" data-bx-panel role="menu">
                <div data-bx-ticket-list></div>
                @if($bxAlertOn && $bxAlertText !== '')
                    <div class="bx-menu-alert">{{ $bxAlertText }}</div>
                @endif
                <div class="bx-menu-empty" data-bx-empty @if($bxAlertOn && $bxAlertText !== '') style="display: none" @endif>You're all caught up.</div>
                <button type="button" class="bx-menu-item bx-menu-all" data-bx-open-support role="menuitem">Open Support Center</button>
            </div>
        </div>
        <span class="bx-tr-sep"></span>
        <div class="bx-tr-account" style="position: relative">
            <button type="button" class="bx-tr-user" data-bx-toggle aria-label="Account menu" aria-haspopup="true">
                <span class="bx-tr-avatar">
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8" r="5"/><path d="M2 24c0-5.52 4.48-9 10-9s10 3.48 10 9"/></svg>
                </span>
                <svg class="bx-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <div class="bx-menu" data-bx-panel role="menu">
                <div class="bx-menu-head">
                    <strong>{{ $bxUser->username }}</strong>
                    <span>{{ $bxUser->email }}</span>
                </div>
                <a href="/account" role="menuitem">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>
                    Account Settings
                </a>
                <a href="/account/api" role="menuitem">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                    API Credentials
                </a>
                <a href="/account/activity" role="menuitem">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
                    Account Activity
                </a>
                @if($bxUser->root_admin)
                    <a href="/admin" role="menuitem">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg>
                        Admin Panel
                    </a>
                @endif
                <button type="button" class="bx-menu-item bx-menu-danger" data-bx-logout role="menuitem">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>
                    Sign Out
                </button>
            </div>
        </div>
    </div>
</template>
<script>
    (function () {
        if (!window.BxSkinOn) return;

        function closeMenus(except) {
            document.querySelectorAll('.bx-topright [data-bx-panel].is-open').forEach(function (panel) {
                if (panel !== except) panel.classList.remove('is-open');
            });
        }

        function signOut() {
            var reactButton = document.getElementById('NavigationLogout');
            if (reactButton) {
                reactButton.click();
                return;
            }
            var token = document.querySelector('meta[name="csrf-token"]');
            fetch('/auth/logout', {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    'X-CSRF-TOKEN': token ? token.getAttribute('content') : '',
                    'X-Requested-With': 'XMLHttpRequest',
                    Accept: 'application/json',
                },
            }).finally(function () {
                window.location.href = '/';
            });
        }

        // Staff replies to the user's support tickets, announced by the React support drawer.
        function renderTickets(detail) {
            if (!detail) return;
            document.querySelectorAll('.bx-topright .bx-tr-group').forEach(function (group) {
                var count = parseInt(group.getAttribute('data-bx-base-count') || '0', 10) + (detail.count || 0);
                var badge = group.querySelector('.bx-tr-count');
                if (badge) badge.textContent = String(count);
                group.classList.toggle('has-alerts', count > 0);

                var list = group.querySelector('[data-bx-ticket-list]');
                if (list) {
                    list.textContent = '';
                    if (detail.items && detail.items.length) {
                        var title = document.createElement('div');
                        title.className = 'bx-menu-title';
                        title.textContent = 'Support replies';
                        list.appendChild(title);
                        detail.items.forEach(function (item) {
                            var button = document.createElement('button');
                            button.type = 'button';
                            button.className = 'bx-menu-item bx-menu-ticket';
                            button.setAttribute('data-bx-ticket', String(item.id));
                            button.setAttribute('role', 'menuitem');
                            button.innerHTML = '<span class="bx-menu-ticket-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span><span class="bx-menu-ticket-copy"><strong></strong><span></span></span>';
                            button.querySelector('strong').textContent = 'Staff replied · #' + item.id;
                            button.querySelector('.bx-menu-ticket-copy span').textContent = item.subject;
                            list.appendChild(button);
                        });
                    }
                }
                var empty = group.querySelector('[data-bx-empty]');
                if (empty) empty.style.display = count > 0 ? 'none' : '';
            });
        }

        function mountTopRight() {
            var host = document.querySelector('.nebula-weblinks .weblink-container');
            var template = document.getElementById('bx-topright-tpl');
            if (!host || !template || host.querySelector('.bx-topright')) return;
            host.appendChild(template.content.cloneNode(true));
            renderTickets(window.BxSupportUnread);
        }

        window.addEventListener('bx:support-unread', function (event) {
            renderTickets(event.detail);
        });

        function syncLogo() {
            var logo = document.querySelector('img.customlogo');
            if (!logo || logo.getAttribute('data-bx-logo') === '1') return;
            logo.setAttribute('data-bx-logo', '1');
            logo.src = '/themes/bisect/volyxhost-logo.svg';
            logo.alt = 'VolyxHost';
        }

        function syncPage() {
            syncLogo();
            document.documentElement.classList.toggle('bx-server-page', window.location.pathname.indexOf('/server/') === 0);
            var activity = document.querySelector('#sidebarServerActivity .wideSidebarSpan');
            if (activity && activity.textContent.trim() === 'Activity') activity.textContent = 'Activity Log';
        }

        function tick() {
            mountTopRight();
            syncPage();
        }

        document.addEventListener('click', function (event) {
            var target = event.target;
            if (!(target instanceof Element)) return;

            var toggle = target.closest('.bx-topright [data-bx-toggle]');
            if (toggle) {
                var panel = toggle.parentNode.querySelector('[data-bx-panel]');
                var willOpen = !!panel && !panel.classList.contains('is-open');
                closeMenus(null);
                if (willOpen) panel.classList.add('is-open');
                return;
            }
            if (target.closest('.bx-topright [data-bx-logout]')) {
                closeMenus(null);
                signOut();
                return;
            }
            var ticket = target.closest('.bx-topright [data-bx-ticket]');
            if (ticket || target.closest('.bx-topright [data-bx-open-support]')) {
                closeMenus(null);
                window.dispatchEvent(new CustomEvent('bx:support', {
                    detail: ticket ? { ticket: parseInt(ticket.getAttribute('data-bx-ticket'), 10) } : {},
                }));
                return;
            }
            if (!target.closest('.bx-topright [data-bx-panel]') || target.closest('.bx-topright [data-bx-panel] a')) {
                closeMenus(null);
            }
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') closeMenus(null);
        });

        // Blurred addresses rendered as plain markup (extensions): click or Enter copies them.
        function copyText(text) {
            var fallback = function () {
                var area = document.createElement('textarea');
                area.value = text;
                area.setAttribute('readonly', '');
                area.style.position = 'fixed';
                area.style.opacity = '0';
                document.body.appendChild(area);
                area.select();
                try { document.execCommand('copy'); } catch (e) {}
                area.remove();
            };
            if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).catch(fallback);
            else fallback();
        }
        function copyBlurred(event) {
            var target = event.target instanceof Element ? event.target.closest('.bx-ip[data-bx-copy]') : null;
            if (!target) return;
            if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            event.stopPropagation();
            copyText(target.getAttribute('data-bx-copy') || '');
            target.classList.add('is-copied');
            setTimeout(function () { target.classList.remove('is-copied'); }, 1400);
        }
        document.addEventListener('click', copyBlurred, true);
        document.addEventListener('keydown', copyBlurred, true);

        syncPage();
        document.addEventListener('DOMContentLoaded', function () {
            tick();
            setInterval(tick, 1000);
            window.addEventListener('popstate', tick);
        });
    })();
</script>
@endif
