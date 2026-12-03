import React, { useEffect, useRef, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { ServerContext } from '@/state/server';
import { SocketEvent, SocketRequest } from '@/components/server/events';
import useWebsocketEvent from '@/plugins/useWebsocketEvent';
import UptimeDuration from '@/components/server/UptimeDuration';
import Can from '@/components/elements/Can';
import { Dialog } from '@/components/elements/dialog';
import { useChart } from '@/components/server/console/chart';
import { bytesToString, ip, mbToBytes } from '@/lib/formatters';
import './console-redesign.css';
import BxTerminal from '@/components/server/console/bx/BxTerminal';
import BxBlur from '@/components/server/console/bx/BxBlur';
import { PlayIcon, RestartIcon, StopIcon } from '@/components/server/console/bx/BxIcons';

interface Stats {
    cpu: number;
    memory: number;
    disk: number;
    rx: number;
    tx: number;
    uptime: number;
}

const GRID = 'rgba(40, 58, 120, 0.55)';

const chartOptions = (max?: number) => ({
    maintainAspectRatio: false,
    scales: {
        y: {
            min: 0,
            suggestedMax: max && max > 0 ? max : undefined,
            grid: { display: true, color: GRID, drawBorder: false, drawTicks: false },
            ticks: { display: false, count: 3 },
        },
    },
    elements: { line: { borderWidth: 2, tension: 0.3 } },
});

const statusLabel = (status: string | null, connected: boolean) => {
    if (!connected || !status) return 'Connecting';
    if (status === 'running') return 'Online';
    if (status === 'starting') return 'Starting';
    if (status === 'stopping') return 'Stopping';

    return 'Offline';
};

const StatIcon = ({ kind }: { kind: 'cpu' | 'memory' | 'disk' | 'clock' | 'network' }) => (
    <svg viewBox={'0 0 24 24'} fill={'none'} stroke={'currentColor'} strokeWidth={1.6} strokeLinecap={'round'} strokeLinejoin={'round'} aria-hidden={'true'}>
        {kind === 'cpu' ? <><rect x={6} y={6} width={12} height={12} rx={2} /><path d={'M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4'} /><rect x={9} y={9} width={6} height={6} rx={1} /></> : kind === 'memory' ? <><rect x={3} y={6} width={18} height={12} rx={2} /><path d={'M7 10v4m5-4v4m5-4v4M7 18v3m5-3v3m5-3v3'} /></> : kind === 'disk' ? <><ellipse cx={12} cy={5} rx={8} ry={3} /><path d={'M4 5v7c0 4 16 4 16 0V5M4 12v7c0 4 16 4 16 0v-7'} /></> : kind === 'clock' ? <><circle cx={12} cy={12} r={9} /><path d={'M12 7v5l3 2'} /></> : <><path d={'M7 17H6a4 4 0 0 1-.7-7.9 7 7 0 0 1 13.4 0A4 4 0 0 1 18 17h-1M10 14v7m-3-3 3 3 3-3M15 20v-7m-3 3 3-3 3 3'} /></>}
    </svg>
);

export default () => {
    const server = ServerContext.useStoreState((state) => state.server.data!);
    const status = ServerContext.useStoreState((state) => state.status.value);
    const connected = ServerContext.useStoreState((state) => state.socket.connected);
    const instance = ServerContext.useStoreState((state) => state.socket.instance);
    const [stats, setStats] = useState<Stats>({ cpu: 0, memory: 0, disk: 0, rx: 0, tx: 0, uptime: 0 });
    const [hasStats, setHasStats] = useState(false);
    const [killOpen, setKillOpen] = useState(false);
    const previous = useRef<{ rx: number; tx: number; at: number } | null>(null);

    const cpu = useChart('CPU', {
        sets: 1,
        options: chartOptions(server.limits.cpu || 100),
        callback: (opts) => ({ ...opts, borderColor: '#6b7cff', backgroundColor: 'rgba(107, 124, 255, 0.18)' }),
    });
    const memory = useChart('Memory', {
        sets: 1,
        options: chartOptions(server.limits.memory || undefined),
        callback: (opts) => ({ ...opts, borderColor: '#35d7b0', backgroundColor: 'rgba(53, 215, 176, 0.12)' }),
    });
    const network = useChart('Network', {
        sets: 2,
        options: chartOptions(),
        callback: (opts, index) => ({
            ...opts,
            label: !index ? 'Inbound' : 'Outbound',
            borderColor: !index ? '#39b1e4' : '#f5c55a',
            backgroundColor: !index ? 'rgba(57, 177, 228, 0.14)' : 'rgba(245, 197, 90, 0.10)',
        }),
    });

    const allocation = (() => {
        const match = server.allocations.find((item) => item.isDefault);

        return !match ? '' : `${match.alias || ip(match.ip)}:${match.port}`;
    })();

    useEffect(() => {
        previous.current = null;
        setHasStats(false);
        if (connected && instance) instance.send(SocketRequest.SEND_STATS);
    }, [connected, instance]);

    useEffect(() => {
        if (status === 'offline') {
            cpu.clear();
            memory.clear();
            network.clear();
            previous.current = null;
            setStats((current) => ({ ...current, cpu: 0, memory: 0, rx: 0, tx: 0, uptime: 0 }));
        }
        if (status !== 'stopping') setKillOpen(false);
    }, [status]);

    useWebsocketEvent(SocketEvent.STATS, (data: string) => {
        let values: any;
        try {
            values = JSON.parse(data);
        } catch {
            return;
        }
        if (!values || typeof values !== 'object') return;

        const now = performance.now();
        const rxTotal = values.network?.rx_bytes ?? 0;
        const txTotal = values.network?.tx_bytes ?? 0;
        let rx = 0;
        let tx = 0;
        let rxDelta = 0;
        let txDelta = 0;
        if (previous.current) {
            const seconds = Math.max(0.25, (now - previous.current.at) / 1000);
            rxDelta = Math.max(0, rxTotal - previous.current.rx);
            txDelta = Math.max(0, txTotal - previous.current.tx);
            rx = rxDelta / seconds;
            tx = txDelta / seconds;
        }
        previous.current = { rx: rxTotal, tx: txTotal, at: now };

        cpu.push(values.cpu_absolute || 0);
        memory.push(Math.floor((values.memory_bytes || 0) / 1024 / 1024));
        network.push([rx, tx]);
        setHasStats(true);
        setStats({
            cpu: values.cpu_absolute || 0,
            memory: values.memory_bytes || 0,
            disk: values.disk_bytes || 0,
            rx,
            tx,
            uptime: values.uptime || 0,
        });
    });

    const power = (action: 'start' | 'stop' | 'restart' | 'kill') => {
        if (!instance || !connected) return;
        setKillOpen(false);
        instance.send(SocketRequest.SET_STATE, action);
    };

    const label = statusLabel(status, connected);
    const memoryLimit = server.limits.memory ? mbToBytes(server.limits.memory) : 0;
    const diskLimit = server.limits.disk ? mbToBytes(server.limits.disk) : 0;
    const cpuLimit = server.limits.cpu || 0;

    return (
        <div className={'bxc bxc-next'}>
            <Dialog.Confirm open={killOpen} hideCloseIcon onClose={() => setKillOpen(false)} title={'Forcibly Stop Process'} confirm={'Continue'} onConfirmed={() => power('kill')}>
                Forcibly stopping a server can lead to data corruption.
            </Dialog.Confirm>

            <header className={`bxc-summary bxc-state-${label.toLowerCase()}`}>
                <div className={'bxc-summary-content'}>
                    <div className={'bxc-summary-title'}>
                        <h1>{server.name}</h1>
                        <span className={'bxc-status'}><i />{label}</span>
                        {allocation && <div className={'bxc-address'}><span aria-hidden={'true'}>◎</span><BxBlur value={allocation} /></div>}
                    </div>
                    <div className={'bxc-summary-stats'}>
                        <div><span className={'bxc-stat-label'}><StatIcon kind={'cpu'} />CPU</span><strong>{hasStats ? `${stats.cpu.toFixed(2)}%` : '—'} <small>/ {cpuLimit ? `${cpuLimit}%` : 'Unlimited'}</small></strong><div className={'bxc-mini-meter'}><i style={{ width: `${cpuLimit ? Math.min(100, stats.cpu / cpuLimit * 100) : 0}%` }} /></div></div>
                        <div><span className={'bxc-stat-label'}><StatIcon kind={'memory'} />Memory</span><strong>{hasStats ? bytesToString(stats.memory) : '—'} <small>/ {memoryLimit ? bytesToString(memoryLimit) : 'Unlimited'}</small></strong><div className={'bxc-mini-meter is-memory'}><i style={{ width: `${memoryLimit ? Math.min(100, stats.memory / memoryLimit * 100) : 0}%` }} /></div></div>
                        <div><span className={'bxc-stat-label'}><StatIcon kind={'disk'} />Disk</span><strong>{hasStats ? bytesToString(stats.disk) : '—'} <small>/ {diskLimit ? bytesToString(diskLimit) : 'Unlimited'}</small></strong><div className={'bxc-mini-meter is-disk'}><i style={{ width: `${diskLimit ? Math.min(100, stats.disk / diskLimit * 100) : 0}%` }} /></div></div>
                        <div><span className={'bxc-stat-label'}><StatIcon kind={'clock'} />Uptime</span><strong>{hasStats && status !== 'offline' ? <UptimeDuration uptime={stats.uptime / 1000} /> : '—'}</strong><span className={'bxc-stat-sub'}>{server.node}</span></div>
                    </div>
                </div>
                <Can action={['control.start', 'control.stop', 'control.restart']} matchAny>
                    <div className={'bxc-power'}>
                        <Can action={'control.start'}><button type={'button'} className={'bxc-pwr is-start'} disabled={!connected || status !== 'offline'} onClick={() => power('start')}><PlayIcon />Start</button></Can>
                        <Can action={'control.restart'}><button type={'button'} className={'bxc-pwr is-restart'} disabled={!connected || !status || status === 'offline' || status === 'stopping'} onClick={() => power('restart')}><RestartIcon />Restart</button></Can>
                        <Can action={'control.stop'}><button type={'button'} className={`bxc-pwr is-stop ${status === 'stopping' ? 'is-kill' : ''}`} disabled={!connected || !status || status === 'offline'} onClick={() => status === 'stopping' ? setKillOpen(true) : power('stop')}><StopIcon />{status === 'stopping' ? 'Kill' : 'Stop'}</button></Can>
                    </div>
                </Can>
            </header>

            <div className={`bxc-stream-notice ${connected ? '' : 'is-disconnected'}`} role={'status'}>
                <span className={'bxc-stream-symbol'} aria-hidden={'true'}>⌁</span>
                <span>{connected ? 'Connected to your server. Logs and resource usage update live.' : 'Reconnecting to your server. Live updates and commands will resume automatically.'}</span>
                <span className={'bxc-stream-state'}><i />{connected ? 'Live connection' : 'Reconnecting'}</span>
            </div>

            <div className={'bxc-section-title'}><span><svg viewBox={'0 0 24 24'} fill={'none'} stroke={'currentColor'} strokeWidth={'1.7'} aria-hidden={'true'}><rect x={'3'} y={'4'} width={'18'} height={'16'} rx={'3'} /><path d={'m7 9 3 3-3 3m6 0h4'} /></svg></span><h2>Console</h2><p>Live server output</p></div>
            <BxTerminal />

            <div className={'bxc-resource-graphs'}>
                <section className={'bxc-resource-card'} aria-label={'CPU usage graph'}>
                    <header><span className={'bxc-chart-icon'}><StatIcon kind={'cpu'} /></span><h3>CPU Usage</h3><span className={'bxc-chart-note'}>{cpuLimit ? `${cpuLimit}% limit` : 'Unlimited'}</span></header>
                    <div className={'bxc-resource-value'}>{hasStats ? `${stats.cpu.toFixed(2)}%` : '—'}<small> / {cpuLimit ? `${cpuLimit}%` : 'Unlimited'}</small></div>
                    <div className={'bxc-chart'}><Line {...cpu.props} /></div>
                </section>
                <section className={'bxc-resource-card'} aria-label={'Memory usage graph'}>
                    <header><span className={'bxc-chart-icon is-memory'}><StatIcon kind={'memory'} /></span><h3>Memory Usage</h3><span className={'bxc-chart-note is-memory'}>{hasStats && memoryLimit ? `${(stats.memory / memoryLimit * 100).toFixed(0)}%` : '—'}</span></header>
                    <div className={'bxc-resource-value'}>{hasStats ? bytesToString(stats.memory) : '—'}<small> / {memoryLimit ? bytesToString(memoryLimit) : 'Unlimited'}</small></div>
                    <div className={'bxc-chart'}><Line {...memory.props} /></div>
                </section>
                <section className={'bxc-resource-card'} aria-label={'Network traffic graph'}>
                    <header><span className={'bxc-chart-icon is-network'}><StatIcon kind={'network'} /></span><h3>Inbound / Outbound</h3><span className={'bxc-chart-note'}>Per second</span></header>
                    <div className={'bxc-resource-value bxc-network-values'}><span>↓ {hasStats ? bytesToString(stats.rx) : '—'}<small>/s</small></span><span>↑ {hasStats ? bytesToString(stats.tx) : '—'}<small>/s</small></span></div>
                    <div className={'bxc-chart'}><Line {...network.props} /></div>
                </section>
            </div>
        </div>
    );
};
