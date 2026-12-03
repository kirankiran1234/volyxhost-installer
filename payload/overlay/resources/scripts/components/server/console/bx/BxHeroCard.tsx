import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import copy from 'copy-to-clipboard';
import { ServerContext } from '@/state/server';
import { SocketEvent, SocketRequest } from '@/components/server/events';
import useWebsocketEvent from '@/plugins/useWebsocketEvent';
import UptimeDuration from '@/components/server/UptimeDuration';
import { ip } from '@/lib/formatters';
import Can from '@/components/elements/Can';
import { Dialog } from '@/components/elements/dialog';
import { Button } from '@/components/elements/button/index';
import CopyOnClick from '@/components/elements/CopyOnClick';
import BxBlur from '@/components/server/console/bx/BxBlur';
import { LinkIcon, PlayIcon, RestartIcon, StopIcon } from '@/components/server/console/bx/BxIcons';

const statusLabel = (status: string | null, connected: boolean) => {
    if (!connected || !status) return 'Loading';
    if (status === 'running') return 'Online';
    if (status === 'starting') return 'Starting';
    if (status === 'stopping') return 'Stopping';

    return 'Offline';
};

export default () => {
    const [uptime, setUptime] = useState(0);
    const [infoOpen, setInfoOpen] = useState(false);
    const [killOpen, setKillOpen] = useState(false);
    const [linkCopied, setLinkCopied] = useState(false);

    const status = ServerContext.useStoreState((state) => state.status.value);
    const connected = ServerContext.useStoreState((state) => state.socket.connected);
    const instance = ServerContext.useStoreState((state) => state.socket.instance);
    const server = ServerContext.useStoreState((state) => state.server.data!);

    const allocation = (() => {
        const match = server.allocations.find((item) => item.isDefault);

        return !match ? 'n/a' : `${match.alias || ip(match.ip)}:${match.port}`;
    })();

    useEffect(() => {
        if (connected && instance) {
            instance.send(SocketRequest.SEND_STATS);
        }
    }, [instance, connected]);

    useEffect(() => {
        if (status === 'offline') {
            setKillOpen(false);
            setUptime(0);
        }
    }, [status]);

    useEffect(() => {
        if (!linkCopied) return;
        const timeout = setTimeout(() => setLinkCopied(false), 2000);

        return () => clearTimeout(timeout);
    }, [linkCopied]);

    useWebsocketEvent(SocketEvent.STATS, (data) => {
        try {
            const stats = JSON.parse(data);
            setUptime(stats.uptime || 0);
        } catch {
            // Ignore malformed payloads from the daemon.
        }
    });

    const sendPower = (action: 'start' | 'stop' | 'restart' | 'kill') => {
        if (!instance) return;
        setKillOpen(false);
        instance.send(SocketRequest.SET_STATE, action);
    };

    const onCopyLink = () => {
        copy(`${window.location.origin}/server/${server.id}`);
        setLinkCopied(true);
    };

    const killable = status === 'stopping';
    const label = statusLabel(status, connected);

    return (
        <section className={`bx-card bx-hero bx-state-${label.toLowerCase()}`}>
            <Dialog.Confirm
                open={killOpen}
                hideCloseIcon
                onClose={() => setKillOpen(false)}
                title={'Forcibly Stop Process'}
                confirm={'Continue'}
                onConfirmed={() => sendPower('kill')}
            >
                Forcibly stopping a server can lead to data corruption.
            </Dialog.Confirm>
            <Dialog open={infoOpen} onClose={() => setInfoOpen(false)} title={'Server Info'}>
                <div className={'vh-info-list'}>
                    <div>
                        <span>Server ID</span>
                        <CopyOnClick text={server.uuid}>
                            <code>{server.uuid}</code>
                        </CopyOnClick>
                    </div>
                    <div>
                        <span>Short ID</span>
                        <CopyOnClick text={server.id}>
                            <code>{server.id}</code>
                        </CopyOnClick>
                    </div>
                    <div>
                        <span>Node</span>
                        <code>{server.node}</code>
                    </div>
                    <div>
                        <span>Address</span>
                        <code>
                            <BxBlur value={allocation} />
                        </code>
                    </div>
                </div>
                <Dialog.Footer>
                    <Button onClick={() => setInfoOpen(false)}>Close</Button>
                </Dialog.Footer>
            </Dialog>

            <div className={'bx-hero-art'} aria-hidden={'true'} />
            <div className={'bx-hero-shade'} aria-hidden={'true'} />

            <div className={'bx-hero-body'}>
                <div className={'bx-hero-status'}>
                    <span className={'bx-dot'} />
                    <span>{label}</span>
                    {status === 'running' && uptime > 0 && (
                        <span className={'bx-hero-uptime'}>
                            <UptimeDuration uptime={uptime / 1000} />
                        </span>
                    )}
                </div>

                <div className={'bx-hero-title'}>
                    <h1>{server.name}</h1>
                    <button
                        type={'button'}
                        className={'bx-icon-btn bx-hero-link'}
                        onClick={onCopyLink}
                        title={linkCopied ? 'Link copied' : 'Copy server link'}
                        aria-label={'Copy server link'}
                    >
                        <LinkIcon />
                        {linkCopied && <span className={'bx-copied'}>Copied</span>}
                    </button>
                </div>

                <Can action={['control.start', 'control.stop', 'control.restart']} matchAny>
                    <div className={'bx-hero-actions'}>
                        <Can action={'control.start'}>
                            <button
                                type={'button'}
                                className={'bx-power-btn'}
                                disabled={status !== 'offline'}
                                onClick={() => sendPower('start')}
                            >
                                <PlayIcon />
                                <span>Start</span>
                            </button>
                        </Can>
                        <Can action={'control.stop'}>
                            <button
                                type={'button'}
                                className={'bx-power-btn'}
                                disabled={!status || status === 'offline'}
                                onClick={() => (killable ? setKillOpen(true) : sendPower('stop'))}
                            >
                                <StopIcon />
                                <span>{killable ? 'Kill' : 'Stop'}</span>
                            </button>
                        </Can>
                        <Can action={'control.restart'}>
                            <button
                                type={'button'}
                                className={'bx-power-btn'}
                                disabled={!status || status === 'offline'}
                                onClick={() => sendPower('restart')}
                            >
                                <RestartIcon />
                                <span>Restart</span>
                            </button>
                        </Can>
                    </div>
                </Can>

                <dl className={'bx-hero-meta'}>
                    <div>
                        <dt>IP Address</dt>
                        <dd>
                            <BxBlur value={allocation} className={'bx-pill'} />
                        </dd>
                    </div>
                    <div>
                        <dt>Subdomain</dt>
                        <dd>
                            <Link to={`/server/${server.id}/subdomains`} className={'bx-pill'}>
                                Configure
                            </Link>
                        </dd>
                    </div>
                    <div>
                        <dt>Server ID</dt>
                        <dd>
                            <button type={'button'} className={'bx-pill'} onClick={() => setInfoOpen(true)}>
                                View Info
                            </button>
                        </dd>
                    </div>
                </dl>
            </div>
        </section>
    );
};
