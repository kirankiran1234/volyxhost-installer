import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import useSWR from 'swr';
import { useStoreState } from 'easy-peasy';
import { Server } from '@/api/server/getServer';
import getServers from '@/api/getServers';
import getServerResourceUsage, { ServerStats } from '@/api/server/getServerResourceUsage';
import { PaginatedResult } from '@/api/http';
import PageContentBlock from '@/components/elements/PageContentBlock';
import Pagination from '@/components/elements/Pagination';
import useFlash from '@/plugins/useFlash';
import { usePersistedState } from '@/plugins/usePersistedState';
import { bytesToString, ip, mbToBytes } from '@/lib/formatters';
import BxBlur from '@/components/server/console/bx/BxBlur';

import BeforeContent from '@blueprint/components/Dashboard/Serverlist/BeforeContent';
import AfterContent from '@blueprint/components/Dashboard/Serverlist/AfterContent';

type View = 'grid' | 'list';
type Filter = 'all' | 'online' | 'offline';
type Kind = 'minecraft' | 'discord' | 'game';
type State = 'online' | 'starting' | 'stopping' | 'offline' | 'suspended' | 'installing' | 'checking';

const STATE_LABEL: Record<State, string> = {
    online: 'Online',
    starting: 'Starting',
    stopping: 'Stopping',
    offline: 'Offline',
    suspended: 'Suspended',
    installing: 'Installing',
    checking: 'Checking',
};

const KIND_LABEL: Record<Kind, string> = { minecraft: 'Minecraft', discord: 'Discord Bot', game: 'Game Server' };

const RUN_LABEL: Record<State, string> = {
    online: 'Running',
    starting: 'Starting',
    stopping: 'Stopping',
    offline: 'Stopped',
    suspended: 'Suspended',
    installing: 'Installing',
    checking: 'Checking',
};

// Order matters: proxies and forks first, because their eggs often mention Paper too.
const SOFTWARE: [RegExp, string][] = [
    [/velocity/i, 'Velocity'],
    [/waterfall/i, 'Waterfall'],
    [/bungee/i, 'BungeeCord'],
    [/purpur/i, 'Purpur'],
    [/folia/i, 'Folia'],
    [/paper/i, 'PaperMC'],
    [/spigot|bukkit/i, 'Spigot'],
    [/neoforge|neo_forge/i, 'NeoForge'],
    [/forge/i, 'Forge'],
    [/fabric/i, 'Fabric'],
    [/quilt/i, 'Quilt'],
    [/bedrock|pocketmine|nukkit/i, 'Bedrock'],
    [/vanilla/i, 'Vanilla'],
];

const softwareOf = (server: Server, kind: Kind): string => {
    const text = [
        ...(server.variables || []).map((v) => `${v.name} ${v.description} ${v.envVariable}`),
        server.invocation || '',
        server.dockerImage || '',
    ].join(' ');

    if (kind === 'minecraft') {
        const match = SOFTWARE.find(([pattern]) => pattern.test(text));

        return match ? match[1] : 'Minecraft';
    }

    const image = server.dockerImage || '';
    if (/node|bun|deno/i.test(image)) return 'Node.js';
    if (/python/i.test(image)) return 'Python';
    if (/java/i.test(image)) return 'Java';

    return kind === 'discord' ? 'Discord Bot' : 'Game Server';
};

const Icon = ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <svg
        viewBox={'0 0 24 24'}
        fill={'none'}
        stroke={'currentColor'}
        strokeWidth={2}
        strokeLinecap={'round'}
        strokeLinejoin={'round'}
        aria-hidden={'true'}
        className={className}
    >
        {children}
    </svg>
);

const ServerGlyph = () => (
    <Icon>
        <rect x={'3'} y={'4'} width={'18'} height={'7'} rx={'2'} />
        <rect x={'3'} y={'13'} width={'18'} height={'7'} rx={'2'} />
        <path d={'M7 7.5h.01'} />
        <path d={'M7 16.5h.01'} />
    </Icon>
);

const BotGlyph = () => (
    <Icon>
        <rect x={'4'} y={'8'} width={'16'} height={'12'} rx={'3'} />
        <path d={'M12 8V4'} />
        <circle cx={'12'} cy={'3'} r={'1'} />
        <path d={'M9 13v1'} />
        <path d={'M15 13v1'} />
        <path d={'M2 13h2'} />
        <path d={'M20 13h2'} />
    </Icon>
);

const kindOf = (server: Server): Kind => {
    if (server.BlueprintFramework?.nestId === 5) return 'discord';
    if ((server.eggFeatures || []).some((feature) => ['eula', 'java_version'].includes(feature))) return 'minecraft';

    return /java|paper|spigot|forge|fabric|purpur|quilt|minecraft|folia|velocity|bungeecord|waterfall/i.test(
        `${server.dockerImage || ''} ${server.invocation || ''}`
    )
        ? 'minecraft'
        : 'game';
};

const stateOf = (server: Server, stats?: ServerStats): State => {
    if (server.status === 'suspended' || stats?.isSuspended) return 'suspended';
    if (server.status === 'installing' || server.status === 'restoring_backup') return 'installing';
    if (!stats) return 'checking';
    if (stats.status === 'running') return 'online';
    if (stats.status === 'starting') return 'starting';
    if (stats.status === 'stopping') return 'stopping';

    return 'offline';
};

const shortUptime = (ms: number) => {
    const minutes = Math.floor(ms / 60000);
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${minutes % 60}m`;

    return `${Math.max(1, minutes)}m`;
};

const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 5) return 'Good evening';
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';

    return 'Good evening';
};

const Meter = ({
    label,
    value,
    limit,
    percent,
    unlimited,
}: {
    label: string;
    value: string;
    limit: string;
    percent: number;
    unlimited: boolean;
}) => {
    const width = Math.max(0, Math.min(100, percent));
    const heat = unlimited ? '' : width >= 90 ? 'is-hot' : width >= 75 ? 'is-warm' : '';

    return (
        <div className={`bxd-meter ${heat}`} title={unlimited ? `${label}: ${value} (no limit)` : `${label}: ${value} of ${limit}`}>
            <div className={'bxd-meter-head'}>
                <span>{label}</span>
                <small>{unlimited ? 'No limit' : `of ${limit}`}</small>
            </div>
            <strong className={'bxd-meter-value'}>{value}</strong>
            <div className={'bxd-meter-bar'}>
                <i style={{ width: `${unlimited ? Math.min(width, 100) : width}%` }} />
            </div>
        </div>
    );
};

/* ------------------------------------------------------------------ card */

const ServerCard = ({
    server,
    view,
    stats,
    onStats,
}: {
    server: Server;
    view: View;
    stats?: ServerStats;
    onStats: (uuid: string, stats: ServerStats) => void;
}) => {
    const timer = useRef<ReturnType<typeof setInterval> | null>(null);
    const suspended = server.status === 'suspended' || !!stats?.isSuspended;

    useEffect(() => {
        if (suspended) return;
        let cancelled = false;
        const load = () =>
            getServerResourceUsage(server.uuid)
                .then((data) => !cancelled && onStats(server.uuid, data))
                .catch(() => undefined);
        load();
        timer.current = setInterval(() => document.visibilityState === 'visible' && load(), 30000);

        return () => {
            cancelled = true;
            if (timer.current) clearInterval(timer.current);
        };
    }, [server.uuid, suspended]);

    const kind = kindOf(server);
    const state = stateOf(server, stats);
    const allocation = server.allocations.find((item) => item.isDefault);
    const address = allocation ? `${allocation.alias || ip(allocation.ip)}:${allocation.port}` : '';

    const cpu = stats?.cpuUsagePercent ?? 0;
    const memory = stats?.memoryUsageInBytes ?? 0;
    const disk = stats?.diskUsageInBytes ?? 0;
    const memoryLimit = server.limits.memory ? mbToBytes(server.limits.memory) : 0;
    const diskLimit = server.limits.disk ? mbToBytes(server.limits.disk) : 0;
    const cpuLimit = server.limits.cpu || 0;
    const live = state === 'online' || state === 'starting' || state === 'stopping';

    const meters = (
        <div className={'bxd-meters'}>
            <Meter
                label={'CPU'}
                value={stats ? `${cpu.toFixed(cpu >= 100 ? 0 : 1)}%` : '—'}
                limit={`${cpuLimit}%`}
                percent={cpuLimit ? (cpu / cpuLimit) * 100 : (cpu / (100 * Math.max(1, Math.ceil(cpu / 100)))) * 100}
                unlimited={!cpuLimit}
            />
            <Meter
                label={'Memory'}
                value={stats ? bytesToString(memory, 1) : '—'}
                limit={bytesToString(memoryLimit, 0)}
                percent={memoryLimit ? (memory / memoryLimit) * 100 : 0}
                unlimited={!memoryLimit}
            />
            <Meter
                label={'Disk'}
                value={stats ? bytesToString(disk, 1) : '—'}
                limit={bytesToString(diskLimit, 0)}
                percent={diskLimit ? (disk / diskLimit) * 100 : 0}
                unlimited={!diskLimit}
            />
        </div>
    );

    const avatar = (
        <span className={`bxd-avatar kind-${kind}`}>
            {kind === 'minecraft' ? (
                <img src={'/assets/volyxhost/minecraft-icon.png'} alt={''} />
            ) : kind === 'discord' ? (
                <BotGlyph />
            ) : (
                <ServerGlyph />
            )}
        </span>
    );

    const status = (
        <span className={'bxd-state'}>
            <i />
            {STATE_LABEL[state]}
            {live && stats?.uptime ? <em>Up {shortUptime(stats.uptime)}</em> : null}
        </span>
    );

    const consoleLink = (
        <Link to={`/server/${server.id}/console`} className={'bxd-btn'} title={'Open console'}>
            <Icon>
                <path d={'m4 17 6-6-6-6'} />
                <path d={'M12 19h8'} />
            </Icon>
            <span>Console</span>
        </Link>
    );

    const manageLink = (
        <Link to={`/server/${server.id}`} className={'bxd-btn is-primary'}>
            Manage
            <Icon>
                <path d={'M5 12h14'} />
                <path d={'m12 5 7 7-7 7'} />
            </Icon>
        </Link>
    );

    if (view === 'list') {
        return (
            <article className={`bxd-row st-${state}`}>
                <Link to={`/server/${server.id}`} className={'bxd-card-link'} aria-label={`Open ${server.name}`} />
                {avatar}
                <div className={'bxd-row-name'}>
                    <h3 title={server.name}>{server.name}</h3>
                    <p>
                        {status}
                        <span className={'bxd-sep'}>/</span>
                        <span>{KIND_LABEL[kind]}</span>
                        <span className={'bxd-sep'}>/</span>
                        <span>{server.node}</span>
                    </p>
                </div>
                {state === 'suspended' || state === 'installing' ? (
                    <span className={`bxd-row-note ${state === 'suspended' ? 'is-suspended' : ''}`}>
                        {state === 'suspended' ? 'Suspended — contact support' : 'Installing…'}
                    </span>
                ) : (
                    meters
                )}
                <div className={'bxd-row-address'}>
                    {address ? <BxBlur value={address} /> : <span className={'is-none'}>No address</span>}
                </div>
                <div className={'bxd-row-actions'}>
                    {consoleLink}
                    {manageLink}
                </div>
            </article>
        );
    }

    const pct = (value: number, limit: number) => (limit ? Math.max(0, Math.min(100, (value / limit) * 100)) : 0);
    const cpuPercent = cpuLimit ? pct(cpu, cpuLimit) : pct(cpu, 100 * Math.max(1, Math.ceil(cpu / 100)));
    const memoryPercent = pct(memory, memoryLimit);
    const heat = (value: number) => (value >= 90 ? 'is-hot' : value >= 75 ? 'is-warm' : '');

    return (
        <article className={`bxd-card kind-${kind} st-${state}`}>
            <Link to={`/server/${server.id}`} className={'bxd-card-link'} aria-label={`Open ${server.name}`} />
            <div className={'bxd-card-art'} aria-hidden={'true'} />

            <div className={'bxd-card-main'}>
                <span className={'bxd-pill'}>
                    <i />
                    {STATE_LABEL[state]}
                </span>
                <h3 title={server.name}>{server.name}</h3>
                <p className={'bxd-run'}>
                    {RUN_LABEL[state]} <strong>{softwareOf(server, kind)}</strong>
                    {live && stats?.uptime ? <em>· Up {shortUptime(stats.uptime)}</em> : null}
                </p>
            </div>

            <div className={'bxd-boxes'}>
                <div className={'bxd-box is-address'}>
                    <span className={'bxd-box-label'}>Address</span>
                    <div className={'bxd-box-value'}>
                        <Icon className={'bxd-box-icon'}>
                            <circle cx={'12'} cy={'12'} r={'10'} />
                            <path d={'M2 12h20'} />
                            <path d={'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z'} />
                        </Icon>
                        {address ? <BxBlur value={address} /> : <span className={'is-none'}>No address</span>}
                    </div>
                    <span className={'bxd-box-sub'}>{server.node}</span>
                </div>

                {state === 'suspended' || state === 'installing' ? (
                    <div className={`bxd-box is-notice ${state === 'suspended' ? 'is-suspended' : ''}`}>
                        <span className={'bxd-box-label'}>{state === 'suspended' ? 'Suspended' : 'Installing'}</span>
                        <p>
                            {state === 'suspended'
                                ? 'This server is suspended. Contact support to restore it.'
                                : 'This server is being installed and will be ready shortly.'}
                        </p>
                    </div>
                ) : (
                    <>
                        <div className={`bxd-box ${cpuLimit ? heat(cpuPercent) : ''}`}>
                            <span className={'bxd-box-label'}>CPU usage</span>
                            <div className={'bxd-box-value'}>
                                <strong>{stats ? `${cpu.toFixed(cpu >= 100 ? 0 : 1)}%` : '—'}</strong>
                                <span>/ {cpuLimit ? `${cpuLimit}%` : 'Unlimited'}</span>
                            </div>
                            <div className={'bxd-box-bar'}>
                                <i style={{ width: `${cpuPercent}%` }} />
                            </div>
                        </div>
                        <div className={`bxd-box ${memoryLimit ? heat(memoryPercent) : ''}`}>
                            <span className={'bxd-box-label'}>RAM usage</span>
                            <div className={'bxd-box-value'}>
                                <strong>{stats ? bytesToString(memory, 1) : '—'}</strong>
                                <span>/ {memoryLimit ? bytesToString(memoryLimit, 0) : 'Unlimited'}</span>
                            </div>
                            <div className={'bxd-box-bar'}>
                                <i style={{ width: `${memoryPercent}%` }} />
                            </div>
                        </div>
                    </>
                )}
            </div>
        </article>
    );
};

/* ------------------------------------------------------------- dashboard */

export default () => {
    const { search } = useLocation();
    const defaultPage = Number(new URLSearchParams(search).get('page') || '1');
    const [page, setPage] = useState(!isNaN(defaultPage) && defaultPage > 0 ? defaultPage : 1);
    const { clearFlashes, clearAndAddHttpError } = useFlash();
    const user = useStoreState((state) => state.user.data!);
    const rootAdmin = user.rootAdmin;
    const [showOnlyAdmin, setShowOnlyAdmin] = usePersistedState(`${user.uuid}:show_all_servers`, false);
    const [query, setQuery] = useState('');
    const [term, setTerm] = useState('');
    const [filter, setFilter] = useState<Filter>('all');
    const [view] = useState<View>(() => {
        try {
            return window.localStorage.getItem('bx-dash-view') === 'list' ? 'list' : 'grid';
        } catch {
            return 'grid';
        }
    });
    const [stats, setStats] = useState<Record<string, ServerStats>>({});
    const adminMode = !!(showOnlyAdmin && rootAdmin);

    useEffect(() => {
        const timeout = setTimeout(() => setTerm(query.trim()), 300);

        return () => clearTimeout(timeout);
    }, [query]);

    // A new search or tab starts from page 1 (but keep ?page= from the URL on first load).
    const firstRun = useRef(true);
    useEffect(() => {
        if (firstRun.current) {
            firstRun.current = false;
            return;
        }
        setPage(1);
    }, [term, adminMode]);

    const { data: servers, error } = useSWR<PaginatedResult<Server>>(
        ['/api/client/servers', adminMode, page, term],
        () => getServers({ page, type: adminMode ? 'admin' : undefined, query: term || undefined })
    );

    useEffect(() => {
        if (!servers) return;
        if (servers.pagination.currentPage > 1 && !servers.items.length) setPage(1);
        if (rootAdmin && !showOnlyAdmin && !term && servers.pagination.currentPage === 1 && !servers.items.length) {
            setShowOnlyAdmin(true);
        }
    }, [servers, rootAdmin, showOnlyAdmin, term]);

    useEffect(() => {
        window.history.replaceState(null, document.title, `/${page <= 1 ? '' : `?page=${page}`}`);
    }, [page]);

    useEffect(() => {
        if (error) clearAndAddHttpError({ key: 'dashboard', error });
        if (!error) clearFlashes('dashboard');
    }, [error]);

    useEffect(() => {
        try {
            window.localStorage.setItem('bx-dash-view', view);
        } catch {
            // The choice just isn't remembered.
        }
    }, [view]);

    const onStats = useCallback((uuid: string, value: ServerStats) => {
        setStats((current) => ({ ...current, [uuid]: value }));
    }, []);

    const matchesFilter = (server: Server) => {
        if (filter === 'all') return true;
        const state = stateOf(server, stats[server.uuid]);
        if (filter === 'online') return state === 'online' || state === 'starting' || state === 'stopping';

        return state === 'offline' || state === 'suspended';
    };

    return (
        <PageContentBlock title={'Dashboard'} showFlashKey={'dashboard'} className={'bx-dash-page'}>
            <div className={'bxd'}>
                <BeforeContent />

                <header className={'bxd-header'}>
                    <div className={'bxd-header-copy'}>
                        <p className={'bxd-header-greet'}>
                            {greeting()}, {user.username}
                        </p>
                        <h1>{adminMode ? 'All servers' : 'Servers'}</h1>
                    </div>
                    <div className={'bxd-header-actions'}>
                        <button
                            type={'button'}
                            className={'bxd-btn'}
                            onClick={() => window.dispatchEvent(new CustomEvent('bx:support'))}
                        >
                            <Icon>
                                <circle cx={'12'} cy={'12'} r={'10'} />
                                <path d={'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3'} />
                                <path d={'M12 17h.01'} />
                            </Icon>
                            Support
                        </button>
                        <Link to={'/account'} className={'bxd-btn'}>
                            <Icon>
                                <circle cx={'12'} cy={'8'} r={'4'} />
                                <path d={'M4 21c0-4 3.6-7 8-7s8 3 8 7'} />
                            </Icon>
                            Account
                        </Link>
                    </div>
                </header>

                <div className={'bxd-toolbar'}>
                    {rootAdmin ? (
                        <div className={'bxd-tabs'} role={'tablist'}>
                            <button
                                type={'button'}
                                role={'tab'}
                                aria-selected={!adminMode}
                                className={!adminMode ? 'is-active' : ''}
                                onClick={() => setShowOnlyAdmin(false)}
                            >
                                Your servers
                            </button>
                            <button
                                type={'button'}
                                role={'tab'}
                                aria-selected={adminMode}
                                className={adminMode ? 'is-active' : ''}
                                onClick={() => setShowOnlyAdmin(true)}
                            >
                                Other servers
                            </button>
                        </div>
                    ) : (
                        <h2 className={'bxd-title'}>Your servers</h2>
                    )}

                    <label className={'bxd-search'}>
                        <Icon>
                            <circle cx={'11'} cy={'11'} r={'7'} />
                            <path d={'m20 20-3.5-3.5'} />
                        </Icon>
                        <input
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder={'Search servers by name…'}
                            aria-label={'Search servers'}
                        />
                        {query && (
                            <button type={'button'} onClick={() => setQuery('')} aria-label={'Clear search'}>
                                <Icon>
                                    <path d={'M18 6 6 18'} />
                                    <path d={'m6 6 12 12'} />
                                </Icon>
                            </button>
                        )}
                    </label>

                    <div className={'bxd-filters'} role={'radiogroup'} aria-label={'Status filter'}>
                        {(['all', 'online', 'offline'] as Filter[]).map((value) => (
                            <button
                                key={value}
                                type={'button'}
                                role={'radio'}
                                aria-checked={filter === value}
                                className={`f-${value} ${filter === value ? 'is-active' : ''}`}
                                onClick={() => setFilter(value)}
                            >
                                {value !== 'all' && <i />}
                                {value === 'all' ? 'All' : value === 'online' ? 'Online' : 'Offline'}
                            </button>
                        ))}
                    </div>


                </div>

                {!servers ? (
                    <div className={view === 'grid' ? 'bxd-grid' : 'bxd-list'}>
                        {[0, 1, 2].map((i) => (
                            <div key={i} className={`bxd-skeleton ${view === 'list' ? 'is-row' : ''}`} />
                        ))}
                    </div>
                ) : (
                    <Pagination data={servers} onPageSelect={setPage}>
                        {({ items: pageItems }) => {
                            const shown = pageItems.filter(matchesFilter);

                            if (!shown.length) {
                                return (
                                    <div className={'bxd-empty'}>
                                        <span className={'bxd-empty-icon'}>
                                            <ServerGlyph />
                                        </span>
                                        <h3>
                                            {term
                                                ? `No servers match "${term}"`
                                                : filter !== 'all'
                                                ? `No ${filter} servers on this page`
                                                : adminMode
                                                ? 'There are no other servers to show'
                                                : 'You don’t have any servers yet'}
                                        </h3>
                                        <p>
                                            {term || filter !== 'all'
                                                ? 'Try a different search or filter.'
                                                : 'Once a server is added to your account it will appear here.'}
                                        </p>
                                    </div>
                                );
                            }

                            const { currentPage, perPage, total } = servers.pagination;
                            const from = total ? (currentPage - 1) * perPage + 1 : 0;
                            const to = Math.min(total, (currentPage - 1) * perPage + pageItems.length);

                            return (
                                <>
                                    <div className={view === 'grid' ? 'bxd-grid' : 'bxd-list'}>
                                        {shown.map((server) => (
                                            <ServerCard
                                                key={server.uuid}
                                                server={server}
                                                view={view}
                                                stats={stats[server.uuid]}
                                                onStats={onStats}
                                            />
                                        ))}
                                    </div>
                                    <p className={'bxd-count'}>
                                        Showing <strong>{from}</strong> to <strong>{to}</strong> of <strong>{total}</strong>{' '}
                                        {total === 1 ? 'result' : 'results'}.
                                    </p>
                                </>
                            );
                        }}
                    </Pagination>
                )}

                <AfterContent />
            </div>
        </PageContentBlock>
    );
};
