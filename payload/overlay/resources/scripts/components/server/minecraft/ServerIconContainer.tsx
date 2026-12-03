import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import Can from '@/components/elements/Can';
import Tooltip from '@/components/elements/tooltip/Tooltip';
import { Dialog } from '@/components/elements/dialog';
import { ServerContext } from '@/state/server';
import getFileContents from '@/api/server/files/getFileContents';
import { httpErrorToHuman } from '@/api/http';
import useFlash from '@/plugins/useFlash';
import { usePermissions } from '@/plugins/usePermissions';
import { linesToMap, parseProperties } from '@/lib/properties';
import McStyles from './McStyles';
import { isBxSkin } from '@/components/server/console/bx/skin';
import BxToolHead from '@/components/server/console/bx/BxToolHead';
import MotdPreview from './MotdPreview';
import { toAmpersand, unescapeProperty } from './motd';
import { ICON_SIZE, loadServerIcon, removeServerIcon, restartServer, uploadServerIcon } from './serverFiles';

const FLASH = 'server-icon';
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_ZOOM = 12;
const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/bmp';

type Quality = 'smooth' | 'pixel';

interface Source {
    img: HTMLImageElement;
    url: string;
    file: File;
    width: number;
    height: number;
}

interface View {
    zoom: number;
    x: number;
    y: number;
    rotation: number;
}

const START_VIEW: View = { zoom: 1, x: 0, y: 0, rotation: 0 };

const formatBytes = (bytes: number) =>
    bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Rotated width/height of the source. */
const turned = (src: Source, rotation: number) =>
    rotation % 2 === 1 ? { w: src.height, h: src.width } : { w: src.width, h: src.height };

/** Smallest zoom: the whole picture fits inside the square. */
const minZoom = (src: Source, rotation: number) => {
    const { w, h } = turned(src, rotation);
    return Math.min(w, h) / Math.max(w, h);
};

/** Keeps the picture from being dragged out of the square. */
const clampView = (src: Source, view: View): View => {
    const { w, h } = turned(src, view.rotation);
    const cover = Math.max(1 / w, 1 / h);
    const dw = w * cover * view.zoom;
    const dh = h * cover * view.zoom;
    const lx = Math.abs(dw - 1) / 2;
    const ly = Math.abs(dh - 1) / 2;
    return {
        ...view,
        x: Math.max(-lx, Math.min(lx, view.x)),
        y: Math.max(-ly, Math.min(ly, view.y)),
    };
};

/** Draws the source into a square canvas of `size` pixels using the view. */
const paint = (canvas: HTMLCanvasElement, size: number, src: Source, view: View, quality: Quality, background: string | null) => {
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);
    if (background) {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, size, size);
    }
    const { w, h } = turned(src, view.rotation);
    const scale = Math.max(size / w, size / h) * view.zoom;
    ctx.imageSmoothingEnabled = quality === 'smooth';
    ctx.imageSmoothingQuality = 'high';
    ctx.save();
    ctx.translate(size / 2 + view.x * size, size / 2 + view.y * size);
    ctx.rotate((view.rotation * Math.PI) / 2);
    ctx.scale(scale, scale);
    ctx.drawImage(src.img, -src.width / 2, -src.height / 2);
    ctx.restore();
};

/**
 * Builds the final 64x64 icon. Smooth mode renders large and halves the size
 * step by step, which keeps edges clean instead of jagged.
 */
const renderIcon = (src: Source, view: View, quality: Quality, background: string | null): HTMLCanvasElement => {
    const out = document.createElement('canvas');
    if (quality === 'pixel') {
        paint(out, ICON_SIZE, src, view, quality, background);
        return out;
    }
    let size = ICON_SIZE * 8;
    let current = document.createElement('canvas');
    paint(current, size, src, view, quality, background);
    while (size > ICON_SIZE) {
        size /= 2;
        const next = document.createElement('canvas');
        next.width = size;
        next.height = size;
        const ctx = next.getContext('2d')!;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(current, 0, 0, size, size);
        current = next;
    }
    out.width = ICON_SIZE;
    out.height = ICON_SIZE;
    out.getContext('2d')!.drawImage(current, 0, 0);
    return out;
};

const canvasToBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
    new Promise((resolve, reject) =>
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create the PNG.'))), 'image/png')
    );

export default () => {
    const id = ServerContext.useStoreState((state) => state.server.data!.id);
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const serverName = ServerContext.useStoreState((state) => state.server.data!.name);
    const [canUpload] = usePermissions(['file.create']);
    const [canDelete] = usePermissions(['file.delete']);
    const { addError, addFlash, clearFlashes } = useFlash();

    const [currentIcon, setCurrentIcon] = useState<string | null>(null);
    const [loadingIcon, setLoadingIcon] = useState(true);
    const [motd, setMotd] = useState('&7A Minecraft Server');
    const [maxPlayers, setMaxPlayers] = useState('20');
    const [source, setSource] = useState<Source | null>(null);
    const [view, setView] = useState<View>(START_VIEW);
    const [quality, setQuality] = useState<Quality>('smooth');
    const [useBackground, setUseBackground] = useState(false);
    const [background, setBackground] = useState('#101522');
    const [editExact, setEditExact] = useState(false);
    const [resultUrl, setResultUrl] = useState<string | null>(null);
    const [dragOver, setDragOver] = useState(false);
    const [saving, setSaving] = useState(false);
    const [dialog, setDialog] = useState<'' | 'remove' | 'restart'>('');

    const fileInput = useRef<HTMLInputElement>(null);
    const stageRef = useRef<HTMLDivElement>(null);
    const stageCanvas = useRef<HTMLCanvasElement>(null);
    const drag = useRef<{ x: number; y: number; view: View; pointer: number } | null>(null);

    const isExact = !!source && source.file.type === 'image/png' && source.width === ICON_SIZE && source.height === ICON_SIZE;
    const useOriginal = isExact && !editExact;
    const bg = useBackground ? background : null;

    useEffect(() => {
        let url: string | null = null;
        setLoadingIcon(true);
        loadServerIcon(uuid)
            .then((value) => {
                url = value;
                setCurrentIcon(value);
            })
            .then(() => setLoadingIcon(false));
        getFileContents(uuid, '/server.properties')
            .then((content) => {
                const map = linesToMap(parseProperties(content));
                if (map['motd'] !== undefined) setMotd(toAmpersand(unescapeProperty(map['motd'])));
                if (map['max-players']) setMaxPlayers(map['max-players']);
            })
            .catch(() => undefined);
        return () => {
            if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
        };
    }, [uuid]);

    useEffect(
        () => () => {
            if (source) URL.revokeObjectURL(source.url);
        },
        [source]
    );

    const openFile = useCallback(
        (file: File | null | undefined) => {
            clearFlashes(FLASH);
            if (!file) return;
            if (!ACCEPT.split(',').includes(file.type)) {
                addError({ key: FLASH, message: 'Unsupported file type. Use PNG, JPG, WebP, GIF or BMP.' });
                return;
            }
            if (file.size > MAX_BYTES) {
                addError({ key: FLASH, message: `File is ${formatBytes(file.size)}. Maximum size is 20 MB.` });
                return;
            }
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                const next: Source = { img, url, file, width: img.naturalWidth, height: img.naturalHeight };
                setSource(next);
                setEditExact(false);
                setView(clampView(next, START_VIEW));
                setQuality(Math.max(next.width, next.height) <= 128 ? 'pixel' : 'smooth');
            };
            img.onerror = () => {
                URL.revokeObjectURL(url);
                addError({ key: FLASH, message: 'The selected file is not a valid image.' });
            };
            img.src = url;
        },
        [addError, clearFlashes]
    );

    useEffect(() => {
        const onPaste = (event: ClipboardEvent) => {
            const item = Array.from(event.clipboardData?.items || []).find((i) => i.type.startsWith('image/'));
            if (item) openFile(item.getAsFile());
        };
        window.addEventListener('paste', onPaste);
        return () => window.removeEventListener('paste', onPaste);
    }, [openFile]);

    useEffect(() => {
        const canvas = stageCanvas.current;
        const stage = stageRef.current;
        if (!canvas || !stage || !source || useOriginal) return;
        paint(canvas, Math.round(stage.clientWidth * (window.devicePixelRatio || 1)), source, view, quality, bg);
    }, [source, view, quality, bg, useOriginal]);

    useEffect(() => {
        if (!source) {
            setResultUrl(null);
            return;
        }
        setResultUrl(useOriginal ? source.url : renderIcon(source, view, quality, bg).toDataURL('image/png'));
    }, [source, view, quality, bg, useOriginal]);

    useEffect(() => {
        const stage = stageRef.current;
        if (!stage || !source || useOriginal) return;
        const onWheel = (event: WheelEvent) => {
            event.preventDefault();
            setView((prev) => {
                const zoom = Math.min(
                    MAX_ZOOM,
                    Math.max(minZoom(source, prev.rotation), prev.zoom * Math.exp(-event.deltaY * 0.0015))
                );
                return clampView(source, { ...prev, zoom });
            });
        };
        stage.addEventListener('wheel', onWheel, { passive: false });
        return () => stage.removeEventListener('wheel', onWheel);
    }, [source, useOriginal]);

    const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        if (!source) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, view, pointer: event.pointerId };
    };

    const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        const start = drag.current;
        const stage = stageRef.current;
        if (!start || !stage || !source || start.pointer !== event.pointerId) return;
        const size = stage.clientWidth || 1;
        setView(
            clampView(source, {
                ...start.view,
                x: start.view.x + (event.clientX - start.x) / size,
                y: start.view.y + (event.clientY - start.y) / size,
            })
        );
    };

    const endDrag = () => {
        drag.current = null;
    };

    const zoomMin = useMemo(() => (source ? minZoom(source, view.rotation) : 1), [source, view.rotation]);
    const setZoom = (zoom: number) => source && setView((prev) => clampView(source, { ...prev, zoom }));
    const fit = () => source && setView((prev) => clampView(source, { ...prev, zoom: minZoom(source, prev.rotation), x: 0, y: 0 }));
    const fill = () => source && setView((prev) => clampView(source, { ...prev, zoom: 1, x: 0, y: 0 }));
    const rotate = () =>
        source &&
        setView((prev) => {
            const rotation = (prev.rotation + 1) % 4;
            return clampView(source, { ...prev, rotation, zoom: Math.max(prev.zoom, minZoom(source, rotation)) });
        });
    const reset = () => source && setView(clampView(source, START_VIEW));

    const save = async () => {
        if (!source || !canUpload) return;
        clearFlashes(FLASH);
        setSaving(true);
        try {
            const png = useOriginal ? source.file : await canvasToBlob(renderIcon(source, view, quality, bg));
            await uploadServerIcon(uuid, png);
            if (currentIcon && currentIcon.startsWith('blob:')) URL.revokeObjectURL(currentIcon);
            setCurrentIcon(URL.createObjectURL(png));
            setSource(null);
            setView(START_VIEW);
            addFlash({ key: FLASH, type: 'success', message: 'Server icon saved. Restart the server to apply it.' });
        } catch (error) {
            addError({ key: FLASH, message: httpErrorToHuman(error as any) });
        }
        setSaving(false);
    };

    const remove = () => {
        setDialog('');
        clearFlashes(FLASH);
        setSaving(true);
        removeServerIcon(uuid)
            .then(() => {
                if (currentIcon && currentIcon.startsWith('blob:')) URL.revokeObjectURL(currentIcon);
                setCurrentIcon(null);
                addFlash({ key: FLASH, type: 'success', message: 'Server icon removed.' });
            })
            .catch((error) => addError({ key: FLASH, message: httpErrorToHuman(error) }))
            .then(() => setSaving(false));
    };

    const restart = () => {
        setDialog('');
        clearFlashes(FLASH);
        restartServer(uuid)
            .then(() => addFlash({ key: FLASH, type: 'success', message: 'Server is restarting.' }))
            .catch((error) => addError({ key: FLASH, message: httpErrorToHuman(error) }));
    };

    const previewIcon = resultUrl || currentIcon;
    const tool = (label: string, icon: string, onClick: () => void) => (
        <Tooltip content={label}>
            <button type={'button'} className={'vxm-icon-btn'} onClick={onClick} aria-label={label}>
                <i className={`bi ${icon}`} />
            </button>
        </Tooltip>
    );

    return (
        <ServerContentBlock title={'Server Icon'} showFlashKey={FLASH} className={isBxSkin() ? 'bx-tool-page' : undefined}>
            <McStyles />
            <Dialog.Confirm
                open={dialog === 'remove'}
                title={'Remove server icon'}
                confirm={'Remove'}
                onClose={() => setDialog('')}
                onConfirmed={remove}
            >
                This deletes server-icon.png from the server.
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
            <input
                ref={fileInput}
                type={'file'}
                accept={ACCEPT}
                style={{ display: 'none' }}
                onChange={(event) => {
                    openFile(event.target.files?.[0]);
                    event.target.value = '';
                }}
            />
            <div className={'vxm vh-config-page'}>
                <SpinnerOverlay visible={saving} />
                <div className={'vxm-bar'}>
                    {isBxSkin() ? (
                        <BxToolHead icon={'icon'} tone={'blue'} title={'Server Icon'} tag={'server-icon.png'} subtitle={'Upload, crop and preview the 64×64 picture shown next to your server.'} />
                    ) : (
                        <div className={'vh-config-crumbs'}>
                            / <Link to={`/server/${id}`}>home</Link> / container / <strong>server-icon.png</strong>
                        </div>
                    )}
                    <div className={'vxm-actions'}>
                        {source ? <span className={'vxm-dirty'}>Unsaved changes</span> : null}
                        {!source && currentIcon && canDelete ? (
                            <button type={'button'} className={'vxm-btn is-danger'} onClick={() => setDialog('remove')}>
                                <i className={'bi bi-trash3'} /> Remove
                            </button>
                        ) : null}
                        <Can action={'control.restart'}>
                            <button type={'button'} className={'vxm-btn'} onClick={() => setDialog('restart')}>
                                <i className={'bi bi-arrow-repeat'} /> Restart
                            </button>
                        </Can>
                        {source ? (
                            <button type={'button'} className={'vxm-btn'} onClick={() => setSource(null)} disabled={saving}>
                                Cancel
                            </button>
                        ) : null}
                        <button
                            type={'button'}
                            className={'vxm-btn is-primary'}
                            disabled={!source || !canUpload || saving}
                            onClick={save}
                        >
                            Save
                        </button>
                    </div>
                </div>

                <div className={'vxm-grid'} style={{ marginTop: 0 }}>
                    <section className={'vxm-card'}>
                        <div className={'vxm-card-head'}>
                            <h3 className={'vxm-title'}>Image</h3>
                            {source ? (
                                <button type={'button'} className={'vxm-btn'} onClick={() => fileInput.current?.click()}>
                                    <i className={'bi bi-upload'} /> Replace
                                </button>
                            ) : null}
                        </div>

                        {!source ? (
                            <div
                                className={`vxm-drop ${dragOver ? 'is-over' : ''}`}
                                role={'button'}
                                tabIndex={0}
                                onClick={() => canUpload && fileInput.current?.click()}
                                onKeyDown={(event) => event.key === 'Enter' && canUpload && fileInput.current?.click()}
                                onDragOver={(event) => {
                                    event.preventDefault();
                                    setDragOver(true);
                                }}
                                onDragLeave={() => setDragOver(false)}
                                onDrop={(event) => {
                                    event.preventDefault();
                                    setDragOver(false);
                                    if (canUpload) openFile(event.dataTransfer.files?.[0]);
                                }}
                            >
                                <i className={'bi bi-image'} />
                                {canUpload ? (
                                    <strong>
                                        Drop an image here or <u>browse</u>
                                    </strong>
                                ) : (
                                    <strong>You don&apos;t have permission to upload files</strong>
                                )}
                                <span>PNG, JPG, WebP, GIF or BMP · max 20 MB</span>
                            </div>
                        ) : (
                            <>
                                <div className={'vxm-filebar'}>
                                    <span className={'vxm-meta'}>
                                        <b>{source.file.name}</b> · {formatBytes(source.file.size)}
                                    </span>
                                    <span className={`vxm-tag ${isExact ? 'is-ok' : ''}`}>
                                        {source.width} × {source.height}
                                        {isExact ? '' : '  →  64 × 64'}
                                    </span>
                                </div>

                                {useOriginal ? (
                                    <div className={'vxm-still vxm-checker'}>
                                        <div style={{ textAlign: 'center' }}>
                                            <img src={source.url} alt={''} />
                                            <div style={{ marginTop: 14 }}>
                                                <button type={'button'} className={'vxm-btn'} onClick={() => setEditExact(true)}>
                                                    <i className={'bi bi-crop'} /> Edit
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        <div
                                            ref={stageRef}
                                            className={'vxm-stage vxm-checker'}
                                            onPointerDown={onPointerDown}
                                            onPointerMove={onPointerMove}
                                            onPointerUp={endDrag}
                                            onPointerCancel={endDrag}
                                        >
                                            <canvas ref={stageCanvas} />
                                            <div className={'vxm-stage-frame'} />
                                        </div>
                                        <div className={'vxm-zoom'}>
                                            <i className={'bi bi-zoom-out'} />
                                            <input
                                                type={'range'}
                                                min={zoomMin}
                                                max={MAX_ZOOM}
                                                step={0.01}
                                                value={view.zoom}
                                                onChange={(event) => setZoom(Number(event.target.value))}
                                                aria-label={'Zoom'}
                                            />
                                            <i className={'bi bi-zoom-in'} />
                                            <span className={'vxm-zoom-val'}>{Math.round(view.zoom * 100)}%</span>
                                        </div>
                                        <div className={'vxm-options'}>
                                            <div className={'vxm-tools'}>
                                                {tool('Fit', 'bi-arrows-angle-contract', fit)}
                                                {tool('Fill', 'bi-arrows-angle-expand', fill)}
                                                {tool('Rotate 90°', 'bi-arrow-clockwise', rotate)}
                                                {tool('Reset', 'bi-arrow-counterclockwise', reset)}
                                            </div>
                                            <div className={'vxm-actions'}>
                                                <Tooltip content={'Resampling'}>
                                                    <div className={'vxm-seg'}>
                                                        <button
                                                            type={'button'}
                                                            className={quality === 'smooth' ? 'is-active' : ''}
                                                            onClick={() => setQuality('smooth')}
                                                        >
                                                            Smooth
                                                        </button>
                                                        <button
                                                            type={'button'}
                                                            className={quality === 'pixel' ? 'is-active' : ''}
                                                            onClick={() => setQuality('pixel')}
                                                        >
                                                            Pixel
                                                        </button>
                                                    </div>
                                                </Tooltip>
                                                <Tooltip content={'Background'}>
                                                    <div className={'vxm-seg'}>
                                                        <button
                                                            type={'button'}
                                                            className={!useBackground ? 'is-active' : ''}
                                                            onClick={() => setUseBackground(false)}
                                                        >
                                                            None
                                                        </button>
                                                        <button
                                                            type={'button'}
                                                            className={useBackground ? 'is-active' : ''}
                                                            onClick={() => setUseBackground(true)}
                                                        >
                                                            Fill
                                                        </button>
                                                    </div>
                                                </Tooltip>
                                                {useBackground ? (
                                                    <input
                                                        className={'vxm-color'}
                                                        type={'color'}
                                                        value={background}
                                                        onChange={(event) => setBackground(event.target.value)}
                                                        aria-label={'Background colour'}
                                                    />
                                                ) : null}
                                            </div>
                                        </div>
                                    </>
                                )}
                            </>
                        )}
                    </section>

                    <div className={'vxm-stack'}>
                        <section className={'vxm-card'}>
                            <div className={'vxm-card-head'}>
                                <h3 className={'vxm-title'}>{source ? 'Output' : 'Current icon'}</h3>
                                {previewIcon ? <span className={'vxm-meta'}>PNG · 64 × 64</span> : null}
                            </div>
                            {previewIcon ? (
                                <div className={'vxm-out'}>
                                    <figure>
                                        <div className={'vxm-checker'}>
                                            <img src={previewIcon} width={64} height={64} alt={''} />
                                        </div>
                                        <figcaption>64 px</figcaption>
                                    </figure>
                                    <figure>
                                        <div className={'vxm-checker'}>
                                            <img src={previewIcon} width={128} height={128} alt={''} />
                                        </div>
                                        <figcaption>128 px</figcaption>
                                    </figure>
                                </div>
                            ) : (
                                <p className={'vxm-empty'}>{loadingIcon ? 'Loading…' : 'No icon set.'}</p>
                            )}
                        </section>
                        <section className={'vxm-card'}>
                            <div className={'vxm-card-head'}>
                                <h3 className={'vxm-title'}>Server list</h3>
                                <Link to={`/server/${id}/motd`} className={'vxm-btn'}>
                                    <i className={'bi bi-pencil'} /> MOTD
                                </Link>
                            </div>
                            <MotdPreview text={motd} serverName={serverName} iconUrl={previewIcon} maxPlayers={maxPlayers} />
                        </section>
                    </div>
                </div>
            </div>
        </ServerContentBlock>
    );
};
