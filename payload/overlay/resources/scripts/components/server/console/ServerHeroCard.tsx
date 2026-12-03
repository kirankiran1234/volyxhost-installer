import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPencilAlt, faPlay, faRedo, faStop } from '@fortawesome/free-solid-svg-icons';
import { ServerContext } from '@/state/server';
import { SocketEvent, SocketRequest } from '@/components/server/events';
import useWebsocketEvent from '@/plugins/useWebsocketEvent';
import UptimeDuration from '@/components/server/UptimeDuration';
import { ip } from '@/lib/formatters';
import Can from '@/components/elements/Can';
import { Dialog } from '@/components/elements/dialog';
import { Button } from '@/components/elements/button/index';
import CopyOnClick from '@/components/elements/CopyOnClick';
import renameServer from '@/api/server/renameServer';
import { capitalize } from '@/lib/strings';

type PowerAction = 'start' | 'stop' | 'restart' | 'kill';

const statusText = (status: string | null) => {
    if (status === 'running') return 'Online';
    if (status === 'starting') return 'Starting';
    if (status === 'stopping') return 'Stopping';
    return 'Offline';
};

export default () => {
    const [uptime, setUptime] = useState(0);
    const [renameOpen, setRenameOpen] = useState(false);
    const [infoOpen, setInfoOpen] = useState(false);
    const [killOpen, setKillOpen] = useState(false);
    const [nameValue, setNameValue] = useState('');
    const [savingName, setSavingName] = useState(false);

    const status = ServerContext.useStoreState((state) => state.status.value);
    const connected = ServerContext.useStoreState((state) => state.socket.connected);
    const instance = ServerContext.useStoreState((state) => state.socket.instance);
    const server = ServerContext.useStoreState((state) => state.server.data!);
    const setServer = ServerContext.useStoreActions((actions) => actions.server.setServer);

    const allocation = (() => {
        const match = server.allocations.find((item) => item.isDefault);
        return !match ? 'n/a' : `${match.alias || ip(match.ip)}:${match.port}`;
    })();

    useEffect(() => {
        setNameValue(server.name);
    }, [server.name]);

    useEffect(() => {
        if (!connected || !instance) {
            return;
        }

        instance.send(SocketRequest.SEND_STATS);
    }, [instance, connected]);

    useEffect(() => {
        if (status === 'offline') {
            setKillOpen(false);
        }
    }, [status]);

    useWebsocketEvent(SocketEvent.STATS, (data) => {
        try {
            const stats = JSON.parse(data);
            setUptime(stats.uptime || 0);
        } catch {
            // ignore malformed payloads
        }
    });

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

    const saveName = () => {
        if (!nameValue.trim() || nameValue.trim() === server.name) {
            setRenameOpen(false);
            return;
        }

        setSavingName(true);
        renameServer(server.uuid, nameValue.trim(), server.description || undefined)
            .then(() => {
                setServer({ ...server, name: nameValue.trim() });
                setRenameOpen(false);
            })
            .catch((error) => console.error(error))
            .then(() => setSavingName(false));
    };

    const killable = status === 'stopping';

    return (
        <section
            className={`vh-hero vh-status-${status || 'offline'}${
                server.BlueprintFramework?.nestId === 5 ? ' vh-hero-discord' : ''
            }`}
        >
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
            <Dialog open={renameOpen} onClose={() => setRenameOpen(false)} title={'Rename Server'}>
                <p className={'text-sm text-neutral-300 mb-3'}>Give this server a name your players will recognize.</p>
                <input
                    className={'vh-field'}
                    value={nameValue}
                    onChange={(event) => setNameValue(event.target.value)}
                    maxLength={191}
                />
                <Dialog.Footer>
                    <Button.Text onClick={() => setRenameOpen(false)}>Cancel</Button.Text>
                    <Button onClick={saveName} disabled={savingName || !nameValue.trim()}>
                        Save
                    </Button>
                </Dialog.Footer>
            </Dialog>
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
                        <CopyOnClick text={allocation}>
                            <code>{allocation}</code>
                        </CopyOnClick>
                    </div>
                </div>
                <Dialog.Footer>
                    <Button onClick={() => setInfoOpen(false)}>Close</Button>
                </Dialog.Footer>
            </Dialog>

            <div className={'vh-hero-inner'}>
                <div className={'vh-hero-status'}>
                    <span className={'vh-dot'} />
                    <strong>{status ? statusText(status) : 'Connecting'}</strong>
                    {status === 'running' && uptime > 0 && (
                        <span className={'vh-uptime'}>
                            <UptimeDuration uptime={uptime / 1000} />
                        </span>
                    )}
                    {status && status !== 'running' && <span className={'vh-uptime'}>{capitalize(status)}</span>}
                </div>

                <div className={'vh-hero-title-row'}>
                    <h1>{server.name}</h1>
                    <Can action={'settings.rename'}>
                        <button
                            type={'button'}
                            className={'vh-icon-btn'}
                            aria-label={'Rename server'}
                            onClick={() => setRenameOpen(true)}
                        >
                            <FontAwesomeIcon icon={faPencilAlt} />
                        </button>
                    </Can>
                </div>

                <Can action={['control.start', 'control.stop', 'control.restart']} matchAny>
                    <div className={'vh-hero-actions'}>
                        <Can action={'control.start'}>
                            <button
                                type={'button'}
                                className={'vh-power-btn'}
                                disabled={status !== 'offline'}
                                onClick={() => sendPower('start')}
                            >
                                <FontAwesomeIcon icon={faPlay} />
                                START
                            </button>
                        </Can>
                        <Can action={'control.stop'}>
                            <button
                                type={'button'}
                                className={'vh-power-btn'}
                                disabled={status === 'offline'}
                                onClick={() => sendPower(killable ? 'kill' : 'stop')}
                            >
                                <FontAwesomeIcon icon={faStop} />
                                {killable ? 'KILL' : 'STOP'}
                            </button>
                        </Can>
                        <Can action={'control.restart'}>
                            <button
                                type={'button'}
                                className={'vh-power-btn'}
                                disabled={!status || status === 'offline'}
                                onClick={() => sendPower('restart')}
                            >
                                <FontAwesomeIcon icon={faRedo} />
                                RESTART
                            </button>
                        </Can>
                    </div>
                </Can>

                <div className={'vh-hero-meta'}>
                    <div className={'vh-meta-row'}>
                        <span>IP Address</span>
                        <CopyOnClick text={allocation}>
                            <button type={'button'} className={'vh-pill group'} title={'Click to copy'}>
                                <span className={'blur-[5px] select-none transition duration-150 group-hover:blur-none group-focus:blur-none group-active:blur-none'}>{allocation}</span>
                            </button>
                        </CopyOnClick>
                    </div>
                    <div className={'vh-meta-row'}>
                        <span>Subdomain</span>
                        <Link to={`/server/${server.id}/subdomains`} className={'vh-pill'}>
                            Configure
                        </Link>
                    </div>
                    <div className={'vh-meta-row'}>
                        <span>Server ID</span>
                        <button type={'button'} className={'vh-pill'} onClick={() => setInfoOpen(true)}>
                            View Info
                        </button>
                    </div>
                </div>
            </div>
        </section>
    );
};
