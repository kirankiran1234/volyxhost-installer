import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Line } from 'react-chartjs-2';
import { ServerContext } from '@/state/server';
import { SocketEvent } from '@/components/server/events';
import useWebsocketEvent from '@/plugins/useWebsocketEvent';
import { useChart } from '@/components/server/console/chart';
import { bytesToString, mbToBytes } from '@/lib/formatters';
import { getBxConfig } from '@/components/server/console/bx/skin';
import { ChartIcon, RocketIcon } from '@/components/server/console/bx/BxIcons';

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

const series = (stroke: string, fill: string) => (opts: any) => ({
    ...opts,
    borderColor: stroke,
    backgroundColor: fill,
});

export default () => {
    const id = ServerContext.useStoreState((state) => state.server.data!.id);
    const limits = ServerContext.useStoreState((state) => state.server.data!.limits);
    const status = ServerContext.useStoreState((state) => state.status.value);
    const previous = useRef<{ tx: number; rx: number }>({ tx: -1, rx: -1 });
    const { billing: billingLink, support } = getBxConfig().links;
    // Without a billing link configured, upgrades go through support.
    const billing = billingLink || support;

    const [cpuNow, setCpuNow] = useState<number | null>(null);
    const [memNow, setMemNow] = useState<number | null>(null);
    const [netNow, setNetNow] = useState<{ rx: number; tx: number } | null>(null);

    const cpu = useChart('CPU', {
        sets: 1,
        options: chartOptions(limits.cpu || 100),
        callback: series('#6b7cff', 'rgba(107, 124, 255, 0.18)'),
    });
    const memory = useChart('Memory', {
        sets: 1,
        options: chartOptions(limits.memory || undefined),
        callback: series('#9b7bff', 'rgba(155, 123, 255, 0.18)'),
    });
    const network = useChart('Network', {
        sets: 2,
        options: chartOptions(),
        callback: (opts, index) =>
            series(
                !index ? '#39b1e4' : '#f5c55a',
                !index ? 'rgba(57, 177, 228, 0.14)' : 'rgba(245, 197, 90, 0.10)'
            )({ ...opts, label: !index ? 'Inbound' : 'Outbound' }),
    });

    useEffect(() => {
        if (status === 'offline') {
            cpu.clear();
            memory.clear();
            network.clear();
            setCpuNow(0);
            setMemNow(0);
            setNetNow({ rx: 0, tx: 0 });
            previous.current = { tx: -1, rx: -1 };
        }
    }, [status]);

    useWebsocketEvent(SocketEvent.STATS, (data: string) => {
        let values: any;
        try {
            values = JSON.parse(data);
        } catch {
            return;
        }
        if (!values || typeof values !== 'object') return;

        const memoryMiB = Math.floor((values.memory_bytes || 0) / 1024 / 1024);
        const tx = values.network?.tx_bytes ?? 0;
        const rx = values.network?.rx_bytes ?? 0;
        const deltaRx = previous.current.rx < 0 ? 0 : Math.max(0, rx - previous.current.rx);
        const deltaTx = previous.current.tx < 0 ? 0 : Math.max(0, tx - previous.current.tx);

        cpu.push(values.cpu_absolute || 0);
        memory.push(memoryMiB);
        network.push([deltaRx, deltaTx]);

        setCpuNow(values.cpu_absolute || 0);
        setMemNow(values.memory_bytes || 0);
        setNetNow({ rx: deltaRx, tx: deltaTx });
        previous.current = { tx, rx };
    });

    const memoryLimit = limits.memory ? bytesToString(mbToBytes(limits.memory)) : 'Unlimited';

    return (
        <aside className={'bx-side'}>
            <section className={'bx-card bx-metric'}>
                <header className={'bx-metric-head'}>
                    <div>
                        <p className={'bx-metric-label'}>CPU Load</p>
                        <p className={'bx-metric-value'}>{(cpuNow ?? 0).toFixed(2)}%</p>
                    </div>
                    <span className={'bx-metric-limit'}>{limits.cpu ? `of ${limits.cpu}%` : 'Unlimited'}</span>
                </header>
                <div className={'bx-metric-chart'}>
                    <Line {...cpu.props} />
                </div>
            </section>

            <div className={'bx-card bx-metric-group'}>
                <div className={'bx-metric-strip'}>
                    <span className={'bx-strip-title'}>
                        <span className={'bx-strip-icon'}>
                            <ChartIcon />
                        </span>
                        Live Server Statistics
                    </span>
                    <Link to={`/server/${id}/console`} className={'bx-strip-link'}>
                        View All Metrics
                    </Link>
                </div>
                <section className={'bx-metric bx-metric-memory'}>
                    <header className={'bx-metric-head bx-metric-head-row'}>
                        <p className={'bx-metric-label'}>Memory</p>
                        <span className={'bx-btn bx-btn-dark bx-metric-chip'}>
                            {bytesToString(memNow ?? 0)} / {memoryLimit}
                        </span>
                    </header>
                    <div className={'bx-metric-chart'}>
                        <Line {...memory.props} />
                    </div>
                    {billing && (
                        <a
                            className={'bx-boost'}
                            href={billing}
                            target={billing.startsWith('mailto:') ? undefined : '_blank'}
                            rel={'noreferrer'}
                        >
                            <RocketIcon />
                            Boost RAM
                        </a>
                    )}
                </section>
            </div>

            <section className={'bx-card bx-metric bx-metric-network'}>
                <header className={'bx-metric-head bx-metric-head-row'}>
                    <p className={'bx-metric-label'}>Network</p>
                    <p className={'bx-metric-net'}>
                        <span className={'is-in'} title={'Inbound'}>
                            ↓ {bytesToString(netNow?.rx ?? 0)}
                        </span>
                        <span className={'is-out'} title={'Outbound'}>
                            ↑ {bytesToString(netNow?.tx ?? 0)}
                        </span>
                    </p>
                </header>
                <div className={'bx-metric-chart'}>
                    <Line {...network.props} />
                </div>
            </section>
        </aside>
    );
};
