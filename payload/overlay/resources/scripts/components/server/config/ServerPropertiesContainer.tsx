import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import { ServerContext } from '@/state/server';
import getFileContents from '@/api/server/files/getFileContents';
import saveFileContents from '@/api/server/files/saveFileContents';
import { httpErrorToHuman } from '@/api/http';
import useFlash from '@/plugins/useFlash';
import { usePermissions } from '@/plugins/usePermissions';
import { linesToMap, parseProperties, PropertyLine, serializeProperties } from '@/lib/properties';
import {
    DEFAULT_SERVER_PROPERTIES,
    PROPERTY_FIELD_MAP,
    SERVER_PROPERTY_FIELDS,
} from '@/components/server/config/propertiesSchema';
import { isBxSkin } from '@/components/server/console/bx/skin';

const FILE_PATH = '/server.properties';

// VolyxHost skin: settings grouped into sections (anything not listed lands in "Other").
const BX_GROUPS = [
    { id: 'general', label: 'General', hint: 'Name, world and how the game plays', keys: ['motd', 'level-name', 'level-seed', 'level-type', 'gamemode', 'difficulty', 'force-gamemode', 'hardcore'] },
    {
        id: 'players',
        label: 'Players & access',
        hint: 'Who can join and what they are allowed to do',
        keys: ['max-players', 'player-idle-timeout', 'spawn-protection', 'op-permission-level', 'function-permission-level', 'online-mode', 'white-list', 'enforce-whitelist', 'pvp', 'allow-flight', 'hide-online-players', 'enforce-secure-profile', 'prevent-proxy-connections'],
    },
    {
        id: 'world',
        label: 'World',
        hint: 'Distances, size and what spawns',
        keys: ['view-distance', 'simulation-distance', 'max-world-size', 'entity-broadcast-range-percentage', 'spawn-animals', 'spawn-monsters', 'spawn-npcs', 'generate-structures', 'allow-nether', 'enable-command-block'],
    },
    { id: 'pack', label: 'Resource pack', hint: 'A pack players download when they join', keys: ['resource-pack', 'resource-pack-sha1', 'resource-pack-prompt', 'require-resource-pack'] },
    {
        id: 'network',
        label: 'Network & advanced',
        hint: 'Ports, RCON, query and performance switches',
        keys: ['server-ip', 'server-port', 'query.port', 'rcon.port', 'rcon.password', 'network-compression-threshold', 'max-tick-time', 'enable-status', 'enable-query', 'enable-rcon', 'broadcast-console-to-ops', 'broadcast-rcon-to-ops', 'sync-chunk-writes', 'use-native-transport'],
    },
];

const BX_MANAGED: Record<string, string> = {
    'server-ip': 'Set by the panel when the server starts. Leave it empty.',
    'server-port': 'Set by the panel to your server address when it starts.',
};

const BxSlidersIcon = () => (
    <svg viewBox={'0 0 24 24'} fill={'none'} stroke={'currentColor'} strokeWidth={2} strokeLinecap={'round'} strokeLinejoin={'round'} aria-hidden={'true'}>
        <path d={'M4 21v-7'} />
        <path d={'M4 10V3'} />
        <path d={'M12 21v-9'} />
        <path d={'M12 8V3'} />
        <path d={'M20 21v-5'} />
        <path d={'M20 12V3'} />
        <path d={'M2 14h4'} />
        <path d={'M10 8h4'} />
        <path d={'M18 16h4'} />
    </svg>
);

const BxSearchIcon = () => (
    <svg viewBox={'0 0 24 24'} fill={'none'} stroke={'currentColor'} strokeWidth={2} strokeLinecap={'round'} strokeLinejoin={'round'} aria-hidden={'true'}>
        <circle cx={'11'} cy={'11'} r={'7'} />
        <path d={'m20 20-3.5-3.5'} />
    </svg>
);

const normalizeBool = (value: string) => {
    const lower = (value || '').trim().toLowerCase();
    if (lower === 'true' || lower === 'false') return lower;
    return value;
};

export default () => {
    const id = ServerContext.useStoreState((state) => state.server.data!.id);
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const [canEdit] = usePermissions(['file.update']);
    const { addError, addFlash, clearFlashes } = useFlash();

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [editorOn, setEditorOn] = useState(true);
    const [query, setQuery] = useState('');
    const [lines, setLines] = useState<PropertyLine[]>([]);
    const [values, setValues] = useState<Record<string, string>>({});
    const [raw, setRaw] = useState('');

    const loadFile = () => {
        setLoading(true);
        getFileContents(uuid, FILE_PATH)
            .then((content) => {
                const parsed = parseProperties(content);
                setLines(parsed);
                setValues(linesToMap(parsed));
                setRaw(content);
            })
            .catch(() => {
                const parsed = parseProperties(DEFAULT_SERVER_PROPERTIES);
                setLines(parsed);
                setValues(linesToMap(parsed));
                setRaw(DEFAULT_SERVER_PROPERTIES);
            })
            .then(() => setLoading(false));
    };

    useEffect(() => {
        loadFile();
    }, [uuid]);

    const knownKeys = useMemo(() => new Set(SERVER_PROPERTY_FIELDS.map((field) => field.key)), []);
    const extraKeys = useMemo(
        () => Object.keys(values).filter((key) => !knownKeys.has(key)),
        [values, knownKeys]
    );

    // Used by the VolyxHost skin layout: what was loaded, what changed, and which section is in view.
    const [showSecret, setShowSecret] = useState(false);
    const [activeGroup, setActiveGroup] = useState('general');
    const original = useMemo(() => linesToMap(lines), [lines]);
    const dirtyKeys = useMemo(
        () => Object.keys({ ...original, ...values }).filter((key) => (original[key] ?? '') !== (values[key] ?? '')),
        [original, values]
    );

    useEffect(() => {
        if (!isBxSkin() || !editorOn || loading || typeof IntersectionObserver === 'undefined') return;
        const observer = new IntersectionObserver(
            (entries) => {
                const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
                const id = visible[0]?.target.getAttribute('data-bxs-group');
                if (id) setActiveGroup(id);
            },
            { rootMargin: '-15% 0px -60% 0px' }
        );
        document.querySelectorAll('[data-bxs-group]').forEach((el) => observer.observe(el));

        return () => observer.disconnect();
    }, [editorOn, loading, query]);

    const matchesQuery = (label: string, key: string, description?: string) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        return `${label} ${key} ${description || ''}`.toLowerCase().includes(q);
    };

    const applyFormToRaw = () => serializeProperties(lines, values);

    const applyRawToForm = (content: string) => {
        const parsed = parseProperties(content);
        setLines(parsed);
        setValues(linesToMap(parsed));
        setRaw(content);
    };

    const toggleEditor = () => {
        if (editorOn) {
            setRaw(applyFormToRaw());
            setEditorOn(false);
            return;
        }
        applyRawToForm(raw);
        setEditorOn(true);
    };

    const save = () => {
        if (!canEdit) return;
        clearFlashes('config-files');
        setSaving(true);
        const content = editorOn ? applyFormToRaw() : raw;
        saveFileContents(uuid, FILE_PATH, content)
            .then(() => {
                applyRawToForm(content);
                addFlash({
                    key: 'config-files',
                    type: 'success',
                    message: 'Server properties saved. Restart the server to apply some changes.',
                });
            })
            .catch((error) => {
                addError({ key: 'config-files', message: httpErrorToHuman(error) });
            })
            .then(() => setSaving(false));
    };

    const renderField = (key: string, label: string, type: string, description?: string, options?: { value: string; label: string }[]) => {
        const current = values[key] ?? '';
        const isSelect = type === 'boolean' || type === 'select';
        const selectOptions =
            type === 'boolean'
                ? [
                      { value: 'true', label: 'True' },
                      { value: 'false', label: 'False' },
                  ]
                : options || [];

        return (
            <label key={key} className={'vh-setting'}>
                <span>{label}</span>
                {isSelect ? (
                    <select
                        className={'vh-field'}
                        disabled={!canEdit}
                        value={normalizeBool(current)}
                        onChange={(event) =>
                            setValues((prev) => ({
                                ...prev,
                                [key]: event.target.value,
                            }))
                        }
                    >
                        {!selectOptions.some((option) => option.value === normalizeBool(current)) && current !== '' && (
                            <option value={current}>{current}</option>
                        )}
                        {selectOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                ) : (
                    <input
                        className={'vh-field'}
                        type={type === 'number' ? 'number' : 'text'}
                        disabled={!canEdit}
                        value={current}
                        onChange={(event) =>
                            setValues((prev) => ({
                                ...prev,
                                [key]: event.target.value,
                            }))
                        }
                    />
                )}
                {description ? <small>{description}</small> : null}
            </label>
        );
    };

    if (isBxSkin()) {
        const q = query.trim().toLowerCase();
        const inGroups = new Set(BX_GROUPS.flatMap((group) => group.keys));
        const otherKeys = [
            ...SERVER_PROPERTY_FIELDS.map((field) => field.key).filter((key) => !inGroups.has(key)),
            ...extraKeys,
        ];
        const groups = [...BX_GROUPS, { id: 'other', label: 'Other', hint: 'Everything else in the file', keys: otherKeys }]
            .map((group) => ({
                ...group,
                fields: group.keys
                    .filter((key) => key in values || PROPERTY_FIELD_MAP[key])
                    .map((key) => {
                        const meta = PROPERTY_FIELD_MAP[key];
                        return {
                            key,
                            label: meta?.label || key,
                            type: meta?.type || 'text',
                            description: meta?.description,
                            options: meta?.options,
                        };
                    })
                    .filter((field) => matchesQuery(field.label, field.key, field.description)),
            }))
            .filter((group) => group.fields.length > 0);
        const shown = groups.reduce((sum, group) => sum + group.fields.length, 0);

        const setValue = (key: string, value: string) => setValues((prev) => ({ ...prev, [key]: value }));

        const field = (f: { key: string; label: string; type: string; description?: string; options?: { value: string; label: string }[] }) => {
            const current = values[f.key] ?? '';
            const changed = editorOn && (original[f.key] ?? '') !== current;
            const note = BX_MANAGED[f.key];
            const head = (
                <span className={'bxs-prop-label'}>
                    <strong>{f.label}</strong>
                    {changed && <i className={'bxs-prop-dot'} title={'Changed'} />}
                    <code>{f.key}</code>
                </span>
            );

            if (f.type === 'boolean') {
                const on = normalizeBool(current) === 'true';
                return (
                    <div key={f.key} className={`bxs-prop is-toggle ${changed ? 'is-changed' : ''}`}>
                        <div className={'bxs-prop-copy'}>
                            {head}
                            {f.description ? <small>{f.description}</small> : null}
                        </div>
                        <button
                            type={'button'}
                            role={'switch'}
                            aria-checked={on}
                            aria-label={f.label}
                            className={`bxs-switch ${on ? 'is-on' : ''}`}
                            disabled={!canEdit}
                            onClick={() => setValue(f.key, on ? 'false' : 'true')}
                        >
                            <i />
                        </button>
                    </div>
                );
            }

            const secret = f.key === 'rcon.password';
            return (
                <label key={f.key} className={`bxs-prop ${changed ? 'is-changed' : ''}`}>
                    {head}
                    {f.type === 'select' ? (
                        <span className={'bxs-select'}>
                            <select disabled={!canEdit} value={current} onChange={(event) => setValue(f.key, event.target.value)}>
                                {!(f.options || []).some((option) => option.value === current) && current !== '' && (
                                    <option value={current}>{current}</option>
                                )}
                                {(f.options || []).map((option) => (
                                    <option key={option.value} value={option.value}>
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                        </span>
                    ) : (
                        <span className={'bxs-input'}>
                            <input
                                type={secret && !showSecret ? 'password' : f.type === 'number' ? 'number' : 'text'}
                                disabled={!canEdit}
                                value={current}
                                spellCheck={false}
                                autoComplete={'off'}
                                placeholder={f.key === 'level-seed' ? 'Random' : undefined}
                                onChange={(event) => setValue(f.key, event.target.value)}
                            />
                            {secret && (
                                <button type={'button'} onClick={() => setShowSecret((v) => !v)}>
                                    {showSecret ? 'Hide' : 'Show'}
                                </button>
                            )}
                        </span>
                    )}
                    {note ? <small className={'is-note'}>{note}</small> : f.description ? <small>{f.description}</small> : null}
                </label>
            );
        };

        return (
            <ServerContentBlock title={'Server Properties'} showFlashKey={'config-files'} className={'bx-props-page'}>
                <SpinnerOverlay visible={loading || saving} />
                <div className={'bxs'}>
                    <header className={'bxs-head'}>
                        <span className={'bxs-head-icon'}>
                            <BxSlidersIcon />
                        </span>
                        <div className={'bxs-head-copy'}>
                            <h1>
                                Server Properties <code>server.properties</code>
                            </h1>
                            <p>Change how your world plays. Most changes apply after the next restart.</p>
                        </div>
                        <div className={'bxs-head-actions'}>
                            <div className={'bxs-seg'} role={'tablist'} aria-label={'Editor mode'}>
                                <button type={'button'} role={'tab'} aria-selected={editorOn} className={editorOn ? 'is-active' : ''} onClick={() => !editorOn && toggleEditor()}>
                                    Form
                                </button>
                                <button type={'button'} role={'tab'} aria-selected={!editorOn} className={!editorOn ? 'is-active' : ''} onClick={() => editorOn && toggleEditor()}>
                                    Raw file
                                </button>
                            </div>
                            <Link to={`/server/${id}/files/edit#/${FILE_PATH.replace(/^\//, '')}`} className={'bxs-btn'}>
                                Open in editor
                            </Link>
                            <button type={'button'} className={'bxs-btn is-primary'} disabled={!canEdit || saving} onClick={save}>
                                {saving ? 'Saving…' : 'Save'}
                            </button>
                        </div>
                    </header>

                    {editorOn ? (
                        <div className={'bxs-layout'}>
                            <aside className={'bxs-nav'}>
                                <label className={'bxs-search'}>
                                    <BxSearchIcon />
                                    <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={'Search settings…'} aria-label={'Search settings'} />
                                    {query && (
                                        <button type={'button'} onClick={() => setQuery('')} aria-label={'Clear search'}>
                                            ×
                                        </button>
                                    )}
                                </label>
                                <nav>
                                    {groups.map((group) => (
                                        <button
                                            key={group.id}
                                            type={'button'}
                                            className={activeGroup === group.id ? 'is-active' : ''}
                                            onClick={() => {
                                                setActiveGroup(group.id);
                                                document.getElementById(`bxs-${group.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                            }}
                                        >
                                            <span>{group.label}</span>
                                            <em>{group.fields.length}</em>
                                        </button>
                                    ))}
                                </nav>
                                <p className={'bxs-nav-foot'}>
                                    {q ? `${shown} matching ${shown === 1 ? 'setting' : 'settings'}` : `${shown} settings`}
                                </p>
                            </aside>

                            <div className={'bxs-sections'}>
                                {groups.length ? (
                                    groups.map((group) => {
                                        const toggles = group.fields.filter((f) => f.type === 'boolean');
                                        const inputs = group.fields.filter((f) => f.type !== 'boolean');
                                        return (
                                            <section key={group.id} id={`bxs-${group.id}`} className={'bxs-card'} data-bxs-group={group.id}>
                                                <div className={'bxs-card-head'}>
                                                    <h2>{group.label}</h2>
                                                    <p>{group.hint}</p>
                                                </div>
                                                {inputs.length > 0 && <div className={'bxs-grid'}>{inputs.map(field)}</div>}
                                                {toggles.length > 0 && <div className={'bxs-toggles'}>{toggles.map(field)}</div>}
                                            </section>
                                        );
                                    })
                                ) : (
                                    <div className={'bxs-card bxs-empty'}>
                                        <h3>No settings match &quot;{query}&quot;</h3>
                                        <p>Try a different word, or search by the property name, like view-distance.</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <section className={'bxs-card bxs-raw'}>
                            <div className={'bxs-card-head'}>
                                <h2>Raw file</h2>
                                <p>Edit server.properties as text. Switch back to Form to see your changes as settings.</p>
                            </div>
                            <textarea spellCheck={false} disabled={!canEdit} value={raw} onChange={(event) => setRaw(event.target.value)} />
                        </section>
                    )}

                    {editorOn && dirtyKeys.length > 0 && (
                        <div className={'bxs-savebar'} role={'status'}>
                            <span>
                                <i />
                                {dirtyKeys.length} unsaved {dirtyKeys.length === 1 ? 'change' : 'changes'}
                            </span>
                            <button type={'button'} className={'bxs-btn'} disabled={saving} onClick={() => setValues(original)}>
                                Discard
                            </button>
                            <button type={'button'} className={'bxs-btn is-primary'} disabled={!canEdit || saving} onClick={save}>
                                {saving ? 'Saving…' : 'Save changes'}
                            </button>
                        </div>
                    )}
                </div>
            </ServerContentBlock>
        );
    }

    return (
        <ServerContentBlock title={'Server Properties'} showFlashKey={'config-files'}>
            <div className={'vh-config-page'}>
                <SpinnerOverlay visible={loading || saving} />
                <div className={'vh-config-top'}>
                    <div className={'vh-config-crumbs'}>
                        / <Link to={`/server/${id}`}>home</Link> / container /{' '}
                        <Link to={`/server/${id}/config-files`}>config files</Link> / <strong>server.properties</strong>
                    </div>
                    <label className={'vh-toggle'}>
                        <span>Config Editor</span>
                        <input type={'checkbox'} checked={editorOn} onChange={toggleEditor} />
                        <span className={'vh-toggle-track'} />
                    </label>
                </div>
                <input
                    className={'vh-config-search'}
                    placeholder={'Search...'}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                />
                <section className={'vh-panel vh-config-editor'}>
                    <div className={'vh-config-editor-head'}>
                        <h2>Server Properties</h2>
                    </div>
                    {editorOn ? (
                        <>
                            <div className={'vh-settings-grid'}>
                                {SERVER_PROPERTY_FIELDS.filter((field) =>
                                    matchesQuery(field.label, field.key, field.description)
                                ).map((field) =>
                                    renderField(field.key, field.label, field.type, field.description, field.options)
                                )}
                            </div>
                            {extraKeys.filter((key) => matchesQuery(key, key)).length > 0 && (
                                <>
                                    <h3 className={'vh-config-advanced'}>Advanced</h3>
                                    <div className={'vh-settings-grid'}>
                                        {extraKeys
                                            .filter((key) => matchesQuery(key, key))
                                            .map((key) => {
                                                const field = PROPERTY_FIELD_MAP[key];
                                                return renderField(key, field?.label || key, field?.type || 'text');
                                            })}
                                    </div>
                                </>
                            )}
                        </>
                    ) : (
                        <textarea
                            className={'vh-config-raw'}
                            spellCheck={false}
                            disabled={!canEdit}
                            value={raw}
                            onChange={(event) => setRaw(event.target.value)}
                        />
                    )}
                    <div className={'vh-settings-foot'}>
                        <Link to={`/server/${id}/files/edit#/${FILE_PATH.replace(/^\//, '')}`} className={'vh-text-link'}>
                            Open in file editor
                        </Link>
                        <button type={'button'} className={'vh-save-btn'} disabled={!canEdit || saving} onClick={save}>
                            {saving ? 'Saving...' : 'Save'}
                        </button>
                    </div>
                </section>
            </div>
        </ServerContentBlock>
    );
};
