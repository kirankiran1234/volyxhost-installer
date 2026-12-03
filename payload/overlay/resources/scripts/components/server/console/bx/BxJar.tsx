import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router';
import { format } from 'date-fns';
import { ServerContext } from '@/state/server';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import { Button } from '@/components/elements/button/index';
import { Dialog } from '@/components/elements/dialog';
import Select from '@/components/elements/Select';
import Switch from '@/components/elements/Switch';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import useFlash from '@/plugins/useFlash';
import getTypes, { MinecraftVersionProviderType } from '@/blueprint/extensions/versionchanger/api/getTypes';
import getVersionsForType, {
    MinecraftVersionBuild,
    MinecraftVersionBuilds,
} from '@/blueprint/extensions/versionchanger/api/getVersionsForType';
import getBuildsForVersionForType from '@/blueprint/extensions/versionchanger/api/getBuildsForVersionForType';
import getInstalled from '@/blueprint/extensions/versionchanger/api/getInstalled';
import installVersion from '@/blueprint/extensions/versionchanger/api/installVersion';

// Same data and API as the Version Changer extension ("Minecraft Jar"), laid out for the VolyxHost skin.

type Installed = { build: MinecraftVersionBuild; latest: MinecraftVersionBuild } | null;

const FLASH = 'versionchanger';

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

const BoxIcon = () => (
    <Icon>
        <path d={'M21 8 12 3 3 8v8l9 5 9-5V8Z'} />
        <path d={'m3 8 9 5 9-5'} />
        <path d={'M12 13v8'} />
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
const ExternalIcon = () => (
    <Icon>
        <path d={'M15 3h6v6'} />
        <path d={'M10 14 21 3'} />
        <path d={'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'} />
    </Icon>
);
const CheckIcon = () => (
    <Icon>
        <circle cx={'12'} cy={'12'} r={'10'} />
        <path d={'m8 12 3 3 5-6'} />
    </Icon>
);
const AlertIcon = () => (
    <Icon>
        <path d={'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z'} />
        <path d={'M12 9v4'} />
        <path d={'M12 17h.01'} />
    </Icon>
);
const ArrowIcon = () => (
    <Icon>
        <path d={'M5 12h14'} />
        <path d={'m12 5 7 7-7 7'} />
    </Icon>
);

const buildLabel = (build: MinecraftVersionBuild) =>
    build.buildNumber === 1 ? build.projectVersionId ?? '1' : build.buildNumber.toString();

const versionText = (build: MinecraftVersionBuild) => build.versionId ?? build.projectVersionId ?? '';

const released = (value: string | null) => {
    if (!value) return null;
    const date = new Date(value);

    return isNaN(date.getTime()) ? null : format(date, 'd MMM yyyy');
};

const countLabel = (type: MinecraftVersionProviderType) =>
    type.versions.minecraft > 0
        ? `${type.versions.minecraft.toLocaleString()} Minecraft versions`
        : `${type.versions.project.toLocaleString()} project versions`;

const TypeIcon = ({ type, className }: { type?: MinecraftVersionProviderType | null; className?: string }) => {
    const [failed, setFailed] = useState(false);

    return type && type.icon && !failed ? (
        <img src={type.icon} alt={''} className={`bxj-type-icon ${className || ''}`} onError={() => setFailed(true)} />
    ) : (
        <span className={`bxj-type-icon is-fallback ${className || ''}`}>{(type?.name || '?').slice(0, 1)}</span>
    );
};

export default () => {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const location = useLocation();
    const { clearFlashes, addFlash, clearAndAddHttpError } = useFlash();

    const [types, setTypes] = useState<MinecraftVersionProviderType[]>();
    const [installed, setInstalled] = useState<Installed>();
    const [type, setType] = useState<string>();
    const [typeBuilds, setTypeBuilds] = useState<MinecraftVersionBuilds[]>();
    const [versionBuilds, setVersionBuilds] = useState<MinecraftVersionBuild[]>();
    const [selectedVersion, setSelectedVersion] = useState<MinecraftVersionBuilds>();
    const [selectedBuild, setSelectedBuild] = useState<MinecraftVersionBuild>();
    const [wipe, setWipe] = useState(false);
    const [showSnapshots, setShowSnapshots] = useState(false);
    const [installing, setInstalling] = useState(false);
    const [search, setSearch] = useState('');

    const loadInstalled = () =>
        getInstalled(uuid)
            .then(setInstalled)
            .catch(() => setInstalled(null));

    useEffect(() => {
        clearFlashes(FLASH);
        getTypes(uuid)
            .then(setTypes)
            .catch((error) => {
                setTypes([]);
                clearAndAddHttpError({ key: FLASH, error });
            });
        loadInstalled();
    }, []);

    const installedType = useMemo(
        () => (installed && types ? types.find((t) => t.name.toUpperCase() === installed.build.type) || null : null),
        [types, installed]
    );

    // Start on the software in the URL, or on what the server runs now.
    useEffect(() => {
        if (!types || installed === undefined || type) return;
        const fromUrl = new URLSearchParams(location.search).get('type');
        const start = types.find((t) => t.name === fromUrl)?.name || installedType?.name;
        if (start) setType(start);
    }, [types, installed]);

    useEffect(() => {
        if (!type) return;
        const params = new URLSearchParams(location.search);
        params.set('type', type);
        window.history.replaceState(null, document.title, `${location.pathname}?${params.toString()}`);
    }, [type]);

    useEffect(() => {
        if (!type || !types) return;
        const data = types.find((t) => t.name === type);
        if (!data) return;

        let cancelled = false;
        setSelectedVersion(undefined);
        setSelectedBuild(undefined);
        setTypeBuilds(undefined);
        setSearch('');
        getVersionsForType(uuid, data.name)
            .then((builds) => !cancelled && setTypeBuilds(builds))
            .catch((error) => {
                if (cancelled) return;
                setTypeBuilds([]);
                clearAndAddHttpError({ key: FLASH, error });
            });

        return () => {
            cancelled = true;
        };
    }, [type]);

    useEffect(() => {
        if (!selectedVersion || !type) return;
        setVersionBuilds(undefined);
        setSelectedBuild(selectedVersion.latest);
        setWipe(false);
        getBuildsForVersionForType(uuid, type, selectedVersion.version)
            .then(setVersionBuilds)
            .catch((error) => {
                setSelectedVersion(undefined);
                clearAndAddHttpError({ key: FLASH, error });
            });
    }, [type, selectedVersion]);

    const install = () => {
        if (!selectedBuild || !selectedVersion) return;
        const label = `${type} ${selectedVersion.version}`;
        setInstalling(true);
        clearFlashes(FLASH);
        installVersion(uuid, selectedBuild.id, wipe)
            .then(() => {
                addFlash({ key: FLASH, type: 'success', message: `${label} (build ${buildLabel(selectedBuild)}) was installed.` });
                return loadInstalled();
            })
            .catch((error) => clearAndAddHttpError({ key: FLASH, error }))
            .then(() => {
                setInstalling(false);
                setSelectedVersion(undefined);
                setSelectedBuild(undefined);
            });
    };

    const current = types?.find((t) => t.name === type);
    const hasSnapshots = !!typeBuilds?.some((v) => v.type === 'SNAPSHOT');
    const visible = (typeBuilds || []).filter((v) => {
        if (v.type === 'SNAPSHOT' && !showSnapshots) return false;
        return !search.trim() || v.version.toLowerCase().includes(search.trim().toLowerCase());
    });
    const outdated = !!installed && installed.build.id !== installed.latest.id;
    const isInstalledVersion = (v: MinecraftVersionBuilds) =>
        !!installed &&
        current?.name.toUpperCase() === installed.build.type &&
        (installed.build.versionId ?? installed.build.projectVersionId) === v.version;

    return (
        <ServerContentBlock title={'Minecraft Jar'} showFlashKey={FLASH} className={'bx-jar-page'}>
            <SpinnerOverlay visible={installing} fixed />

            <Dialog
                title={selectedVersion ? `Install ${type} ${selectedVersion.version}` : 'Install'}
                open={!!selectedVersion && !installing}
                onClose={() => setSelectedVersion(undefined)}
            >
                {!versionBuilds || !selectedVersion ? (
                    <div className={'bxj-dialog-loading'}>
                        <span className={'bxj-spin'} />
                        Loading builds…
                    </div>
                ) : (
                    <div className={'bxj-dialog'}>
                        <div className={'bxj-dialog-target'}>
                            <TypeIcon type={current} />
                            <div>
                                <strong>
                                    {type} {selectedVersion.version}
                                </strong>
                                <span>
                                    {versionBuilds.length} {versionBuilds.length === 1 ? 'build' : 'builds'} available
                                    {released(selectedVersion.latest.created)
                                        ? ` · latest ${released(selectedVersion.latest.created)}`
                                        : ''}
                                </span>
                            </div>
                        </div>
                        {versionBuilds.every((b) => b.experimental) && (
                            <p className={'bxj-dialog-warn'}>
                                <AlertIcon />
                                This version is experimental and may have bugs. Make a backup before installing it.
                            </p>
                        )}
                        {type?.toUpperCase() !== 'VANILLA' && (
                            <label className={'bxj-dialog-field'}>
                                <span>Build</span>
                                <Select
                                    value={selectedBuild?.id}
                                    onChange={(e) => setSelectedBuild(versionBuilds.find((b) => b.id === parseInt(e.target.value)))}
                                >
                                    {versionBuilds.map((build) => (
                                        <option key={build.id} value={build.id}>
                                            Build {buildLabel(build)} · {build.experimental ? 'beta' : 'stable'}
                                            {released(build.created) ? ` · ${released(build.created)}` : ''}
                                        </option>
                                    ))}
                                </Select>
                            </label>
                        )}
                        <div className={`bxj-dialog-wipe ${wipe ? 'is-on' : ''}`}>
                            <Switch
                                name={'delete_server_files'}
                                label={'Wipe server files'}
                                description={'Deletes every file on the server before installing. This cannot be undone.'}
                                defaultChecked={wipe}
                                onChange={(e) => setWipe(e.target.checked)}
                                readOnly={installing}
                            />
                        </div>
                    </div>
                )}
                <Dialog.Footer>
                    <Button.Text onClick={() => setSelectedVersion(undefined)} disabled={installing}>
                        Cancel
                    </Button.Text>
                    {wipe ? (
                        <Button.Danger onClick={install} disabled={installing || !selectedBuild}>
                            Wipe &amp; install
                        </Button.Danger>
                    ) : (
                        <Button onClick={install} disabled={installing || !selectedBuild}>
                            Install
                        </Button>
                    )}
                </Dialog.Footer>
            </Dialog>

            <div className={'bxj'}>
                <header className={'bxj-head'}>
                    <span className={'bxj-head-icon'}>
                        <BoxIcon />
                    </span>
                    <div className={'bxj-head-copy'}>
                        <h1>Minecraft Jar</h1>
                        <p>Switch your server software and Minecraft version in a few clicks.</p>
                    </div>
                </header>

                {installed && (
                    <section className={`bxj-current ${outdated ? 'is-outdated' : ''}`}>
                        <TypeIcon type={installedType} className={'is-large'} />
                        <div className={'bxj-current-copy'}>
                            <span className={'bxj-current-label'}>Currently installed</span>
                            <h2>
                                {installedType?.name || installed.build.type} {versionText(installed.build)}
                            </h2>
                            <p>
                                Build {buildLabel(installed.build)}
                                {released(installed.build.created) ? ` · released ${released(installed.build.created)}` : ''}
                            </p>
                        </div>
                        {outdated ? (
                            <span className={'bxj-pill is-warn'}>
                                <AlertIcon />
                                Update available: build {buildLabel(installed.latest)}
                            </span>
                        ) : (
                            <span className={'bxj-pill is-ok'}>
                                <CheckIcon />
                                Up to date
                            </span>
                        )}
                        {installedType && type !== installedType.name && (
                            <button type={'button'} className={'bxj-btn'} onClick={() => setType(installedType.name)}>
                                Show versions
                                <ArrowIcon />
                            </button>
                        )}
                    </section>
                )}

                <div className={'bxj-layout'}>
                    <aside className={'bxj-types'}>
                        <h2>Server software</h2>
                        {!types ? (
                            <div className={'bxj-type-skeletons'}>
                                {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                                    <div key={i} className={'bxj-skeleton is-type'} />
                                ))}
                            </div>
                        ) : (
                            <nav>
                                {types.map((item) => (
                                    <button
                                        key={item.name}
                                        type={'button'}
                                        className={type === item.name ? 'is-active' : ''}
                                        aria-pressed={type === item.name}
                                        onClick={() => setType(item.name)}
                                    >
                                        <TypeIcon type={item} />
                                        <span className={'bxj-type-copy'}>
                                            <strong>{item.name}</strong>
                                            <small>{countLabel(item)}</small>
                                        </span>
                                        {installedType?.name === item.name ? (
                                            <span className={'bxj-tag is-installed'}>Installed</span>
                                        ) : item.experimental ? (
                                            <span className={'bxj-tag is-beta'}>Beta</span>
                                        ) : item.deprecated ? (
                                            <span className={'bxj-tag is-old'}>Old</span>
                                        ) : null}
                                    </button>
                                ))}
                            </nav>
                        )}
                    </aside>

                    <section className={'bxj-main'}>
                        {!current ? (
                            <div className={'bxj-empty'}>
                                <span className={'bxj-empty-icon'}>
                                    <BoxIcon />
                                </span>
                                <h3>Pick your server software</h3>
                                <p>Choose Paper, Purpur, Fabric or any other option on the left to see its versions.</p>
                            </div>
                        ) : (
                            <>
                                <div className={'bxj-type-head'}>
                                    <TypeIcon type={current} className={'is-large'} />
                                    <div className={'bxj-type-head-copy'}>
                                        <h2>
                                            {current.name}
                                            {current.experimental && <span className={'bxj-tag is-beta'}>Beta</span>}
                                            {current.deprecated && <span className={'bxj-tag is-old'}>Deprecated</span>}
                                        </h2>
                                        <p>{current.description}</p>
                                    </div>
                                    {current.homepage && (
                                        <a className={'bxj-btn'} href={current.homepage} target={'_blank'} rel={'noreferrer'}>
                                            Website
                                            <ExternalIcon />
                                        </a>
                                    )}
                                </div>

                                <div className={'bxj-toolbar'}>
                                    <label className={'bxj-search'}>
                                        <SearchIcon />
                                        <input
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                            placeholder={`Search ${current.name} versions…`}
                                            aria-label={'Search versions'}
                                        />
                                        {search && (
                                            <button type={'button'} onClick={() => setSearch('')} aria-label={'Clear search'}>
                                                <CloseIcon />
                                            </button>
                                        )}
                                    </label>
                                    {hasSnapshots && (
                                        <button
                                            type={'button'}
                                            className={`bxj-toggle ${showSnapshots ? 'is-on' : ''}`}
                                            aria-pressed={showSnapshots}
                                            onClick={() => setShowSnapshots((v) => !v)}
                                        >
                                            <i />
                                            Snapshots
                                        </button>
                                    )}
                                    <span className={'bxj-count'}>
                                        {typeBuilds
                                            ? `${visible.length.toLocaleString()} ${visible.length === 1 ? 'version' : 'versions'}`
                                            : 'Loading…'}
                                    </span>
                                </div>

                                <div className={'bxj-results'}>
                                    {!typeBuilds ? (
                                        <div className={'bxj-grid'}>
                                            {Array.from({ length: 12 }).map((_, i) => (
                                                <div key={i} className={'bxj-skeleton'} />
                                            ))}
                                        </div>
                                    ) : visible.length ? (
                                        <div className={'bxj-grid'}>
                                            {visible.map((version, index) => {
                                                const here = isInstalledVersion(version);
                                                const date = released(version.latest.created);

                                                return (
                                                    <button
                                                        key={version.version}
                                                        type={'button'}
                                                        className={`bxj-version ${here ? 'is-installed' : ''}`}
                                                        onClick={() => setSelectedVersion(version)}
                                                        title={`Install ${current.name} ${version.version}`}
                                                    >
                                                        <span className={'bxj-version-top'}>
                                                            <strong>{version.version}</strong>
                                                            {here ? (
                                                                <span className={'bxj-tag is-installed'}>Installed</span>
                                                            ) : index === 0 && !search ? (
                                                                <span className={'bxj-tag is-latest'}>Latest</span>
                                                            ) : version.type === 'SNAPSHOT' ? (
                                                                <span className={'bxj-tag is-beta'}>Snapshot</span>
                                                            ) : version.latest.experimental ? (
                                                                <span className={'bxj-tag is-beta'}>Beta</span>
                                                            ) : null}
                                                        </span>
                                                        <span className={'bxj-version-meta'}>
                                                            {version.builds.toLocaleString()} {version.builds === 1 ? 'build' : 'builds'}
                                                            {date ? <em>· {date}</em> : null}
                                                        </span>
                                                        <span className={'bxj-version-cta'}>
                                                            Install
                                                            <ArrowIcon />
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className={'bxj-empty is-small'}>
                                            <h3>No versions found</h3>
                                            <p>{search ? `Nothing matches "${search}".` : 'This software has no versions to show.'}</p>
                                        </div>
                                    )}
                                </div>
                            </>
                        )}
                    </section>
                </div>
            </div>
        </ServerContentBlock>
    );
};
