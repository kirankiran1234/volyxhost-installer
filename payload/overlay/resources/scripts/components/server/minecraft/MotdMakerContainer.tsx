import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import Can from '@/components/elements/Can';
import Tooltip from '@/components/elements/tooltip/Tooltip';
import { Dialog } from '@/components/elements/dialog';
import { ServerContext } from '@/state/server';
import getFileContents from '@/api/server/files/getFileContents';
import saveFileContents from '@/api/server/files/saveFileContents';
import { httpErrorToHuman } from '@/api/http';
import useFlash from '@/plugins/useFlash';
import { usePermissions } from '@/plugins/usePermissions';
import { linesToMap, parseProperties, PropertyLine, serializeProperties } from '@/lib/properties';
import McStyles from './McStyles';
import { isBxSkin } from '@/components/server/console/bx/skin';
import BxToolHead from '@/components/server/console/bx/BxToolHead';
import MotdPreview, { MotdLines } from './MotdPreview';
import {
    centerLine,
    COLORS,
    escapeProperty,
    lineWidth,
    MAX_LINE_WIDTH,
    parseMotd,
    PRESETS,
    toAmpersand,
    toSection,
    unescapeProperty,
} from './motd';
import { loadServerIcon, restartServer } from './serverFiles';

const FILE_PATH = '/server.properties';
const FLASH = 'motd-maker';

const STYLE_TOOLS = [
    { code: 'l', name: 'Bold', icon: 'bi-type-bold' },
    { code: 'o', name: 'Italic', icon: 'bi-type-italic' },
    { code: 'n', name: 'Underline', icon: 'bi-type-underline' },
    { code: 'm', name: 'Strikethrough', icon: 'bi-type-strikethrough' },
    { code: 'k', name: 'Obfuscated', icon: 'bi-shuffle' },
    { code: 'r', name: 'Reset', icon: 'bi-eraser' },
];

const splitLines = (motd: string): [string, string] => {
    const parts = toAmpersand(motd).split('\n');
    return [parts[0] || '', parts.slice(1).join(' ')];
};

export default () => {
    const id = ServerContext.useStoreState((state) => state.server.data!.id);
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const serverName = ServerContext.useStoreState((state) => state.server.data!.name);
    const [canEdit] = usePermissions(['file.update']);
    const { addError, addFlash, clearFlashes } = useFlash();

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [fileMissing, setFileMissing] = useState(false);
    const [propLines, setPropLines] = useState<PropertyLine[]>([]);
    const [values, setValues] = useState<Record<string, string>>({});
    const [savedMotd, setSavedMotd] = useState('');
    const [lines, setLines] = useState<[string, string]>(['', '']);
    const [focus, setFocus] = useState(0);
    const [iconUrl, setIconUrl] = useState<string | null>(null);
    const [restartOpen, setRestartOpen] = useState(false);
    const inputs = [useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null)];

    useEffect(() => {
        setLoading(true);
        clearFlashes(FLASH);
        getFileContents(uuid, FILE_PATH)
            .then((content) => {
                const parsed = parseProperties(content);
                const map = linesToMap(parsed);
                const motd = unescapeProperty(map['motd'] ?? '');
                setPropLines(parsed);
                setValues(map);
                setSavedMotd(motd);
                setLines(splitLines(motd));
                setFileMissing(false);
            })
            .catch((error) => {
                if (error?.response?.status === 404) {
                    setFileMissing(true);
                    setLines(['&fA Minecraft Server', '']);
                    return;
                }
                addError({ key: FLASH, message: httpErrorToHuman(error) });
            })
            .then(() => setLoading(false));

        let url: string | null = null;
        loadServerIcon(uuid).then((value) => {
            url = value;
            setIconUrl(value);
        });
        return () => {
            if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
        };
    }, [uuid]);

    const motdText = lines[1] ? `${lines[0]}\n${lines[1]}` : lines[0];
    const widths = useMemo(() => parseMotd(motdText).map(lineWidth), [motdText]);
    const dirty = fileMissing || toSection(motdText) !== toSection(toAmpersand(savedMotd));
    const name = (serverName || 'My Server').slice(0, 28);

    const setLine = (index: number, value: string) =>
        setLines((prev) => {
            const next: [string, string] = [prev[0], prev[1]];
            next[index] = value.replace(/\n/g, ' ');
            return next;
        });

    const insertCode = (code: string) => {
        const input = inputs[focus].current;
        const current = lines[focus];
        const start = input?.selectionStart ?? current.length;
        const end = input?.selectionEnd ?? current.length;
        const insert = `&${code}`;
        setLine(focus, current.slice(0, start) + insert + current.slice(end));
        requestAnimationFrame(() => {
            const el = inputs[focus].current;
            if (!el) return;
            el.focus();
            el.setSelectionRange(start + insert.length, start + insert.length);
        });
    };

    const copy = (text: string) => {
        navigator.clipboard
            ?.writeText(text)
            .then(() => addFlash({ key: FLASH, type: 'success', message: 'Copied to clipboard.' }))
            .catch(() => addError({ key: FLASH, message: 'Clipboard access was blocked by the browser.' }));
    };

    const save = () => {
        if (!canEdit) return;
        clearFlashes(FLASH);
        setSaving(true);
        const encoded = escapeProperty(toSection(motdText));
        const content = fileMissing
            ? `motd=${encoded}\n`
            : serializeProperties(propLines, { ...values, motd: encoded });
        saveFileContents(uuid, FILE_PATH, content)
            .then(() => {
                const parsed = parseProperties(content);
                setPropLines(parsed);
                setValues(linesToMap(parsed));
                setSavedMotd(toSection(motdText));
                setFileMissing(false);
                addFlash({ key: FLASH, type: 'success', message: 'MOTD saved. Restart the server to apply it.' });
            })
            .catch((error) => addError({ key: FLASH, message: httpErrorToHuman(error) }))
            .then(() => setSaving(false));
    };

    const restart = () => {
        setRestartOpen(false);
        clearFlashes(FLASH);
        restartServer(uuid)
            .then(() => addFlash({ key: FLASH, type: 'success', message: 'Server is restarting.' }))
            .catch((error) => addError({ key: FLASH, message: httpErrorToHuman(error) }));
    };

    const renderLine = (index: number) => {
        const width = widths[index] ?? 0;
        const over = width > MAX_LINE_WIDTH;
        return (
            <div key={index}>
                <div className={`vxm-field ${over ? 'is-over' : ''}`}>
                    <span className={'vxm-field-no'}>{index + 1}</span>
                    <input
                        ref={inputs[index]}
                        value={lines[index]}
                        disabled={!canEdit}
                        spellCheck={false}
                        maxLength={256}
                        placeholder={index === 0 ? '&b&lServer Name &8» &7Survival' : '&7Second line'}
                        onFocus={() => setFocus(index)}
                        onChange={(event) => setLine(index, event.target.value)}
                    />
                    <Tooltip content={over ? 'Too wide for the server list' : 'Width in the server list (px)'}>
                        <span className={'vxm-field-count'}>
                            {width}/{MAX_LINE_WIDTH}
                        </span>
                    </Tooltip>
                    <Tooltip content={'Center'}>
                        <button
                            type={'button'}
                            className={'vxm-icon-btn'}
                            disabled={!canEdit || !lines[index].trim()}
                            onClick={() => setLine(index, centerLine(lines[index]))}
                        >
                            <i className={'bi bi-text-center'} />
                        </button>
                    </Tooltip>
                    <Tooltip content={'Clear'}>
                        <button
                            type={'button'}
                            className={'vxm-icon-btn'}
                            disabled={!canEdit || !lines[index]}
                            onClick={() => setLine(index, '')}
                        >
                            <i className={'bi bi-x-lg'} />
                        </button>
                    </Tooltip>
                </div>
            </div>
        );
    };

    return (
        <ServerContentBlock title={'MOTD Maker'} showFlashKey={FLASH} className={isBxSkin() ? 'bx-tool-page' : undefined}>
            <McStyles />
            <Dialog.Confirm
                open={restartOpen}
                title={'Restart server'}
                confirm={'Restart'}
                onClose={() => setRestartOpen(false)}
                onConfirmed={restart}
            >
                Players will be disconnected while the server restarts.
            </Dialog.Confirm>
            <div className={'vxm vh-config-page'}>
                <SpinnerOverlay visible={loading || saving} />
                <div className={'vxm-bar'}>
                    {isBxSkin() ? (
                        <BxToolHead icon={'motd'} tone={'violet'} title={'MOTD Maker'} tag={'server.properties'} subtitle={'Design the message players see under your server in the multiplayer list.'} />
                    ) : (
                        <div className={'vh-config-crumbs'}>
                            / <Link to={`/server/${id}`}>home</Link> / container / <strong>motd</strong>
                        </div>
                    )}
                    <div className={'vxm-actions'}>
                        {dirty && !loading ? <span className={'vxm-dirty'}>Unsaved changes</span> : null}
                        <Can action={'control.restart'}>
                            <button type={'button'} className={'vxm-btn'} onClick={() => setRestartOpen(true)}>
                                <i className={'bi bi-arrow-repeat'} /> Restart
                            </button>
                        </Can>
                        <button
                            type={'button'}
                            className={'vxm-btn is-primary'}
                            disabled={!canEdit || saving || loading || !dirty}
                            onClick={save}
                        >
                            Save
                        </button>
                    </div>
                </div>

                <section className={'vxm-card'}>
                    <div className={'vxm-card-head'}>
                        <h3 className={'vxm-title'}>Preview</h3>
                        <Link to={`/server/${id}/server-icon`} className={'vxm-btn'}>
                            <i className={'bi bi-image'} /> {iconUrl ? 'Change icon' : 'Add icon'}
                        </Link>
                    </div>
                    <MotdPreview text={motdText} serverName={serverName} iconUrl={iconUrl} maxPlayers={values['max-players']} />
                </section>

                <div className={'vxm-grid'}>
                    <section className={'vxm-card'}>
                        <div className={'vxm-card-head'}>
                            <h3 className={'vxm-title'}>Editor</h3>
                            <span className={'vxm-meta'}>
                                Editing line <b>{focus + 1}</b>
                            </span>
                        </div>
                        <div className={'vxm-toolbar'}>
                            <div className={'vxm-swatches'}>
                                {COLORS.map((color) => (
                                    <Tooltip key={color.code} content={`${color.name}  &${color.code}`}>
                                        <button
                                            type={'button'}
                                            className={'vxm-swatch'}
                                            style={{ background: color.hex }}
                                            disabled={!canEdit}
                                            aria-label={color.name}
                                            onMouseDown={(event) => event.preventDefault()}
                                            onClick={() => insertCode(color.code)}
                                        />
                                    </Tooltip>
                                ))}
                            </div>
                            <span className={'vxm-sep'} />
                            <div className={'vxm-tools'}>
                                {STYLE_TOOLS.map((tool) => (
                                    <Tooltip key={tool.code} content={`${tool.name}  &${tool.code}`}>
                                        <button
                                            type={'button'}
                                            className={'vxm-icon-btn'}
                                            disabled={!canEdit}
                                            aria-label={tool.name}
                                            onMouseDown={(event) => event.preventDefault()}
                                            onClick={() => insertCode(tool.code)}
                                        >
                                            <i className={`bi ${tool.icon}`} />
                                        </button>
                                    </Tooltip>
                                ))}
                            </div>
                        </div>
                        <div className={'vxm-lines'}>
                            {renderLine(0)}
                            {renderLine(1)}
                        </div>
                    </section>

                    <div className={'vxm-stack'}>
                        <section className={'vxm-card'}>
                            <div className={'vxm-card-head'}>
                                <h3 className={'vxm-title'}>Templates</h3>
                            </div>
                            <div className={'vxm-list'}>
                                {PRESETS.map((preset) => (
                                    <button
                                        key={preset.name}
                                        type={'button'}
                                        className={'vxm-item'}
                                        disabled={!canEdit}
                                        onClick={() =>
                                            setLines([preset.lines[0].replace('{name}', name), preset.lines[1].replace('{name}', name)])
                                        }
                                    >
                                        <MotdLines
                                            text={`${preset.lines[0].replace('{name}', name)}\n${preset.lines[1].replace('{name}', name)}`}
                                            shadow={1}
                                        />
                                    </button>
                                ))}
                            </div>
                        </section>
                        <section className={'vxm-card'}>
                            <div className={'vxm-card-head'}>
                                <h3 className={'vxm-title'}>Code</h3>
                                <div className={'vxm-tools'}>
                                    <Tooltip content={'Copy with & codes'}>
                                        <button type={'button'} className={'vxm-icon-btn'} onClick={() => copy(motdText)}>
                                            &amp;
                                        </button>
                                    </Tooltip>
                                    <Tooltip content={'Copy with § codes'}>
                                        <button type={'button'} className={'vxm-icon-btn'} onClick={() => copy(toSection(motdText))}>
                                            §
                                        </button>
                                    </Tooltip>
                                </div>
                            </div>
                            <textarea className={'vxm-code'} readOnly value={motdText} rows={2} />
                        </section>
                    </div>
                </div>
            </div>
        </ServerContentBlock>
    );
};
