import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ITerminalOptions, Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import { SearchAddon } from 'xterm-addon-search';
import { SearchBarAddon } from 'xterm-addon-search-bar';
import { WebLinksAddon } from 'xterm-addon-web-links';
import { ScrollDownHelperAddon } from '@/plugins/XtermScrollDownHelperAddon';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import { ServerContext } from '@/state/server';
import { usePermissions } from '@/plugins/usePermissions';
import { theme as th } from 'twin.macro';
import useEventListener from '@/plugins/useEventListener';
import { debounce } from 'debounce';
import { usePersistedState } from '@/plugins/usePersistedState';
import { SocketEvent, SocketRequest } from '@/components/server/events';
import classNames from 'classnames';
import {
    ArrowsExpandIcon,
    ChevronDoubleRightIcon,
    ClipboardCopyIcon,
    MinusIcon,
    PlusIcon,
} from '@heroicons/react/solid';
import Can from '@/components/elements/Can';
import { Dialog } from '@/components/elements/dialog';

import CommandRow from '@blueprint/components/Server/Terminal/CommandRow';

import 'xterm/css/xterm.css';
import styles from './style.module.css';

const theme = {
    background: '#070b14',
    cursor: 'transparent',
    black: th`colors.black`.toString(),
    red: '#E54B4B',
    green: '#9ECE58',
    yellow: '#FAED70',
    blue: '#396FE2',
    magenta: '#BB80B3',
    cyan: '#2DDAFD',
    white: '#d0d0d0',
    brightBlack: 'rgba(255, 255, 255, 0.2)',
    brightRed: '#FF5370',
    brightGreen: '#C3E88D',
    brightYellow: '#FFCB6B',
    brightBlue: '#82AAFF',
    brightMagenta: '#C792EA',
    brightCyan: '#89DDFF',
    brightWhite: '#ffffff',
    selection: '#FAF089',
};

const terminalProps: ITerminalOptions = {
    disableStdin: true,
    cursorStyle: 'underline',
    allowTransparency: true,
    fontSize: 13,
    fontFamily: th('fontFamily.mono'),
    rows: 30,
    theme: theme,
};

const statusLabel = (status: string | null) => {
    if (status === 'running') return 'Online';
    if (status === 'starting') return 'Starting';
    if (status === 'stopping') return 'Stopping';
    return 'Offline';
};

type PowerAction = 'start' | 'stop' | 'restart' | 'kill';

export default ({ variant = 'default' }: { variant?: 'default' | 'compact' | 'studio' }) => {
    const TERMINAL_PRELUDE = '\u001b[1m\u001b[33mcontainer@pterodactyl~ \u001b[0m';
    const ref = useRef<HTMLDivElement>(null);
    const cardRef = useRef<HTMLDivElement>(null);
    const terminal = useMemo(() => new Terminal({ ...terminalProps, rows: variant === 'compact' ? 16 : 32 }), []);
    const fitAddon = useRef(new FitAddon()).current;
    const searchAddon = useRef(new SearchAddon()).current;
    const searchBar = useRef(new SearchBarAddon({ searchAddon })).current;
    const webLinksAddon = useRef(new WebLinksAddon()).current;
    const scrollDownHelperAddon = useRef(new ScrollDownHelperAddon()).current;
    const { connected, instance } = ServerContext.useStoreState((state) => state.socket);
    const status = ServerContext.useStoreState((state) => state.status.value);
    const [canSendCommands] = usePermissions(['control.console']);
    const serverId = ServerContext.useStoreState((state) => state.server.data!.id);
    const isTransferring = ServerContext.useStoreState((state) => state.server.data!.isTransferring);
    const [history, setHistory] = usePersistedState<string[]>(`${serverId}:command_history`, []);
    const [historyIndex, setHistoryIndex] = useState(-1);
    const [fontSize, setFontSize] = useState(variant === 'compact' ? 12 : 13);
    const [fullscreen, setFullscreen] = useState(false);
    const [killOpen, setKillOpen] = useState(false);
    const zIndex = `
    .xterm-search-bar__addon {
        z-index: 10;
    }`;

    const handleConsoleOutput = (line: string, prelude = false) =>
        terminal.writeln((prelude ? TERMINAL_PRELUDE : '') + line.replace(/(?:\r\n|\r|\n)$/im, '') + '\u001b[0m');

    const handleTransferStatus = (status: string) => {
        switch (status) {
            case 'failure':
                terminal.writeln(TERMINAL_PRELUDE + 'Transfer has failed.\u001b[0m');
                return;
        }
    };

    const handleDaemonErrorOutput = (line: string) =>
        terminal.writeln(
            TERMINAL_PRELUDE + '\u001b[1m\u001b[41m' + line.replace(/(?:\r\n|\r|\n)$/im, '') + '\u001b[0m'
        );

    const handlePowerChangeEvent = (state: string) =>
        terminal.writeln(TERMINAL_PRELUDE + 'Server marked as ' + state + '...\u001b[0m');

    const handleCommandKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowUp') {
            const newIndex = Math.min(historyIndex + 1, history!.length - 1);

            setHistoryIndex(newIndex);
            e.currentTarget.value = history![newIndex] || '';
            e.preventDefault();
        }

        if (e.key === 'ArrowDown') {
            const newIndex = Math.max(historyIndex - 1, -1);

            setHistoryIndex(newIndex);
            e.currentTarget.value = history![newIndex] || '';
        }

        const command = e.currentTarget.value;
        if (e.key === 'Enter' && command.length > 0) {
            setHistory((prevHistory) => [command, ...prevHistory!].slice(0, 32));
            setHistoryIndex(-1);

            instance && instance.send('send command', command);
            e.currentTarget.value = '';
        }
    };

    const copyBuffer = () => {
        const selected = terminal.getSelection();
        if (selected) {
            void navigator.clipboard.writeText(selected);
            return;
        }

        const lines: string[] = [];
        const buffer = terminal.buffer.active;
        for (let i = 0; i < buffer.length; i++) {
            const line = buffer.getLine(i);
            if (line) {
                lines.push(line.translateToString(true));
            }
        }
        void navigator.clipboard.writeText(lines.join('\n').trimEnd());
    };

    const changeFont = (next: number) => {
        const size = Math.min(20, Math.max(10, next));
        setFontSize(size);
        terminal.setOption('fontSize', size);
        if (terminal.element) {
            fitAddon.fit();
        }
    };

    const toggleFullscreen = () => {
        const node = cardRef.current;
        if (!node) return;
        if (document.fullscreenElement) {
            void document.exitFullscreen();
            return;
        }
        void node.requestFullscreen();
    };

    const sendPower = (action: PowerAction | 'kill-confirmed') => {
        if (action === 'kill') {
            setKillOpen(true);
            return;
        }
        if (instance) {
            setKillOpen(false);
            instance.send('set state', action === 'kill-confirmed' ? 'kill' : action);
        }
    };

    useEffect(() => {
        const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
        document.addEventListener('fullscreenchange', onFs);
        return () => document.removeEventListener('fullscreenchange', onFs);
    }, []);

    useEffect(() => {
        if (connected && ref.current && !terminal.element) {
            terminal.loadAddon(fitAddon);
            terminal.loadAddon(searchAddon);
            terminal.loadAddon(searchBar);
            terminal.loadAddon(webLinksAddon);
            terminal.loadAddon(scrollDownHelperAddon);

            terminal.open(ref.current);
            fitAddon.fit();
            searchBar.addNewStyle(zIndex);

            terminal.attachCustomKeyEventHandler((e: KeyboardEvent) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
                    document.execCommand('copy');
                    return false;
                } else if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
                    e.preventDefault();
                    searchBar.show();
                    return false;
                } else if (e.key === 'Escape') {
                    searchBar.hidden();
                }
                return true;
            });
        }
    }, [terminal, connected]);

    useEventListener(
        'resize',
        debounce(() => {
            if (terminal.element) {
                fitAddon.fit();
            }
        }, 100)
    );

    useEffect(() => {
        const listeners: Record<string, (s: string) => void> = {
            [SocketEvent.STATUS]: handlePowerChangeEvent,
            [SocketEvent.CONSOLE_OUTPUT]: handleConsoleOutput,
            [SocketEvent.INSTALL_OUTPUT]: handleConsoleOutput,
            [SocketEvent.TRANSFER_LOGS]: handleConsoleOutput,
            [SocketEvent.TRANSFER_STATUS]: handleTransferStatus,
            [SocketEvent.DAEMON_MESSAGE]: (line) => handleConsoleOutput(line, true),
            [SocketEvent.DAEMON_ERROR]: handleDaemonErrorOutput,
        };

        if (connected && instance) {
            if (!isTransferring) {
                terminal.clear();
            }

            Object.keys(listeners).forEach((key: string) => {
                instance.addListener(key, listeners[key]);
            });
            instance.send(SocketRequest.SEND_LOGS);
        }

        return () => {
            if (instance) {
                Object.keys(listeners).forEach((key: string) => {
                    instance.removeListener(key, listeners[key]);
                });
            }
        };
    }, [connected, instance]);

    const killable = status === 'stopping';
    const studio = variant === 'studio';

    return (
        <div
            ref={cardRef}
            className={classNames(styles.terminal, 'relative', {
                'vh-console-studio': studio,
                'vh-console-compact': variant === 'compact',
            })}
        >
            <SpinnerOverlay visible={!connected} size={'large'} />
            {studio && (
                <div className={'vh-console-toolbar'}>
                    <div className={`vh-console-pill vh-console-pill-${status || 'offline'}`}>
                        <span />
                        {statusLabel(status)}
                    </div>
                    <div className={'vh-console-tools'}>
                        <button type={'button'} title={'Zoom out'} onClick={() => changeFont(fontSize - 1)}>
                            <MinusIcon />
                        </button>
                        <button type={'button'} title={'Zoom in'} onClick={() => changeFont(fontSize + 1)}>
                            <PlusIcon />
                        </button>
                        <button type={'button'} title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'} onClick={toggleFullscreen}>
                            <ArrowsExpandIcon />
                        </button>
                    </div>
                </div>
            )}
            <div
                className={classNames(styles.container, styles.overflows_container, {
                    'rounded-b': !canSendCommands && !studio,
                })}
            >
                <div className={'h-full'}>
                    <div id={styles.terminal} ref={ref} />
                </div>
            </div>
            {canSendCommands && studio && (
                <div className={'vh-console-bar'}>
                    <div className={'vh-console-input-wrap'}>
                        <input
                            className={classNames('peer', styles.command_input)}
                            type={'text'}
                            placeholder={'Type a command...'}
                            aria-label={'Console command input.'}
                            disabled={!instance || !connected}
                            onKeyDown={handleCommandKeyDown}
                            autoCorrect={'off'}
                            autoCapitalize={'none'}
                        />
                        <div
                            className={classNames(
                                'text-gray-100 peer-focus:text-gray-50 peer-focus:animate-pulse',
                                styles.command_icon
                            )}
                        >
                            <ChevronDoubleRightIcon className={'w-4 h-4'} />
                        </div>
                        <button type={'button'} className={'vh-console-copy'} title={'Copy console log'} onClick={copyBuffer}>
                            <ClipboardCopyIcon />
                        </button>
                    </div>
                    <Dialog.Confirm
                        open={killOpen}
                        hideCloseIcon
                        onClose={() => setKillOpen(false)}
                        title={'Forcibly Stop Process'}
                        confirm={'Continue'}
                        onConfirmed={() => sendPower('kill-confirmed')}
                    >
                        Forcibly stopping a server can lead to data corruption.
                    </Dialog.Confirm>
                    <div className={'vh-console-power'}>
                        <Can action={'control.start'}>
                            <button
                                type={'button'}
                                className={'vh-pwr-btn vh-pwr-start'}
                                disabled={status !== 'offline'}
                                onClick={() => sendPower('start')}
                            >
                                START
                            </button>
                        </Can>
                        <Can action={'control.stop'}>
                            <button
                                type={'button'}
                                className={'vh-pwr-btn vh-pwr-ghost'}
                                disabled={status === 'offline'}
                                onClick={() => sendPower(killable ? 'kill' : 'stop')}
                            >
                                {killable ? 'KILL' : 'STOP'}
                            </button>
                        </Can>
                        <Can action={'control.restart'}>
                            <button
                                type={'button'}
                                className={'vh-pwr-btn vh-pwr-ghost'}
                                disabled={!status}
                                onClick={() => sendPower('restart')}
                            >
                                RESTART
                            </button>
                        </Can>
                    </div>
                </div>
            )}
            {canSendCommands && !studio && (
                <div className={classNames('relative', styles.overflows_container)}>
                    <input
                        className={classNames('peer', styles.command_input)}
                        type={'text'}
                        placeholder={'Type a command...'}
                        aria-label={'Console command input.'}
                        disabled={!instance || !connected}
                        onKeyDown={handleCommandKeyDown}
                        autoCorrect={'off'}
                        autoCapitalize={'none'}
                    />
                    <div
                        className={classNames(
                            'text-gray-100 peer-focus:text-gray-50 peer-focus:animate-pulse',
                            styles.command_icon
                        )}
                    >
                        <ChevronDoubleRightIcon className={'w-4 h-4'} />
                    </div>
                    <CommandRow />
                </div>
            )}
        </div>
    );
};
