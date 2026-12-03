import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import Can from '@/components/elements/Can';
import Tooltip from '@/components/elements/tooltip/Tooltip';
import { Dialog } from '@/components/elements/dialog';
import { ServerContext } from '@/state/server';
import saveFileContents from '@/api/server/files/saveFileContents';
import { httpErrorToHuman } from '@/api/http';
import useFlash from '@/plugins/useFlash';
import { usePermissions } from '@/plugins/usePermissions';
import useWebsocketEvent from '@/plugins/useWebsocketEvent';
import { SocketEvent } from '@/components/server/events';
import McStyles from './McStyles';
import { isBxSkin } from '@/components/server/console/bx/skin';
import BxToolHead from '@/components/server/console/bx/BxToolHead';
import { restartServer } from './serverFiles';
import {
    analyse,
    applyChanges,
    Change,
    detectSoftware,
    FileContents,
    FileKey,
    FILES,
    filesFor,
    Profile,
    Software,
    SOFTWARE_LABEL,
} from './optimizer';
import {
    Backup,
    createBackup,
    getPerformance,
    latestBackup,
    listNames,
    PerformanceState,
    readOptional,
    restoreBackup,
    sendCommand,
    setJvmFlags,
} from './performanceApi';

const FLASH = 'performance';
const JVM_ID = 'jvm';
const PROFILE_SECONDS = 30;

const GROUP_LABEL: Record<FileKey | 'startup', string> = {
    startup: 'startup command',
    properties: 'server.properties',
    spigot: 'spigot.yml',
    bukkit: 'bukkit.yml',
    paperWorld: 'config/paper-world-defaults.yml',
};

const GROUP_ORDER: (FileKey | 'startup')[] = ['startup', 'properties', 'spigot', 'bukkit', 'paperWorld'];

const formatMemory = (mb: number) => (mb <= 0 ? 'Unlimited' : mb >= 1024 ? `${+(mb / 1024).toFixed(1)} GB` : `${mb} MB`);

const formatDate = (iso: string) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime())
        ? iso
        : date.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

type ProfilerState =
    | { state: 'idle' }
    | { state: 'running'; started: number }
    | { state: 'done'; url: string }
    | { state: 'error'; message: string };

interface Row extends Change {
    group: FileKey | 'startup';
}

export default () => {
    const id = ServerContext.useStoreState((state) => state.server.data!.id);
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const memoryLimit = ServerContext.useStoreState((state) => state.server.data!.limits.memory);
    const status = ServerContext.useStoreState((state) => state.status.value);
    const [canWrite, canStartup, canConsole] = usePermissions(['file.update', 'startup.update', 'control.console']);
    const { addError, addFlash, clearFlashes } = useFlash();

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [software, setSoftware] = useState<Software>('unknown');
    const [files, setFiles] = useState<FileContents>({});
    const [perf, setPerf] = useState<PerformanceState | null>(null);
    const [backup, setBackup] = useState<Backup | null>(null);
    const [profile, setProfile] = useState<Profile>('balanced');
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [dialog, setDialog] = useState<'' | 'apply' | 'revert' | 'restart'>('');
    const [profiler, setProfiler] = useState<ProfilerState>({ state: 'idle' });
    const [now, setNow] = useState(Date.now());
    const profilerRef = useRef(profiler);
    profilerRef.current = profiler;

    const memory = perf?.memory ?? memoryLimit;

    const load = useCallback(async () => {
        setLoading(true);
        clearFlashes(FLASH);
        try {
            const [root, config] = await Promise.all([listNames(uuid, '/'), listNames(uuid, '/config')]);
            const detected = detectSoftware(root, config);
            const contents: FileContents = {};
            await Promise.all(
                filesFor(detected).map(async (key) => {
                    const text = await readOptional(uuid, FILES[key]);
                    if (text !== undefined) contents[key] = text;
                })
            );
            const [state, last] = await Promise.all([
                getPerformance(uuid).catch(() => null),
                latestBackup(uuid),
            ]);
            setSoftware(detected);
            setFiles(contents);
            setPerf(state);
            setBackup(last);
        } catch (error) {
            addError({ key: FLASH, message: httpErrorToHuman(error as any) });
        }
        setLoading(false);
    }, [uuid]);

    useEffect(() => {
        load();
    }, [load]);

    const analysis = useMemo(() => analyse(files, profile, memory), [files, profile, memory]);
    const jvmAvailable = !!perf && perf.java && !perf.optimized && !perf.customFlags && canStartup;
    const jvmOptimal = !!perf && (perf.optimized || perf.customFlags);

    const rows: Row[] = useMemo(() => {
        const list: Row[] = analysis.changes.map((change) => ({ ...change, group: change.file }));
        if (jvmAvailable) {
            list.unshift({
                id: JVM_ID,
                label: "Aikar's JVM flags",
                file: 'properties',
                group: 'startup',
                category: 'Entities',
                gameplay: false,
                current: 'Default',
                target: `G1GC, ${memory > 0 && memory < 12288 ? 'standard' : 'large heap'} profile`,
            });
        }
        return list;
    }, [analysis, jvmAvailable, memory]);

    // Pre-select everything that does not change gameplay.
    useEffect(() => {
        setSelected(new Set(rows.filter((row) => !row.gameplay).map((row) => row.id)));
    }, [rows]);

    const optimalCount = analysis.optimal + (jvmOptimal ? 1 : 0);
    const totalCount = optimalCount + rows.length;
    const chosen = rows.filter((row) => selected.has(row.id));
    const supported = software !== 'proxy' && software !== 'unknown';

    const toggle = (rowId: string) =>
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(rowId)) next.delete(rowId);
            else next.add(rowId);
            return next;
        });

    const allSelected = rows.length > 0 && chosen.length === rows.length;
    const toggleAll = () => setSelected(allSelected ? new Set() : new Set(rows.map((row) => row.id)));

    const apply = async () => {
        setDialog('');
        clearFlashes(FLASH);
        setBusy(true);
        try {
            const fileChanges = chosen.filter((row) => row.id !== JVM_ID);
            const withJvm = chosen.some((row) => row.id === JVM_ID);
            const updated = applyChanges(files, fileChanges);
            const touched = Object.keys(updated) as FileKey[];

            await createBackup(uuid, files, touched, withJvm, chosen.length);
            for (const key of touched) {
                await saveFileContents(uuid, FILES[key], updated[key]!);
            }
            if (withJvm) await setJvmFlags(uuid, true);

            await load();
            addFlash({
                key: FLASH,
                type: 'success',
                message: `Applied ${chosen.length} ${chosen.length === 1 ? 'change' : 'changes'}. Restart the server to use them.`,
            });
        } catch (error) {
            addError({ key: FLASH, message: httpErrorToHuman(error as any) });
            await load();
        }
        setBusy(false);
    };

    const revert = async () => {
        if (!backup) return;
        setDialog('');
        clearFlashes(FLASH);
        setBusy(true);
        try {
            await restoreBackup(uuid, backup);
            if (backup.meta.jvm) await setJvmFlags(uuid, false);
            await load();
            addFlash({ key: FLASH, type: 'success', message: 'Previous settings restored. Restart the server to use them.' });
        } catch (error) {
            addError({ key: FLASH, message: httpErrorToHuman(error as any) });
        }
        setBusy(false);
    };

    const restart = () => {
        setDialog('');
        clearFlashes(FLASH);
        restartServer(uuid)
            .then(() => addFlash({ key: FLASH, type: 'success', message: 'Server is restarting.' }))
            .catch((error) => addError({ key: FLASH, message: httpErrorToHuman(error) }));
    };

    // ---- Lag profiler (spark) ----
    useWebsocketEvent(SocketEvent.CONSOLE_OUTPUT, (line: string) => {
        if (profilerRef.current.state !== 'running') return;
        const clean = line.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '');
        const link = clean.match(/https:\/\/spark\.lucko\.me\/[A-Za-z0-9]+/);
        if (link) {
            setProfiler({ state: 'done', url: link[0] });
        } else if (/unknown or incomplete command|unknown command/i.test(clean)) {
            setProfiler({ state: 'error', message: 'spark is not installed on this server.' });
        } else if (/profiler is already (running|active)/i.test(clean)) {
            setProfiler({ state: 'error', message: 'A spark profile is already running. Wait for it to finish.' });
        }
    });

    useEffect(() => {
        if (profiler.state !== 'running') return;
        const tick = setInterval(() => setNow(Date.now()), 1000);
        const timeout = setTimeout(() => {
            if (profilerRef.current.state === 'running') {
                setProfiler({ state: 'error', message: 'No report link received. Check the console for details.' });
            }
        }, (PROFILE_SECONDS + 60) * 1000);
        return () => {
            clearInterval(tick);
            clearTimeout(timeout);
        };
    }, [profiler.state]);

    const runProfiler = () => {
        clearFlashes(FLASH);
        setProfiler({ state: 'running', started: Date.now() });
        setNow(Date.now());
        sendCommand(uuid, `spark profiler start --timeout ${PROFILE_SECONDS}`).catch((error) =>
            setProfiler({ state: 'error', message: httpErrorToHuman(error) })
        );
    };

    const elapsed = profiler.state === 'running' ? Math.floor((now - profiler.started) / 1000) : 0;
    const progress = Math.min(100, Math.round((elapsed / PROFILE_SECONDS) * 100));

    const grouped = GROUP_ORDER.map((group) => ({ group, items: rows.filter((row) => row.group === group) })).filter(
        (entry) => entry.items.length > 0
    );

    const jvmStatus = !perf
        ? '—'
        : !perf.java
        ? 'Not Java'
        : perf.optimized
        ? 'Optimized'
        : perf.customFlags
        ? 'Custom'
        : 'Default';

    return (
        <ServerContentBlock title={'Performance'} showFlashKey={FLASH} className={isBxSkin() ? 'bx-tool-page' : undefined}>
            <McStyles />
            <Dialog.Confirm
                open={dialog === 'apply'}
                title={`Apply ${chosen.length} ${chosen.length === 1 ? 'change' : 'changes'}`}
                confirm={'Apply'}
                onClose={() => setDialog('')}
                onConfirmed={apply}
            >
                The current files are backed up first, so you can revert at any time. Changes take effect after the
                next restart.
            </Dialog.Confirm>
            <Dialog.Confirm
                open={dialog === 'revert'}
                title={'Revert optimization'}
                confirm={'Revert'}
                onClose={() => setDialog('')}
                onConfirmed={revert}
            >
                Restores the files{backup?.meta.jvm ? ' and startup flags' : ''} from before the last optimization.
            </Dialog.Confirm>
            <Dialog.Confirm
                open={dialog === 'restart'}
                title={'Restart server'}
                confirm={'Restart'}
                onClose={() => setDialog('')}
                onConfirmed={restart}
            >
                Players will be disconnected while the server restarts.
            </Dialog.Confirm>

            <div className={'vxm vh-config-page'}>
                <SpinnerOverlay visible={loading || busy} />
                <div className={'vxm-bar'}>
                    {isBxSkin() ? (
                        <BxToolHead icon={'performance'} tone={'green'} title={'Performance'} subtitle={'Tune JVM flags and server settings for smoother gameplay, with one-click revert.'} />
                    ) : (
                        <div className={'vh-config-crumbs'}>
                            / <Link to={`/server/${id}`}>home</Link> / container / <strong>performance</strong>
                        </div>
                    )}
                    <div className={'vxm-actions'}>
                        <Can action={'control.restart'}>
                            <button type={'button'} className={'vxm-btn'} onClick={() => setDialog('restart')}>
                                <i className={'bi bi-arrow-repeat'} /> Restart
                            </button>
                        </Can>
                        <button
                            type={'button'}
                            className={'vxm-btn is-primary'}
                            disabled={!canWrite || loading || busy || chosen.length === 0}
                            onClick={() => setDialog('apply')}
                        >
                            {chosen.length ? `Apply ${chosen.length}` : 'Apply'}
                        </button>
                    </div>
                </div>

                <div className={'vxm-tiles'}>
                    <div className={'vxm-tile'}>
                        <div className={'vxm-tile-label'}>Software</div>
                        <div className={'vxm-tile-value'}>{loading ? '—' : SOFTWARE_LABEL[software]}</div>
                        <div className={'vxm-tile-sub'}>Detected from server files</div>
                    </div>
                    <div className={'vxm-tile'}>
                        <div className={'vxm-tile-label'}>Memory</div>
                        <div className={'vxm-tile-value'}>{formatMemory(memory)}</div>
                        <div className={'vxm-tile-sub'}>Plan limit</div>
                    </div>
                    <div className={'vxm-tile'}>
                        <div className={'vxm-tile-label'}>JVM flags</div>
                        <div className={`vxm-tile-value ${perf?.optimized ? 'is-good' : ''}`}>{jvmStatus}</div>
                        <div className={'vxm-tile-sub'}>Garbage collector tuning</div>
                    </div>
                    <div className={'vxm-tile'}>
                        <div className={'vxm-tile-label'}>Settings</div>
                        <div className={`vxm-tile-value ${!loading && supported && rows.length === 0 ? 'is-good' : ''}`}>
                            {loading || !supported ? '—' : `${optimalCount}/${totalCount}`}
                        </div>
                        <div className={'vxm-tile-sub'}>Optimized for this profile</div>
                    </div>
                </div>

                <section className={'vxm-card'}>
                    <div className={'vxm-card-head'}>
                        <h3 className={'vxm-title'}>Recommendations</h3>
                        <div className={'vxm-seg'}>
                            <button
                                type={'button'}
                                className={profile === 'balanced' ? 'is-active' : ''}
                                onClick={() => setProfile('balanced')}
                            >
                                Balanced
                            </button>
                            <button
                                type={'button'}
                                className={profile === 'performance' ? 'is-active' : ''}
                                onClick={() => setProfile('performance')}
                            >
                                Performance
                            </button>
                        </div>
                    </div>

                    {loading ? (
                        <p className={'vxm-empty'}>Checking server files…</p>
                    ) : !supported ? (
                        <div className={'vxm-notice'}>
                            <i className={'bi bi-info-circle'} />
                            <span>
                                {software === 'proxy'
                                    ? 'This is a proxy server. These optimizations apply to game servers only.'
                                    : 'No Minecraft server files found. Start the server once, then check again.'}
                            </span>
                        </div>
                    ) : rows.length === 0 ? (
                        <div className={'vxm-notice'}>
                            <i className={'bi bi-check2-circle'} style={{ color: '#3ee0a1' }} />
                            <span>All {totalCount} settings are already optimized for the {profile} profile.</span>
                        </div>
                    ) : (
                        <>
                            <table className={'vxm-table'}>
                                <thead>
                                    <tr>
                                        <th className={'is-check'}>
                                            <input
                                                type={'checkbox'}
                                                className={'vxm-check'}
                                                checked={allSelected}
                                                onChange={toggleAll}
                                                aria-label={'Select all'}
                                            />
                                        </th>
                                        <th>Setting</th>
                                        <th className={'is-cat-col'}>Area</th>
                                        <th style={{ textAlign: 'right' }}>Current → New</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {grouped.map(({ group, items }) => (
                                        <React.Fragment key={group}>
                                            <tr className={'is-group'}>
                                                <td colSpan={4}>{GROUP_LABEL[group]}</td>
                                            </tr>
                                            {items.map((row) => (
                                                <tr
                                                    key={row.id}
                                                    className={`is-row ${selected.has(row.id) ? '' : 'is-off'}`}
                                                    onClick={() => toggle(row.id)}
                                                >
                                                    <td className={'is-check'}>
                                                        <input
                                                            type={'checkbox'}
                                                            className={'vxm-check'}
                                                            checked={selected.has(row.id)}
                                                            onChange={() => toggle(row.id)}
                                                            onClick={(event) => event.stopPropagation()}
                                                            aria-label={row.label}
                                                        />
                                                    </td>
                                                    <td>
                                                        <span className={'vxm-tags'}>
                                                            {row.label}
                                                            {row.gameplay ? (
                                                                <Tooltip content={'Changes how the game behaves. Off by default.'}>
                                                                    <span className={'vxm-tag is-warn'}>Gameplay</span>
                                                                </Tooltip>
                                                            ) : null}
                                                        </span>
                                                    </td>
                                                    <td className={'is-cat-col'}>
                                                        <span className={'vxm-tag is-cat'}>
                                                            {row.id === JVM_ID ? 'Memory' : row.category}
                                                        </span>
                                                    </td>
                                                    <td className={'is-num'}>
                                                        <span className={'vxm-from'}>{row.current}</span>
                                                        <span className={'vxm-arrow'}>→</span>
                                                        <span className={'vxm-to'}>{row.target}</span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </React.Fragment>
                                    ))}
                                </tbody>
                            </table>
                            <div className={'vxm-foot-note'}>
                                <span>
                                    {chosen.length} of {rows.length} selected
                                    {optimalCount > 0 ? ` · ${optimalCount} already optimized` : ''}
                                </span>
                                {perf && perf.java && !perf.optimized && !perf.customFlags && !canStartup ? (
                                    <span>JVM flags need the Startup permission.</span>
                                ) : perf?.customFlags ? (
                                    <span>Custom JVM flags are set, so they are left unchanged.</span>
                                ) : null}
                            </div>
                        </>
                    )}
                </section>

                <div className={'vxm-grid'}>
                    <section className={'vxm-card'}>
                        <div className={'vxm-card-head'}>
                            <h3 className={'vxm-title'}>Lag profiler</h3>
                            <Can action={'control.console'}>
                                <button
                                    type={'button'}
                                    className={'vxm-btn'}
                                    disabled={profiler.state === 'running' || status !== 'running' || !canConsole}
                                    onClick={runProfiler}
                                >
                                    <i className={'bi bi-activity'} /> {profiler.state === 'done' ? 'Run again' : 'Run profile'}
                                </button>
                            </Can>
                        </div>
                        {profiler.state === 'running' ? (
                            <>
                                <div className={'vxm-progress'}>
                                    <span style={{ width: `${progress}%` }} />
                                </div>
                                <div className={'vxm-meta'}>
                                    {elapsed < PROFILE_SECONDS
                                        ? `Sampling… ${PROFILE_SECONDS - elapsed}s left`
                                        : 'Uploading report…'}
                                </div>
                            </>
                        ) : profiler.state === 'done' ? (
                            <dl className={'vxm-kv'}>
                                <dt>Report</dt>
                                <dd>
                                    <a className={'vxm-link'} href={profiler.url} target={'_blank'} rel={'noopener noreferrer'}>
                                        {profiler.url}
                                    </a>
                                </dd>
                                <dt>Duration</dt>
                                <dd>{PROFILE_SECONDS} seconds</dd>
                            </dl>
                        ) : profiler.state === 'error' ? (
                            <div className={'vxm-notice'}>
                                <i className={'bi bi-exclamation-circle'} style={{ color: '#f5b942' }} />
                                <span>
                                    {profiler.message}{' '}
                                    {/not installed/.test(profiler.message) ? (
                                        <Link className={'vxm-link'} to={`/server/${id}/minecraft-plugins`}>
                                            Open Plugins
                                        </Link>
                                    ) : null}
                                </span>
                            </div>
                        ) : (
                            <p className={'vxm-empty'}>
                                {status === 'running'
                                    ? `${PROFILE_SECONDS}-second spark profile of server tick time.`
                                    : 'Start the server to run a profile.'}
                            </p>
                        )}
                    </section>

                    <section className={'vxm-card'}>
                        <div className={'vxm-card-head'}>
                            <h3 className={'vxm-title'}>Last optimization</h3>
                            {backup ? (
                                <button
                                    type={'button'}
                                    className={'vxm-btn is-danger'}
                                    disabled={!canWrite || busy}
                                    onClick={() => setDialog('revert')}
                                >
                                    <i className={'bi bi-arrow-counterclockwise'} /> Revert
                                </button>
                            ) : null}
                        </div>
                        {backup ? (
                            <dl className={'vxm-kv'}>
                                <dt>Applied</dt>
                                <dd>{formatDate(backup.meta.created)}</dd>
                                <dt>Changes</dt>
                                <dd>{backup.meta.count}</dd>
                                <dt>Backup</dt>
                                <dd>
                                    <code>.volyx-optimizer/{backup.stamp}</code>
                                </dd>
                            </dl>
                        ) : (
                            <p className={'vxm-empty'}>No optimization applied yet.</p>
                        )}
                    </section>
                </div>
            </div>
        </ServerContentBlock>
    );
};
