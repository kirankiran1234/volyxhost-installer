import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router';
import { Link } from 'react-router-dom';
import useSWR from 'swr';
import { formatDistanceToNow } from 'date-fns';
import http, { getPaginationSet, PaginatedResult } from '@/api/http';
import loadDirectory, { FileObject } from '@/api/server/files/loadDirectory';
import deleteFiles from '@/api/server/files/deleteFiles';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import { Dialog } from '@/components/elements/dialog';
import Select from '@/components/elements/Select';
import Label from '@/components/elements/Label';
import useFlash from '@/plugins/useFlash';
import { ServerContext } from '@/state/server';
import { bytesToString } from '@/lib/formatters';

// Same data and API as the Minecraft Plugin Manager extension, laid out for the VolyxHost skin.

type Provider = 'curseforge' | 'modrinth' | 'hangar' | 'spigotmc' | 'polymart';
type Source = 'installed' | 'all' | Provider;

interface Plugin {
    id: string;
    name: string;
    short_description: string;
    url: string;
    icon_url: string | null;
    external_url: string | null;
    game_versions?: string[];
}

interface PluginVersion {
    id: string;
    name: string;
    game_versions: string[];
    download_url: string;
}

const API = '/api/client/extensions/minecraftpluginmanager/servers';

const CATEGORIES = [
    { id: 'adventure', label: 'Adventure' },
    { id: 'cursed', label: 'Cursed' },
    { id: 'decoration', label: 'Decoration' },
    { id: 'economy', label: 'Economy' },
    { id: 'food', label: 'Food' },
    { id: 'game-mechanics', label: 'Game mechanics' },
    { id: 'library', label: 'Library' },
    { id: 'magic', label: 'Magic' },
    { id: 'management', label: 'Management' },
    { id: 'minigame', label: 'Minigame' },
    { id: 'mobs', label: 'Mobs' },
    { id: 'optimization', label: 'Optimization' },
    { id: 'social', label: 'Social' },
    { id: 'storage', label: 'Storage' },
    { id: 'technology', label: 'Technology' },
    { id: 'transportation', label: 'Transportation' },
    { id: 'utility', label: 'Utility' },
    { id: 'worldgen', label: 'Worldgen' },
];

const SOURCES: { id: Source; name: string; hint: string }[] = [
    { id: 'installed', name: 'Installed', hint: 'Plugins in /plugins' },
    { id: 'all', name: 'All plugins', hint: 'Everything on Modrinth' },
    { id: 'modrinth', name: 'Modrinth', hint: 'Open-source plugins' },
    { id: 'curseforge', name: 'CurseForge', hint: 'Bukkit & Spigot plugins' },
    { id: 'hangar', name: 'Hangar', hint: 'PaperMC plugin repository' },
    { id: 'spigotmc', name: 'SpigotMC', hint: 'Classic Spigot resources' },
    { id: 'polymart', name: 'Polymart', hint: 'Free & premium plugins' },
];

const PROVIDER_LABEL: Record<Provider, string> = {
    modrinth: 'Modrinth',
    curseforge: 'CurseForge',
    hangar: 'Hangar',
    spigotmc: 'SpigotMC',
    polymart: 'Polymart',
};

const providerOf = (source: Source): Provider => (source === 'installed' || source === 'all' ? 'modrinth' : source);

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

const PuzzleIcon = () => (
    <Icon>
        <path
            d={
                'M19.4 13a1.6 1.6 0 0 0 1.6-1.6V9a1 1 0 0 0-1-1h-3V5a2 2 0 1 0-4 0v3H9a1 1 0 0 0-1 1v3H5a2 2 0 1 0 0 4h3v3a1 1 0 0 0 1 1h3v-1a2 2 0 1 1 4 0v1h3a1 1 0 0 0 1-1v-3h-.6a2 2 0 1 1 0-4Z'
            }
        />
    </Icon>
);
const SearchIcon = () => (
    <Icon>
        <circle cx={'11'} cy={'11'} r={'7'} />
        <path d={'m20 20-3.5-3.5'} />
    </Icon>
);
const CloseIcon = () => (
    <Icon>
        <path d={'M18 6 6 18'} />
        <path d={'m6 6 12 12'} />
    </Icon>
);
const DownloadIcon = () => (
    <Icon>
        <path d={'M12 3v12'} />
        <path d={'m7 10 5 5 5-5'} />
        <path d={'M5 21h14'} />
    </Icon>
);
const ExternalIcon = () => (
    <Icon>
        <path d={'M15 3h6v6'} />
        <path d={'M10 14 21 3'} />
        <path d={'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'} />
    </Icon>
);
const TrashIcon = () => (
    <Icon>
        <path d={'M3 6h18'} />
        <path d={'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'} />
        <path d={'M19 6 18 20a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6'} />
    </Icon>
);
const FolderIcon = () => (
    <Icon>
        <path d={'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z'} />
    </Icon>
);
const CheckIcon = () => (
    <Icon>
        <circle cx={'12'} cy={'12'} r={'10'} />
        <path d={'m8 12 3 3 5-6'} />
    </Icon>
);
const ChevronIcon = () => (
    <Icon>
        <path d={'m6 9 6 6 6-6'} />
    </Icon>
);

const SourceMark = ({ id }: { id: Source }) => (
    <span className={`bxp-mark is-${id}`} aria-hidden={'true'}>
        {id === 'installed' ? <CheckIcon /> : id === 'all' ? <PuzzleIcon /> : PROVIDER_LABEL[id].slice(0, 1)}
    </span>
);

/* ------------------------------------------------------------------ card */

const PluginCard = ({
    provider,
    plugin,
    minecraftVersion,
}: {
    provider: Provider;
    plugin: Plugin;
    minecraftVersion: string;
}) => {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { clearFlashes, addFlash, clearAndAddHttpError } = useFlash();
    const [open, setOpen] = useState(false);
    const [versions, setVersions] = useState<PluginVersion[]>([]);
    const [selected, setSelected] = useState<string | null>(null);
    const [failedIcon, setFailedIcon] = useState(false);

    const versionBadge =
        minecraftVersion ||
        (plugin.game_versions && plugin.game_versions.length ? plugin.game_versions[plugin.game_versions.length - 1] : '');

    useEffect(() => {
        if (!open || versions.length) return;
        http.get(`${API}/${uuid}/minecraft-plugins/versions`, { params: { provider, pluginId: plugin.id } })
            .then(({ data }) => {
                setVersions(data);
                setSelected(data[0]?.id ?? null);
            })
            .catch((error) => {
                clearAndAddHttpError({ error, key: 'minecraft-plugins' });
                setOpen(false);
            });
    }, [open]);

    const install = () => {
        http.post(`${API}/${uuid}/minecraft-plugins/install`, { provider, pluginId: plugin.id, versionId: selected })
            .then(() => {
                clearFlashes();
                addFlash({
                    key: 'minecraft-plugins',
                    type: 'success',
                    message: `Plugin "${plugin.name}" successfully installed in /home/container/plugins.`,
                });
            })
            .catch((error) => clearAndAddHttpError({ error, key: 'minecraft-plugins' }));
        setOpen(false);
    };

    return (
        <>
            <Dialog.Confirm
                title={'Install plugin'}
                confirm={'Install plugin'}
                open={open}
                onClose={() => setOpen(false)}
                onConfirmed={install}
            >
                <p>
                    Install &quot;{plugin.name}&quot; from {PROVIDER_LABEL[provider]}. Choose the plugin version below.
                </p>
                <Label className={'mt-3'} htmlFor={'plugin_version_id'}>
                    Plugin version
                </Label>
                <Select name={'plugin_version_id'} onChange={(event) => setSelected(event.target.value)}>
                    {versions.map((version) => (
                        <option key={version.id} value={version.id}>
                            {version.name}
                        </option>
                    ))}
                </Select>
            </Dialog.Confirm>

            <article className={'bxp-card'}>
                <div className={'bxp-card-top'}>
                    {plugin.icon_url && !failedIcon ? (
                        <img src={plugin.icon_url} alt={''} className={'bxp-icon'} loading={'lazy'} onError={() => setFailedIcon(true)} />
                    ) : (
                        <span className={'bxp-icon is-fallback'}>{plugin.name.slice(0, 1).toUpperCase()}</span>
                    )}
                    <div className={'bxp-card-copy'}>
                        <h3 title={plugin.name}>
                            {plugin.url ? (
                                <a href={plugin.url} target={'_blank'} rel={'noreferrer'}>
                                    {plugin.name}
                                </a>
                            ) : (
                                plugin.name
                            )}
                        </h3>
                        <p title={plugin.short_description}>{plugin.short_description || 'No description provided.'}</p>
                    </div>
                </div>
                <div className={'bxp-card-foot'}>
                    <div className={'bxp-tags'}>
                        <span className={`bxp-tag is-${provider}`}>{PROVIDER_LABEL[provider]}</span>
                        {versionBadge ? <span className={'bxp-tag is-version'}>MC {versionBadge}</span> : null}
                    </div>
                    <div className={'bxp-card-actions'}>
                        {plugin.url && (
                            <a
                                className={'bxp-btn is-icon'}
                                href={plugin.url}
                                target={'_blank'}
                                rel={'noreferrer'}
                                title={'View plugin page'}
                                aria-label={`View ${plugin.name}`}
                            >
                                <ExternalIcon />
                            </a>
                        )}
                        {plugin.external_url ? (
                            <a className={'bxp-btn is-primary'} href={plugin.external_url} target={'_blank'} rel={'noreferrer'}>
                                <ExternalIcon />
                                Get plugin
                            </a>
                        ) : (
                            <button type={'button'} className={'bxp-btn is-primary'} onClick={() => setOpen(true)}>
                                <DownloadIcon />
                                Install
                            </button>
                        )}
                    </div>
                </div>
            </article>
        </>
    );
};

const InstalledCard = ({ file, onRemoved }: { file: FileObject; onRemoved: () => void }) => {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { addFlash, clearAndAddHttpError } = useFlash();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);

    const remove = () => {
        setBusy(true);
        deleteFiles(uuid, '/plugins', [file.name])
            .then(() => {
                addFlash({ key: 'minecraft-plugins', type: 'success', message: `Removed ${file.name}.` });
                onRemoved();
            })
            .catch((error) => clearAndAddHttpError({ error, key: 'minecraft-plugins' }))
            .then(() => {
                setBusy(false);
                setOpen(false);
            });
    };

    return (
        <>
            <Dialog.Confirm title={'Remove plugin'} confirm={'Remove'} open={open} onClose={() => setOpen(false)} onConfirmed={remove}>
                Remove {file.name} from /plugins? This cannot be undone.
            </Dialog.Confirm>
            <article className={'bxp-card is-installed'}>
                <div className={'bxp-card-top'}>
                    <span className={'bxp-icon is-jar'}>
                        <PuzzleIcon />
                    </span>
                    <div className={'bxp-card-copy'}>
                        <h3 title={file.name}>{file.name.replace(/\.jar$/i, '')}</h3>
                        <p>
                            {bytesToString(file.size)}
                            <span className={'bxp-dot'}>·</span>
                            Updated {formatDistanceToNow(file.modifiedAt, { addSuffix: true })}
                        </p>
                    </div>
                </div>
                <div className={'bxp-card-foot'}>
                    <div className={'bxp-tags'}>
                        <span className={'bxp-tag is-installed'}>
                            <i />
                            Installed
                        </span>
                        <span className={'bxp-tag is-version'}>.jar</span>
                    </div>
                    <div className={'bxp-card-actions'}>
                        <button type={'button'} className={'bxp-btn is-danger'} disabled={busy} onClick={() => setOpen(true)}>
                            <TrashIcon />
                            Remove
                        </button>
                    </div>
                </div>
            </article>
        </>
    );
};

const ArrowIcon = ({ back }: { back?: boolean }) => (
    <Icon>
        <path d={back ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />
    </Icon>
);

// Page buttons: first, last, and two either side of the current page.
const Pager = ({ current, total, onPage }: { current: number; total: number; onPage: (page: number) => void }) => {
    if (total <= 1) return null;
    const pages: (number | 'gap')[] = [];
    for (let i = 1; i <= total; i++) {
        if (i === 1 || i === total || Math.abs(i - current) <= 2) pages.push(i);
        else if (pages[pages.length - 1] !== 'gap') pages.push('gap');
    }

    return (
        <nav className={'bxp-pager'} aria-label={'Pages'}>
            <button type={'button'} disabled={current <= 1} onClick={() => onPage(current - 1)} aria-label={'Previous page'}>
                <ArrowIcon back />
                <span>Prev</span>
            </button>
            {pages.map((page, index) =>
                page === 'gap' ? (
                    <span key={`gap-${index}`} className={'bxp-pager-gap'}>
                        …
                    </span>
                ) : (
                    <button
                        key={page}
                        type={'button'}
                        className={page === current ? 'is-current' : ''}
                        aria-current={page === current ? 'page' : undefined}
                        onClick={() => onPage(page)}
                    >
                        {page.toLocaleString()}
                    </button>
                )
            )}
            <button type={'button'} disabled={current >= total} onClick={() => onPage(current + 1)} aria-label={'Next page'}>
                <span>Next</span>
                <ArrowIcon />
            </button>
        </nav>
    );
};

const Skeletons = () => (
    <div className={'bxp-grid'}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className={'bxp-skeleton'} />
        ))}
    </div>
);

const Empty = ({ title, text }: { title: string; text: string }) => (
    <div className={'bxp-empty'}>
        <span className={'bxp-empty-icon'}>
            <PuzzleIcon />
        </span>
        <h3>{title}</h3>
        <p>{text}</p>
    </div>
);

/* ------------------------------------------------------------------ page */

export default () => {
    const { search } = useLocation();
    const params = new URLSearchParams(search);
    const paramProvider = params.get('provider') as Provider | null;
    const defaultSource = (params.get('loader') as Source) || paramProvider || 'modrinth';
    const defaultQuery = params.get('query') || '';
    const defaultPage = Number(params.get('page') || 1);

    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const shortUuid = ServerContext.useStoreState((state) => state.server.data!.id);
    const [source, setSource] = useState<Source>(SOURCES.some((s) => s.id === defaultSource) ? defaultSource : 'modrinth');
    const [searchInput, setSearchInput] = useState(defaultQuery);
    const [searchQuery, setSearchQuery] = useState(defaultQuery);
    const [pageSize] = useState(Number(params.get('pageSize')) || 50);
    const [minecraftVersion, setMinecraftVersion] = useState(params.get('minecraftVersion') || '');
    const [category, setCategory] = useState(params.get('category') || '');
    const [minecraftVersions, setMinecraftVersions] = useState<string[]>([]);
    const [page, setPage] = useState(!isNaN(defaultPage) && defaultPage > 0 ? defaultPage : 1);

    const provider = providerOf(source);
    const isInstalled = source === 'installed';
    const { clearFlashes, clearAndAddHttpError } = useFlash();

    const { data: isLinkedToPolymart, mutate: mutateLink } = useSWR<boolean>(
        source === 'polymart' ? 'minecraft-plugins-is-linked-to-polymart' : null,
        async () => (await http.get(`${API}/${uuid}/minecraft-plugins/is-linked`)).data
    );

    const { data: plugins, error, isValidating } = useSWR<PaginatedResult<Plugin>>(
        isInstalled ? null : ['minecraft-plugins', provider, searchQuery, pageSize, page, isLinkedToPolymart, minecraftVersion, category],
        async () => {
            const { data } = await http.get(`${API}/${uuid}/minecraft-plugins`, {
                params: {
                    provider,
                    search_query: searchQuery,
                    page_size: pageSize,
                    page,
                    minecraft_version: minecraftVersion,
                    category: provider === 'modrinth' ? category : '',
                },
            });

            return { items: data.data || [], pagination: getPaginationSet(data.meta.pagination) };
        }
    );

    // The /plugins listing also feeds the "Installed" count, so it loads on every tab.
    const { data: installedFiles, error: installedError, mutate: mutateInstalled } = useSWR<FileObject[]>(
        ['minecraft-plugins-installed', uuid],
        () => loadDirectory(uuid, '/plugins'),
        { revalidateOnFocus: false }
    );

    const jars = useMemo(
        () =>
            (installedFiles || [])
                .filter((file) => file.isFile && /\.jar$/i.test(file.name))
                .sort((a, b) => a.name.localeCompare(b.name)),
        [installedFiles]
    );
    const installedShown = useMemo(() => {
        const q = searchInput.trim().toLowerCase();

        return q ? jars.filter((file) => file.name.toLowerCase().includes(q)) : jars;
    }, [jars, searchInput]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setSearchQuery(searchInput);
            setPage(1);
        }, 400);

        return () => clearTimeout(timer);
    }, [searchInput]);

    useEffect(() => {
        http.get('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json', {
            withCredentials: false,
            transformRequest: [
                function (data, headers) {
                    // @ts-ignore
                    delete headers['X-Requested-With'];
                    return data;
                },
            ],
        })
            .then(({ data }) =>
                setMinecraftVersions(
                    data.versions
                        .filter((v: { id: string; type: string }) => v.type === 'release')
                        .map((v: { id: string; type: string }) => v.id)
                )
            )
            .catch(() => undefined);
    }, []);

    useEffect(() => {
        const next = new URLSearchParams();
        if (source !== 'modrinth') next.set('loader', source);
        if (provider !== 'modrinth' && !isInstalled) next.set('provider', provider);
        if (searchQuery) next.set('query', searchQuery);
        if (pageSize !== 50) next.set('pageSize', pageSize.toString());
        if (minecraftVersion) next.set('minecraftVersion', minecraftVersion);
        if (category) next.set('category', category);
        if (page > 1) next.set('page', page.toString());

        window.history.replaceState(
            null,
            document.title,
            `/server/${shortUuid}/minecraft-plugins${next.toString() ? `?${next.toString()}` : ''}`
        );
    }, [source, provider, searchQuery, pageSize, page, minecraftVersion, category, isInstalled, shortUuid]);

    useEffect(() => {
        if (plugins && plugins.pagination.currentPage > 1 && !plugins.items.length) setPage(1);
    }, [plugins?.pagination.currentPage]);

    useEffect(() => {
        const failure = isInstalled ? installedError : error;
        if (!failure) {
            clearFlashes('minecraft-plugins');
            return;
        }
        clearAndAddHttpError({ error: failure, key: 'minecraft-plugins' });
    }, [error, installedError, isInstalled]);

    const goToPage = (next: number) => {
        setPage(next);
        document.querySelector('.bxp-main')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const pickSource = (id: Source) => {
        setSource(id);
        setPage(1);
    };

    const linkPolymart = async () => {
        const { data: redirectUrl } = await http.post(`${API}/${uuid}/minecraft-plugins/link`);
        window.location = redirectUrl;
    };

    const unlinkPolymart = async () => {
        await http.post(`${API}/${uuid}/minecraft-plugins/disconnect`);
        mutateLink();
    };

    const current = SOURCES.find((item) => item.id === source)!;
    const total = plugins?.pagination.total ?? 0;
    const from = plugins && total ? (plugins.pagination.currentPage - 1) * plugins.pagination.perPage + 1 : 0;
    const to = plugins ? Math.min(total, from + plugins.items.length - 1) : 0;

    return (
        <ServerContentBlock title={'Plugins'} showFlashKey={'minecraft-plugins'} className={'bx-plugins-page'}>
            <div className={'bxp'}>
                <header className={'bxp-head'}>
                    <span className={'bxp-head-icon'}>
                        <PuzzleIcon />
                    </span>
                    <div className={'bxp-head-copy'}>
                        <h1>Plugins</h1>
                        <p>Find, install and manage plugins for this server from five sources.</p>
                    </div>
                    <div className={'bxp-head-actions'}>
                        <span className={'bxp-stat'}>
                            <strong>{installedFiles ? jars.length : '—'}</strong> installed
                        </span>
                        <Link to={`/server/${shortUuid}/files#/plugins`} className={'bxp-btn'}>
                            <FolderIcon />
                            Open /plugins
                        </Link>
                    </div>
                </header>

                <div className={'bxp-layout'}>
                    <aside className={'bxp-sources'}>
                        <h2>Sources</h2>
                        <nav>
                            {SOURCES.map((item, index) => (
                                <React.Fragment key={item.id}>
                                    {index === 2 && <span className={'bxp-sources-sep'}>Repositories</span>}
                                    <button
                                        type={'button'}
                                        className={source === item.id ? 'is-active' : ''}
                                        aria-pressed={source === item.id}
                                        onClick={() => pickSource(item.id)}
                                    >
                                        <SourceMark id={item.id} />
                                        <span className={'bxp-source-copy'}>
                                            <strong>{item.name}</strong>
                                            <small>{item.hint}</small>
                                        </span>
                                        {item.id === 'installed' && installedFiles ? (
                                            <span className={'bxp-count'}>{jars.length}</span>
                                        ) : null}
                                    </button>
                                </React.Fragment>
                            ))}
                        </nav>
                        {source === 'polymart' && isLinkedToPolymart != null && (
                            <div className={'bxp-polymart'}>
                                <p>
                                    {isLinkedToPolymart
                                        ? 'Your Polymart account is linked, so purchased plugins can be installed.'
                                        : 'Link your Polymart account to install plugins you have bought.'}
                                </p>
                                <button
                                    type={'button'}
                                    className={`bxp-btn ${isLinkedToPolymart ? '' : 'is-primary'}`}
                                    onClick={isLinkedToPolymart ? unlinkPolymart : linkPolymart}
                                >
                                    {isLinkedToPolymart ? 'Unlink Polymart' : 'Link Polymart'}
                                </button>
                            </div>
                        )}
                    </aside>

                    <section className={'bxp-main'}>
                        <div className={'bxp-toolbar'}>
                            <label className={'bxp-search'}>
                                <SearchIcon />
                                <input
                                    value={searchInput}
                                    onChange={(event) => setSearchInput(event.target.value)}
                                    placeholder={isInstalled ? 'Search installed plugins…' : `Search ${current.name}…`}
                                    aria-label={'Search plugins'}
                                />
                                {searchInput && (
                                    <button type={'button'} onClick={() => setSearchInput('')} aria-label={'Clear search'}>
                                        <CloseIcon />
                                    </button>
                                )}
                            </label>
                            {!isInstalled && provider === 'modrinth' && (
                                <label className={'bxp-select'}>
                                    <span>Category</span>
                                    <select
                                        value={category}
                                        onChange={(event) => {
                                            setCategory(event.target.value);
                                            setPage(1);
                                        }}
                                    >
                                        <option value={''}>All</option>
                                        {CATEGORIES.map((item) => (
                                            <option key={item.id} value={item.id}>
                                                {item.label}
                                            </option>
                                        ))}
                                    </select>
                                    <ChevronIcon />
                                </label>
                            )}
                            {!isInstalled && (
                                <label className={'bxp-select'}>
                                    <span>Version</span>
                                    <select
                                        value={minecraftVersion}
                                        onChange={(event) => {
                                            setMinecraftVersion(event.target.value);
                                            setPage(1);
                                        }}
                                    >
                                        <option value={''}>Any</option>
                                        {minecraftVersions.map((version) => (
                                            <option key={version} value={version}>
                                                {version}
                                            </option>
                                        ))}
                                    </select>
                                    <ChevronIcon />
                                </label>
                            )}
                        </div>

                        <div className={'bxp-summary'}>
                            <span className={'bxp-summary-source'}>
                                <SourceMark id={source} />
                                {current.name}
                            </span>
                            <span className={'bxp-summary-count'}>
                                {isInstalled
                                    ? installedFiles
                                        ? `${installedShown.length} of ${jars.length} plugin${jars.length === 1 ? '' : 's'}`
                                        : 'Loading…'
                                    : plugins
                                    ? total
                                        ? `Showing ${from.toLocaleString()}–${to.toLocaleString()} of ${total.toLocaleString()}`
                                        : 'No results'
                                    : 'Loading…'}
                            </span>
                            {!isInstalled && isValidating && plugins && <span className={'bxp-busy'} />}
                        </div>

                        <div className={'bxp-results'}>
                            {isInstalled ? (
                                !installedFiles ? (
                                    installedError ? (
                                        <Empty title={'No /plugins folder yet'} text={'Install a plugin and the folder will be created for you.'} />
                                    ) : (
                                        <Skeletons />
                                    )
                                ) : installedShown.length ? (
                                    <div className={'bxp-grid'}>
                                        {installedShown.map((file) => (
                                            <InstalledCard key={file.key} file={file} onRemoved={() => mutateInstalled()} />
                                        ))}
                                    </div>
                                ) : (
                                    <Empty
                                        title={searchInput ? `No installed plugins match "${searchInput}"` : 'No plugins installed'}
                                        text={searchInput ? 'Try a different name.' : 'Pick a source on the left to browse and install plugins.'}
                                    />
                                )
                            ) : !error && plugins ? (
                                plugins.items.length ? (
                                    <>
                                        <div className={'bxp-grid'}>
                                            {plugins.items.map((plugin) => (
                                                <PluginCard
                                                    key={`${page}-${plugin.id}`}
                                                    provider={provider}
                                                    plugin={plugin}
                                                    minecraftVersion={minecraftVersion}
                                                />
                                            ))}
                                        </div>
                                        <Pager
                                            current={plugins.pagination.currentPage}
                                            total={plugins.pagination.totalPages}
                                            onPage={goToPage}
                                        />
                                    </>
                                ) : (
                                    <Empty title={'No plugins found'} text={'Try another search, category or Minecraft version.'} />
                                )
                            ) : error ? (
                                <Empty title={'Could not load plugins'} text={`${current.name} did not respond. Try again in a moment.`} />
                            ) : (
                                <Skeletons />
                            )}
                        </div>
                    </section>
                </div>
            </div>
        </ServerContentBlock>
    );
};
