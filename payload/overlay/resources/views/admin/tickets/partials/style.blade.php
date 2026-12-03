<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap">
<style>
    .bxt {
        --bxt-bg: #010726;
        --bxt-panel: #040c2c;
        --bxt-card: #0b1438;
        --bxt-card-2: #121d41;
        --bxt-card-3: #192552;
        --bxt-line: #16214a;
        --bxt-line-2: #1f2b5c;
        --bxt-text: #ffffff;
        --bxt-text-2: #d4dae7;
        --bxt-muted: #8f98b8;
        --bxt-accent: #5868b7;
        --bxt-accent-2: #6676c8;
        --bxt-green: #3ecf8e;
        --bxt-amber: #f5c55a;
        --bxt-red: #ef4b5f;
        --bxt-blue: #6c9cf5;
        font-family: Poppins, Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
        color: var(--bxt-text-2);
        font-size: 13px;
    }
    .bxt *, .bxt *::before, .bxt *::after { box-sizing: border-box; }
    .bxt a { text-decoration: none; }
    .bxt svg { flex: none; }
    .bxt-card {
        background: var(--bxt-panel);
        border: 1px solid var(--bxt-line);
        border-radius: 12px;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.22);
    }
    .bxt-card + .bxt-card { margin-top: 16px; }
    .bxt-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 14px 18px;
        border-bottom: 1px solid var(--bxt-line);
    }
    .bxt-card-head h3 {
        margin: 0;
        color: #fff;
        font-size: 13px;
        font-weight: 600;
        letter-spacing: 0.02em;
        text-transform: uppercase;
    }
    .bxt-card-body { padding: 16px 18px; }

    /* Pills */
    .bxt-status, .bxt-pri, .bxt-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 22px;
        padding: 0 10px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 600;
        white-space: nowrap;
        line-height: 1;
    }
    .bxt-status::before, .bxt-pri::before {
        content: "";
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
    }
    .bxt-status.st-open { background: rgba(245, 197, 90, 0.13); color: var(--bxt-amber); }
    .bxt-status.st-answered { background: rgba(62, 207, 142, 0.13); color: var(--bxt-green); }
    .bxt-status.st-closed { background: rgba(143, 152, 184, 0.14); color: var(--bxt-muted); }
    .bxt-pri.pri-low { background: rgba(143, 152, 184, 0.12); color: #aab2cc; }
    .bxt-pri.pri-normal { background: rgba(108, 156, 245, 0.13); color: var(--bxt-blue); }
    .bxt-pri.pri-high { background: rgba(245, 160, 90, 0.14); color: #f5a05a; }
    .bxt-pri.pri-urgent { background: rgba(239, 75, 95, 0.15); color: #ff7a8a; }
    .bxt-chip { background: var(--bxt-card-3); color: #c3cbe8; }

    /* Buttons & inputs */
    .bxt-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        height: 36px;
        padding: 0 16px;
        border: 1px solid transparent;
        border-radius: 9px;
        background: var(--bxt-card-3);
        color: #fff !important;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color .15s ease, border-color .15s ease, transform .1s ease;
    }
    .bxt-btn:hover { background: #22306a; }
    .bxt-btn:active { transform: translateY(1px); }
    .bxt-btn svg { width: 16px; height: 16px; }
    .bxt-btn-primary { background: var(--bxt-accent); }
    .bxt-btn-primary:hover { background: var(--bxt-accent-2); }
    .bxt-btn-ghost { background: transparent; border-color: var(--bxt-line-2); }
    .bxt-btn-ghost:hover { background: var(--bxt-card-2); }
    .bxt-btn-danger { background: rgba(239, 75, 95, 0.12); color: #ff8a98 !important; border-color: rgba(239, 75, 95, 0.25); }
    .bxt-btn-danger:hover { background: rgba(239, 75, 95, 0.22); }
    .bxt-btn:disabled { opacity: .55; cursor: not-allowed; }
    .bxt-input, .bxt-select, .bxt-textarea {
        width: 100%;
        border: 1px solid var(--bxt-line-2);
        border-radius: 9px;
        background: var(--bxt-card);
        color: #fff;
        font: inherit;
        font-size: 13px;
        outline: none;
        transition: border-color .15s ease, box-shadow .15s ease;
    }
    .bxt-input, .bxt-select { height: 38px; padding: 0 12px; }
    .bxt-select { appearance: none; -webkit-appearance: none; padding-right: 34px; cursor: pointer;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23c3cadc' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
        background-repeat: no-repeat; background-position: right 12px center; background-size: 14px; }
    .bxt-select option { background: #0b1438; }
    .bxt-textarea { min-height: 130px; padding: 12px 14px; line-height: 1.6; resize: vertical; }
    .bxt-input:focus, .bxt-select:focus, .bxt-textarea:focus { border-color: var(--bxt-accent); box-shadow: 0 0 0 3px rgba(88, 104, 183, 0.25); }
    .bxt-input::placeholder, .bxt-textarea::placeholder { color: #6b7699; }
    .bxt-label { display: block; margin: 0 0 6px; color: var(--bxt-muted); font-size: 12px; font-weight: 500; }

    /* Avatars */
    .bxt-avatar {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: none;
        width: 34px;
        height: 34px;
        border-radius: 50%;
        background: linear-gradient(135deg, #5868b7, #8a6cf6);
        color: #fff;
        font-size: 13px;
        font-weight: 700;
        text-transform: uppercase;
    }
    .bxt-avatar.is-staff { background: linear-gradient(135deg, #1fae7a, #3ecf8e); }
    .bxt-avatar.sm { width: 28px; height: 28px; font-size: 11px; }

    /* ---------- List page ---------- */
    .bxt-stats {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 16px;
        margin-bottom: 16px;
    }
    .bxt-stat {
        position: relative;
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 16px 18px;
        overflow: hidden;
        color: inherit !important;
        transition: border-color .15s ease, transform .15s ease;
    }
    .bxt-stat:hover { border-color: var(--bxt-line-2); transform: translateY(-1px); }
    .bxt-stat.is-active { border-color: var(--bxt-accent); box-shadow: 0 0 0 1px var(--bxt-accent) inset, 0 10px 30px rgba(0, 0, 0, .22); }
    .bxt-stat-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 42px;
        height: 42px;
        border-radius: 11px;
        background: var(--bxt-card-3);
        color: #fff;
    }
    .bxt-stat-icon svg { width: 20px; height: 20px; }
    .bxt-stat.is-open .bxt-stat-icon { background: rgba(245, 197, 90, .14); color: var(--bxt-amber); }
    .bxt-stat.is-answered .bxt-stat-icon { background: rgba(62, 207, 142, .14); color: var(--bxt-green); }
    .bxt-stat.is-closed .bxt-stat-icon { background: rgba(143, 152, 184, .14); color: #aab2cc; }
    .bxt-stat.is-all .bxt-stat-icon { background: rgba(88, 104, 183, .22); color: #aab6ff; }
    .bxt-stat strong { display: block; color: #fff; font-size: 22px; font-weight: 600; line-height: 1.1; }
    .bxt-stat span { color: var(--bxt-muted); font-size: 12px; font-weight: 500; }
    .bxt-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 12px 14px;
        border-bottom: 1px solid var(--bxt-line);
        flex-wrap: wrap;
    }
    .bxt-tabs { display: flex; gap: 4px; flex-wrap: wrap; }
    .bxt-tab {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        height: 34px;
        padding: 0 14px;
        border-radius: 8px;
        color: var(--bxt-muted) !important;
        font-weight: 600;
        transition: background-color .15s ease, color .15s ease;
    }
    .bxt-tab:hover { background: var(--bxt-card-2); color: #fff !important; }
    .bxt-tab.is-active { background: var(--bxt-card-2); color: #fff !important; box-shadow: inset 0 0 0 1px var(--bxt-line-2); }
    .bxt-tab em {
        font-style: normal;
        min-width: 20px;
        height: 20px;
        padding: 0 6px;
        border-radius: 999px;
        background: var(--bxt-card-3);
        color: #c3cbe8;
        font-size: 11px;
        line-height: 20px;
        text-align: center;
    }
    .bxt-tab.is-open em { background: rgba(245, 197, 90, .16); color: var(--bxt-amber); }
    .bxt-search { position: relative; width: 300px; max-width: 100%; }
    .bxt-search svg { position: absolute; left: 12px; top: 50%; width: 15px; height: 15px; transform: translateY(-50%); color: #6b7699; }
    .bxt-search .bxt-input { padding-left: 36px; height: 36px; }
    .bxt-table-head, .bxt-row {
        display: grid;
        grid-template-columns: minmax(0, 2.6fr) minmax(0, 1.4fr) minmax(0, 1.1fr) 110px 96px 120px 110px;
        align-items: center;
        gap: 14px;
        padding: 0 18px;
    }
    .bxt-table-head {
        height: 40px;
        color: #6b7699;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: .06em;
        text-transform: uppercase;
        border-bottom: 1px solid var(--bxt-line);
    }
    .bxt-row {
        min-height: 72px;
        color: inherit !important;
        border-bottom: 1px solid var(--bxt-line);
        transition: background-color .12s ease;
    }
    .bxt-row:last-child { border-bottom: 0; }
    .bxt-row:hover { background: rgba(18, 29, 65, .55); }
    .bxt-row-title { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .bxt-row-title strong { color: #fff; font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bxt-id { color: #6b7699; font-weight: 600; font-size: 12px; }
    .bxt-row-preview { margin-top: 3px; color: var(--bxt-muted); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bxt-row-preview b { color: var(--bxt-green); font-weight: 600; }
    .bxt-person { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .bxt-person div { min-width: 0; }
    .bxt-person strong { display: block; color: #fff; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bxt-person span { display: block; color: var(--bxt-muted); font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bxt-row-server { color: var(--bxt-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bxt-row-server.none { color: #56607f; }
    .bxt-row-time { color: var(--bxt-muted); font-size: 12px; text-align: right; }
    .bxt-waiting { color: var(--bxt-amber) !important; }
    .bxt-empty { padding: 60px 20px; text-align: center; }
    .bxt-empty-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 64px;
        height: 64px;
        margin-bottom: 14px;
        border-radius: 18px;
        background: var(--bxt-card-2);
        color: #aab6ff;
    }
    .bxt-empty-icon svg { width: 30px; height: 30px; }
    .bxt-empty h4 { margin: 0 0 6px; color: #fff; font-size: 16px; font-weight: 600; }
    .bxt-empty p { margin: 0; color: var(--bxt-muted); }
    .bxt-pages { padding: 10px 18px; border-top: 1px solid var(--bxt-line); }
    .bxt-pages .pagination { margin: 0; }
    .bxt-pages .pagination > li > a, .bxt-pages .pagination > li > span {
        background: var(--bxt-card); border-color: var(--bxt-line-2); color: var(--bxt-text-2);
    }
    .bxt-pages .pagination > .active > span { background: var(--bxt-accent); border-color: var(--bxt-accent); color: #fff; }

    /* ---------- Conversation page ---------- */
    .bxt-back {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 14px;
        color: var(--bxt-muted) !important;
        font-weight: 600;
    }
    .bxt-back:hover { color: #fff !important; }
    .bxt-back svg { width: 16px; height: 16px; }
    .bxt-view { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 16px; align-items: start; }
    .bxt-head { padding: 20px 22px; }
    .bxt-head-pills { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
    .bxt-head h2 { margin: 0; color: #fff; font-size: 20px; font-weight: 600; line-height: 1.4; overflow-wrap: anywhere; }
    .bxt-head-meta { display: flex; gap: 18px; flex-wrap: wrap; margin-top: 10px; color: var(--bxt-muted); font-size: 12.5px; }
    .bxt-head-meta span { display: inline-flex; align-items: center; gap: 6px; }
    .bxt-head-meta svg { width: 14px; height: 14px; }
    .bxt-thread { padding: 22px; display: flex; flex-direction: column; gap: 18px; }
    .bxt-msg { display: flex; gap: 12px; max-width: 86%; }
    .bxt-msg.is-staff { align-self: flex-end; flex-direction: row-reverse; }
    .bxt-msg-body { min-width: 0; }
    .bxt-msg-meta { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; font-size: 12px; }
    .bxt-msg.is-staff .bxt-msg-meta { justify-content: flex-end; }
    .bxt-msg-meta strong { color: #fff; font-weight: 600; }
    .bxt-msg-meta time { color: #6b7699; }
    .bxt-role {
        height: 18px;
        padding: 0 7px;
        border-radius: 5px;
        background: rgba(62, 207, 142, .14);
        color: var(--bxt-green);
        font-size: 10px;
        font-weight: 700;
        letter-spacing: .05em;
        line-height: 18px;
        text-transform: uppercase;
    }
    .bxt-bubble {
        padding: 12px 15px;
        border-radius: 4px 14px 14px 14px;
        background: var(--bxt-card-2);
        border: 1px solid var(--bxt-line-2);
        color: var(--bxt-text-2);
        font-size: 13.5px;
        line-height: 1.65;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }
    .bxt-msg.is-staff .bxt-bubble {
        border-radius: 14px 4px 14px 14px;
        background: linear-gradient(135deg, #4c5cb0, #5868b7);
        border-color: transparent;
        color: #fff;
    }
    .bxt-divider { display: flex; align-items: center; gap: 12px; color: #56607f; font-size: 11px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; }
    .bxt-divider::before, .bxt-divider::after { content: ""; flex: 1; height: 1px; background: var(--bxt-line); }
    .bxt-reply { padding: 16px 18px; }
    .bxt-reply-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; flex-wrap: wrap; }
    .bxt-reply-foot small { color: #6b7699; font-size: 11.5px; }
    .bxt-reply-actions { display: flex; gap: 10px; }
    .bxt-closed-note {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 12px;
        padding: 10px 12px;
        border-radius: 9px;
        background: rgba(143, 152, 184, .1);
        color: #aab2cc;
        font-size: 12.5px;
    }
    .bxt-closed-note svg { width: 16px; height: 16px; }
    .bxt-kv { display: grid; gap: 12px; }
    .bxt-kv div { display: flex; justify-content: space-between; gap: 12px; }
    .bxt-kv dt { color: var(--bxt-muted); font-weight: 500; }
    .bxt-kv dd { margin: 0; color: #fff; font-weight: 500; text-align: right; overflow-wrap: anywhere; }
    .bxt-side-person { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
    .bxt-side-person .bxt-avatar { width: 44px; height: 44px; font-size: 16px; }
    .bxt-side-person strong { display: block; color: #fff; font-size: 14px; font-weight: 600; }
    .bxt-side-person span { color: var(--bxt-muted); font-size: 12px; overflow-wrap: anywhere; }
    .bxt-links { display: grid; gap: 8px; margin-top: 14px; }
    .bxt-links .bxt-btn { width: 100%; }
    .bxt-form-row { display: grid; gap: 12px; }
    .bxt-history a {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 9px 0;
        border-bottom: 1px solid var(--bxt-line);
        color: var(--bxt-text-2) !important;
    }
    .bxt-history a:last-child { border-bottom: 0; }
    .bxt-history a:hover strong { color: #fff; }
    .bxt-history strong { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bxt-muted { color: var(--bxt-muted); }

    @media (max-width: 1200px) {
        .bxt-table-head { display: none; }
        .bxt-row { grid-template-columns: minmax(0, 1fr) auto; padding: 14px 18px; row-gap: 8px; }
        .bxt-row > :nth-child(3), .bxt-row > :nth-child(4) { display: none; }
        .bxt-view { grid-template-columns: minmax(0, 1fr); }
    }
    @media (max-width: 900px) { .bxt-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
