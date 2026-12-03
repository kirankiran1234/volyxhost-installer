import copy from 'copy-to-clipboard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ITerminalOptions, Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import { SearchAddon } from 'xterm-addon-search';
import { WebLinksAddon } from 'xterm-addon-web-links';
import { debounce } from 'debounce';
import { format } from 'date-fns';
import { ServerContext } from '@/state/server';
import { usePermissions } from '@/plugins/usePermissions';
import { usePersistedState } from '@/plugins/usePersistedState';
import useEventListener from '@/plugins/useEventListener';
import { SocketEvent, SocketRequest } from '@/components/server/events';
import { ConsoleLogBuffer, LogFilter, LogLevel, LogEntry } from './consoleLog';

import 'xterm/css/xterm.css';

const FONT = '"JetBrains Mono", "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

// A navy palette tuned to the panel: soft foreground, vivid but not neon ANSI colours.
const THEME = {
    background: '#080b29',
    foreground: '#d7ddec',
    cursor: 'transparent',
    cursorAccent: 'transparent',
    selection: 'rgba(104, 122, 214, 0.45)',
    black: '#1b2347',
    red: '#ff6b81',
    green: '#4ade9b',
    yellow: '#fcd36b',
    blue: '#6f9bff',
    magenta: '#c49bff',
    cyan: '#5fd4f4',
    white: '#d7ddec',
    brightBlack: '#5c6790',
    brightRed: '#ff8c9d',
    brightGreen: '#7af0b8',
    brightYellow: '#ffe08f',
    brightBlue: '#9bbaff',
    brightMagenta: '#dcbcff',
    brightCyan: '#8de6ff',
    brightWhite: '#ffffff',
};

const OPTIONS: ITerminalOptions = {
    disableStdin: true,
    cursorStyle: 'underline',
    allowTransparency: true,
    fontFamily: FONT,
    fontSize: 13,
    lineHeight: 1.35,
    letterSpacing: 0,
    scrollback: 5000,
    rows: 30,
    theme: THEME,
};

const PRELUDE = '\u001b[1m\u001b[38;2;155;123;255mvolyxhost\u001b[38;2;92;103;144m@\u001b[38;2;111;155;255mpanel\u001b[38;2;92;103;144m ~ \u001b[0m';

const Icon = ({ d, children }: { d?: string; children?: React.ReactNode }) => (
    <svg
        viewBox={'0 0 24 24'}
        fill={'none'}
        stroke={'currentColor'}
        strokeWidth={2}
        strokeLinecap={'round'}
        strokeLinejoin={'round'}
        aria-hidden={'true'}
    >
        {d ? <path d={d} /> : children}
    </svg>
);

const readNumber = (key: string, fallback: number) => {
    try {
        const value = Number(window.localStorage.getItem(key));

        return Number.isFinite(value) && value > 0 ? value : fallback;
    } catch {
        return fallback;
    }
};

export default () => {
    const holder = useRef<HTMLDivElement>(null);
    const card = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const search = useRef<HTMLInputElement>(null);

    const [fontSize, setFontSize] = useState(() => readNumber('bx-console-font', 12));
    const terminal = useMemo(() => new Terminal({ ...OPTIONS, fontSize }), []);
    const fit = useRef(new FitAddon()).current;
    const finder = useRef(new SearchAddon()).current;
    const links = useRef(new WebLinksAddon()).current;

    const { connected, instance } = ServerContext.useStoreState((state) => state.socket);
    const server = ServerContext.useStoreState((state) => state.server.data!);
    const status = ServerContext.useStoreState((state) => state.status.value);
    const [canSend] = usePermissions(['control.console']);
    const [history, setHistory] = usePersistedState<string[]>(`${server.id}:command_history`, []);
    const [historyIndex, setHistoryIndex] = useState(-1);
    const [atBottom, setAtBottom] = useState(true);
    const logs = useRef(new ConsoleLogBuffer()).current;
    const [counts, setCounts] = useState({ ...logs.counts });
    const [filter, setFilter] = useState<LogFilter>('all');
    const currentFilter = useRef<LogFilter>('all');
    const [toolsOpen, setToolsOpen] = useState(false);
    const [historyOpen, setHistoryOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [searchMiss, setSearchMiss] = useState(false);
    const [fullscreen, setFullscreen] = useState(false);
    const [copied, setCopied] = useState(false);
    const [fontReady, setFontReady] = useState(false);
    const formatEntry = (entry: LogEntry) => (entry.level === 'error' ? '\u001b[38;2;255;113;139m' : entry.level === 'warning' ? '\u001b[38;2;242;194;112m' : '') + entry.text + '\u001b[0m\r\n';
    const erase = '\u001b[0m\u001b[2J\u001b[3J\u001b[H';
    const write = (line: string, prelude = false, level?: LogLevel) => {
        const entries = logs.append((prelude ? PRELUDE : '') + line, level);
        const visible = entries.filter(entry => currentFilter.current === 'all' || entry.level === currentFilter.current);
        if (visible.length) terminal.write(visible.map(formatEntry).join(''));
        setCounts({ ...logs.counts });
    };
    const changeFilter = (next: LogFilter) => {
        currentFilter.current = next;
        setFilter(next);
        setSearchMiss(false);
        terminal.write(erase + logs.visible(next).map(formatEntry).join(''));
        setAtBottom(true);
    };

    // Wait for the console font so xterm measures the right character size.
    useEffect(() => {
        let done = false;
        const ready = () => !done && setFontReady(true);
        const fonts = (document as any).fonts;
        if (fonts && typeof fonts.load === 'function') {
            Promise.race([
                fonts.load(`${fontSize}px "JetBrains Mono"`),
                new Promise((resolve) => setTimeout(resolve, 1500)),
            ]).then(ready, ready);
        } else {
            ready();
        }

        return () => {
            done = true;
        };
    }, []);

    useEffect(() => {
        if (!fontReady || !connected || !holder.current || terminal.element) return;

        terminal.loadAddon(fit);
        terminal.loadAddon(finder);
        terminal.loadAddon(links);
        terminal.open(holder.current);
        fit.fit();

        terminal.onScroll(() => {
            const buffer = terminal.buffer.active;
            setAtBottom(buffer.viewportY >= buffer.baseY);
        });

        terminal.attachCustomKeyEventHandler((event: KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && event.key === 'c' && terminal.hasSelection()) {
                void navigator.clipboard?.writeText(terminal.getSelection());
                return false;
            }
            if ((event.ctrlKey || event.metaKey) && event.key === 'f') {
                event.preventDefault();
                setToolsOpen(true);
                setTimeout(() => search.current?.focus(), 0);
                return false;
            }

            return true;
        });
    }, [fontReady, connected]);

    useEffect(() => {
        const observer = new ResizeObserver(() => { if (terminal.element) fit.fit(); });
        if (holder.current) observer.observe(holder.current);
        return () => observer.disconnect();
    }, []);

    useEffect(() => () => terminal.dispose(), [terminal]);

    useEventListener(
        'resize',
        debounce(() => terminal.element && fit.fit(), 100)
    );

    useEffect(() => {
        const onFullscreen = () => {
            setFullscreen(document.fullscreenElement === card.current);
            setTimeout(() => terminal.element && fit.fit(), 60);
        };
        document.addEventListener('fullscreenchange', onFullscreen);

        return () => document.removeEventListener('fullscreenchange', onFullscreen);
    }, []);

    useEffect(() => {
        if (!copied) return;
        const timeout = setTimeout(() => setCopied(false), 1800);

        return () => clearTimeout(timeout);
    }, [copied]);

    useEffect(() => {
        const listeners: Record<string, (data: string) => void> = {
            [SocketEvent.STATUS]: (state) => write(`Server marked as ${state}...`, true),
            [SocketEvent.CONSOLE_OUTPUT]: (line) => write(line),
            [SocketEvent.INSTALL_OUTPUT]: (line) => write(line),
            [SocketEvent.TRANSFER_LOGS]: (line) => write(line),
            [SocketEvent.TRANSFER_STATUS]: (state) => state === 'failure' && write('Transfer has failed.', true, 'error'),
            [SocketEvent.DAEMON_MESSAGE]: (line) => write(line, true),
            [SocketEvent.DAEMON_ERROR]: (line) => write(line, true, 'error'),
        };

        if (connected && instance) {
            if (!server.isTransferring) {
                logs.clear();
                terminal.write(erase);
                setCounts({ ...logs.counts });
            }
            Object.keys(listeners).forEach((key) => instance.addListener(key, listeners[key]));
            instance.send(SocketRequest.SEND_LOGS);
        }

        return () => {
            if (instance) Object.keys(listeners).forEach((key) => instance.removeListener(key, listeners[key]));
        };
    }, [connected, instance]);

    const changeFont = (next: number) => {
        const size = Math.min(20, Math.max(10, next));
        setFontSize(size);
        terminal.setOption('fontSize', size);
        try {
            window.localStorage.setItem('bx-console-font', String(size));
        } catch {
            // Not saved; the size still applies for this visit.
        }
        if (terminal.element) fit.fit();
    };

    const bufferText = () => {
        const out: string[] = [];
        const buffer = terminal.buffer.active;
        for (let i = 0; i < buffer.length; i++) {
            const line = buffer.getLine(i);
            if (line) out.push(line.translateToString(true));
        }

        return out.join('\n').trimEnd();
    };

    const copyLog = () => {
        const text = terminal.hasSelection() ? terminal.getSelection() : bufferText();
        if (copy(text)) setCopied(true);
    };

    const downloadLog = () => {
        const blob = new Blob([bufferText() + '\n'], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const safeName = server.name.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '') || 'server';
        link.href = url;
        link.download = `${safeName}-console-${format(new Date(), 'yyyy-MM-dd-HHmm')}.log`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const clearView = () => {
        logs.clear();
        terminal.write(erase);
        setCounts({ ...logs.counts });
        setAtBottom(true);
        setSearchMiss(false);
    };

    const toggleFullscreen = () => {
        if (document.fullscreenElement) {
            void document.exitFullscreen();
            return;
        }
        void card.current?.requestFullscreen();
    };

    const runSearch = (backwards = false) => {
        if (!query) {
            setSearchMiss(false);
            terminal.clearSelection();
            return;
        }
        const found = backwards
            ? finder.findPrevious(query, { caseSensitive: false })
            : finder.findNext(query, { caseSensitive: false });
        setSearchMiss(!found);
    };

    const send = () => {
        const field = input.current;
        if (!canSend || !field || !instance || !connected) return;
        const command = field.value.trim();
        if (!command) return;
        setHistory((previous) => [command, ...(previous || []).filter((item) => item !== command)].slice(0, 50));
        setHistoryIndex(-1);
        setHistoryOpen(false);
        instance.send('send command', command);
        field.value = '';
        terminal.scrollToBottom();
    };

    const onCommandKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
        const list = history || [];
        if (event.key === 'ArrowUp') {
            event.preventDefault();
            const next = Math.min(historyIndex + 1, list.length - 1);
            setHistoryIndex(next);
            event.currentTarget.value = list[next] || '';
        } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            const next = Math.max(historyIndex - 1, -1);
            setHistoryIndex(next);
            event.currentTarget.value = list[next] || '';
        } else if (event.key === 'Enter') {
            event.preventDefault();
            send();
        } else if (event.key === 'Escape') {
            event.currentTarget.value = '';
            setHistoryIndex(-1);
        }
    };

    const applyChip = (command: string) => {
        const field = input.current;
        if (!field) return;
        field.value = command;
        field.focus();
        field.setSelectionRange(command.length, command.length);
    };

    const live = connected && status === 'running';

    return (
        <section ref={card} className={`bxc-term-card bxc-next-terminal ${fullscreen ? 'is-fullscreen' : ''}`} aria-label={'Server console'}>
            <header className={'bxc-toolbar'}>
                <div className={'bxc-log-filters'} aria-label={'Log level filter'}>
                    {([{ key: 'all', label: 'View all' }, { key: 'info', label: 'Info' }, { key: 'warning', label: 'Warning' }, { key: 'error', label: 'Error' }] as const).map(item => (
                        <button key={item.key} type={'button'} aria-pressed={filter === item.key} className={`level-${item.key} ${filter === item.key ? 'is-active' : ''}`} onClick={() => changeFilter(item.key)}>{item.label}<span>{counts[item.key].toLocaleString()}</span></button>
                    ))}
                </div>
                <div className={'bxc-tools'}>
                    <span className={`bxc-live ${live ? 'is-live' : ''}`}><i />{live ? 'Live' : connected ? 'Idle' : 'Connecting'}</span>
                    <button type={'button'} className={`bxc-tool ${toolsOpen ? 'is-active' : ''}`} onClick={() => setToolsOpen(value => !value)} aria-expanded={toolsOpen} aria-controls={'bxc-console-search-tools'} aria-label={'Search and text settings'} title={'Search and text settings'}><Icon><circle cx={'11'} cy={'11'} r={'7'} /><path d={'m20 20-3.5-3.5'} /></Icon></button>
                    <button type={'button'} className={'bxc-tool'} onClick={clearView} aria-label={'Clear console view'} title={'Clear view (saved server logs are kept)'}><Icon><path d={'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7'} /></Icon></button>
                    <button type={'button'} className={'bxc-tool'} onClick={copyLog} aria-label={copied ? 'Log copied' : 'Copy console log'} title={copied ? 'Copied' : 'Copy selection or visible log'}>{copied ? <Icon d={'M20 6 9 17l-5-5'} /> : <Icon><rect x={'8'} y={'8'} width={'12'} height={'13'} rx={'2'} /><path d={'M16 8V3H3v13h5'} /></Icon>}</button>
                    <button type={'button'} className={'bxc-tool'} onClick={downloadLog} aria-label={'Download visible console log'} title={'Download visible log'}><Icon d={'M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5'} /></button>
                    <button type={'button'} className={'bxc-tool'} onClick={toggleFullscreen} aria-label={fullscreen ? 'Exit console fullscreen' : 'Console fullscreen'} title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}><Icon d={fullscreen ? 'M8 3v5H3m13-5v5h5M3 16h5v5m8 0v-5h5' : 'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5'} /></button>
                </div>
            </header>
            {toolsOpen && <div className={'bxc-search-tools'} id={'bxc-console-search-tools'}>
                <div className={`bxc-search ${searchMiss ? 'is-miss' : ''}`}>
                    <Icon><circle cx={'11'} cy={'11'} r={'7'} /><path d={'m20 20-3.5-3.5'} /></Icon>
                    <input ref={search} value={query} placeholder={'Search visible logs…'} aria-label={'Search visible console logs'} onChange={event => { setQuery(event.target.value); setSearchMiss(false); }} onKeyDown={event => {
                        if (event.key === 'Enter') { event.preventDefault(); runSearch(event.shiftKey); }
                        else if (event.key === 'Escape') { setQuery(''); setSearchMiss(false); terminal.clearSelection(); }
                    }} />
                    <span className={'bxc-search-nav'}><button type={'button'} onClick={() => runSearch(true)} aria-label={'Previous search match'}><Icon d={'m18 15-6-6-6 6'} /></button><button type={'button'} onClick={() => runSearch()} aria-label={'Next search match'}><Icon d={'m6 9 6 6 6-6'} /></button></span>
                </div>
                <div className={'bxc-font'}><button type={'button'} onClick={() => changeFont(fontSize - 1)} aria-label={'Smaller console text'}><Icon d={'M5 12h14'} /></button><span>{fontSize}px</span><button type={'button'} onClick={() => changeFont(fontSize + 1)} aria-label={'Larger console text'}><Icon d={'M12 5v14M5 12h14'} /></button></div>
                {searchMiss && <span className={'bxc-search-feedback'} role={'status'}>No match in this view</span>}
            </div>}
            <div className={'bxc-term'}>
                {!connected && <div className={'bxc-connecting'}><span className={'bxc-spinner'} />Connecting to your server…</div>}
                <div className={'bxc-term-holder'} ref={holder} />
                {connected && counts[filter] === 0 && <div className={'bxc-log-empty'} role={'status'}><Icon d={'m8 8 4 4-4 4m7 0h3'} /><strong>{filter === 'all' ? 'Waiting for server output' : `No ${filter} entries in this view`}</strong><p>New matching entries will appear here automatically.</p></div>}
                {!atBottom && <button type={'button'} className={'bxc-jump'} onClick={() => terminal.scrollToBottom()}><Icon d={'m6 9 6 6 6-6'} />Jump to latest</button>}
            </div>
            <footer className={'bxc-command'}>
                {canSend ? <div className={'bxc-command-wrap'}>
                    {historyOpen && <div className={'bxc-history-menu'} aria-label={'Recent console commands'}><header><strong>Command history</strong><button type={'button'} onClick={() => setHistoryOpen(false)} aria-label={'Close command history'}>×</button></header>{(history || []).length ? (history || []).slice(0,10).map((command,index) => <button type={'button'} key={`${index}-${command}`} onClick={() => { applyChip(command); setHistoryOpen(false); }}><code>{command}</code><span>Use ↵</span></button>) : <p>No commands sent from this browser yet.</p>}</div>}
                    <div className={'bxc-input'}><span className={'bxc-prompt'}><Icon d={'m5 7 5 5-5 5m7-10 5 5-5 5'} /></span><input ref={input} type={'text'} placeholder={connected ? 'Type a command…' : 'Waiting for server connection…'} aria-label={'Console command'} disabled={!instance || !connected} onKeyDown={onCommandKey} autoCorrect={'off'} autoCapitalize={'none'} spellCheck={false} /><button className={'bxc-history-toggle'} type={'button'} onClick={() => setHistoryOpen(value => !value)} aria-label={'Command history'} aria-expanded={historyOpen} title={'Command history (↑ / ↓)'}><Icon><circle cx={'12'} cy={'12'} r={'9'} /><path d={'M12 7v5l3 2'} /></Icon></button><button type={'button'} className={'bxc-send'} onClick={send} disabled={!instance || !connected} aria-label={'Send console command'}><Icon d={'M4 12h16m-6-6 6 6-6 6'} /><span>Send</span></button></div>
                </div> : <div className={'bxc-readonly'}>Console access is read-only. Sending commands requires console permission.</div>}
            </footer>
        </section>
    );
};
