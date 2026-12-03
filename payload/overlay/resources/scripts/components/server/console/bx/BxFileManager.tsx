import React, { memo, useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation, useRouteMatch } from 'react-router-dom';
import { differenceInHours, format, formatDistanceToNow } from 'date-fns';
import { join } from 'pathe';
import isEqual from 'react-fast-compare';
import { httpErrorToHuman } from '@/api/http';
import { FileObject } from '@/api/server/files/loadDirectory';
import { ServerContext } from '@/state/server';
import { useStoreActions } from '@/state/hooks';
import useFileManagerSwr from '@/plugins/useFileManagerSwr';
import { usePermissions } from '@/plugins/usePermissions';
import { encodePathSegments, hashToPath } from '@/helpers';
import { bytesToString } from '@/lib/formatters';
import Can from '@/components/elements/Can';
import Spinner from '@/components/elements/Spinner';
import ErrorBoundary from '@/components/elements/ErrorBoundary';
import { ServerError } from '@/components/elements/ScreenBlock';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import FileDropdownMenu from '@/components/server/files/FileDropdownMenu';
import SelectFileCheckbox, { FileActionCheckbox } from '@/components/server/files/SelectFileCheckbox';
import NewDirectoryButton from '@/components/server/files/NewDirectoryButton';
import UploadButton from '@/components/server/files/UploadButton';
import BinButton from '@/components/server/files/BinButton';
import FileManagerStatus from '@/components/server/files/FileManagerStatus';
import MassActionsBar from '@/components/server/files/MassActionsBar';

import BeforeContent from '@blueprint/components/Server/Files/Browse/BeforeContent';
import FileButtons from '@blueprint/components/Server/Files/Browse/FileButtons';
import AfterContent from '@blueprint/components/Server/Files/Browse/AfterContent';

type SortKey = 'name' | 'size' | 'date';
type Kind = 'folder' | 'file' | 'code' | 'archive' | 'image' | 'jar' | 'link';

const CODE = /\.(json|ya?ml|properties|toml|conf|cfg|ini|env|js|ts|sh|py|lua|sk|xml|html|css|txt|log|md|secret)$/i;
const IMAGE = /\.(png|jpe?g|gif|webp|svg|ico|bmp)$/i;

const kindOf = (file: FileObject): Kind => {
    if (file.isSymlink) return 'link';
    if (!file.isFile) return 'folder';
    if (/\.jar$/i.test(file.name)) return 'jar';
    if (file.isArchiveType()) return 'archive';
    if (IMAGE.test(file.name)) return 'image';
    if (CODE.test(file.name)) return 'code';

    return 'file';
};

const Icon = ({ children }: { children: React.ReactNode }) => (
    <svg
        viewBox={'0 0 24 24'}
        fill={'none'}
        stroke={'currentColor'}
        strokeWidth={2}
        strokeLinecap={'round'}
        strokeLinejoin={'round'}
        aria-hidden={'true'}
    >
        {children}
    </svg>
);

const FILE_SHAPE = (
    <>
        <path d={'M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z'} />
        <path d={'M14 2v6h6'} />
    </>
);

const KindIcon = ({ kind }: { kind: Kind }) => {
    switch (kind) {
        case 'folder':
            return (
                <Icon>
                    <path d={'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z'} />
                </Icon>
            );
        case 'code':
            return (
                <Icon>
                    {FILE_SHAPE}
                    <path d={'m10 13-2 2 2 2'} />
                    <path d={'m14 17 2-2-2-2'} />
                </Icon>
            );
        case 'archive':
            return (
                <Icon>
                    {FILE_SHAPE}
                    <path d={'M10 9h1'} />
                    <path d={'M10 12h1'} />
                    <path d={'M10 15h1'} />
                    <rect x={'9'} y={'17'} width={'3'} height={'3'} rx={'0.5'} />
                </Icon>
            );
        case 'image':
            return (
                <Icon>
                    {FILE_SHAPE}
                    <circle cx={'10'} cy={'12'} r={'2'} />
                    <path d={'m20 17-1.1-1.1a2 2 0 0 0-2.8 0L10 22'} />
                </Icon>
            );
        case 'jar':
            return (
                <Icon>
                    <path d={'M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z'} />
                    <path d={'m3.3 7 8.7 5 8.7-5'} />
                    <path d={'M12 22V12'} />
                </Icon>
            );
        case 'link':
            return (
                <Icon>
                    <path d={'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71'} />
                    <path d={'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'} />
                </Icon>
            );
        default:
            return (
                <Icon>
                    {FILE_SHAPE}
                    <path d={'M16 13H8'} />
                    <path d={'M16 17H8'} />
                    <path d={'M10 9H8'} />
                </Icon>
            );
    }
};

const modified = (date: Date) =>
    Math.abs(differenceInHours(date, new Date())) > 48
        ? format(date, 'MMM do, yyyy h:mma')
        : formatDistanceToNow(date, { addSuffix: true });

/* ------------------------------------------------------------------ row */

const RowLink = ({ file, children }: { file: FileObject; children: React.ReactNode }) => {
    const [canRead] = usePermissions(['file.read']);
    const [canReadContents] = usePermissions(['file.read-content']);
    const directory = ServerContext.useStoreState((state) => state.files.directory);
    const match = useRouteMatch();

    const blocked = (file.isFile && (!file.isEditable() || !canReadContents)) || (!file.isFile && !canRead);
    if (blocked) return <div className={'bxf-row-main is-static'}>{children}</div>;

    return (
        <NavLink
            className={'bxf-row-main'}
            to={`${match.url}${file.isFile ? '/edit' : ''}#${encodePathSegments(join(directory, file.name))}`}
        >
            {children}
        </NavLink>
    );
};

const FileRow = memo(
    ({ file, selected }: { file: FileObject; selected: boolean }) => {
        const kind = kindOf(file);

        return (
            <div
                className={`bxf-row ${selected ? 'is-selected' : ''}`}
                onContextMenu={(event) => {
                    event.preventDefault();
                    window.dispatchEvent(new CustomEvent(`pterodactyl:files:ctx:${file.key}`, { detail: event.clientX }));
                }}
            >
                <div className={'bxf-check'}>
                    <SelectFileCheckbox name={file.name} />
                </div>
                <RowLink file={file}>
                    <span className={'bxf-name'}>
                        <span className={`bxf-icon kind-${kind}`}>
                            <KindIcon kind={kind} />
                        </span>
                        <span className={'bxf-name-text'} title={file.name}>
                            {file.name}
                        </span>
                        {file.isSymlink && <span className={'bxf-tag'}>Link</span>}
                    </span>
                    <span className={'bxf-size'}>{file.isFile ? bytesToString(file.size) : ''}</span>
                    <span className={'bxf-date'} title={format(file.modifiedAt, 'PPpp')}>
                        {modified(file.modifiedAt)}
                    </span>
                </RowLink>
                <div className={'bxf-menu'}>
                    <FileDropdownMenu file={file} />
                </div>
            </div>
        );
    },
    (prev, next) => {
        /* eslint-disable @typescript-eslint/no-unused-vars */
        const { isArchiveType, isEditable, ...a } = prev.file;
        const { isArchiveType: b1, isEditable: b2, ...b } = next.file;
        /* eslint-enable @typescript-eslint/no-unused-vars */

        return prev.selected === next.selected && isEqual(a, b);
    }
);

/* ----------------------------------------------------------- breadcrumbs */

const Crumbs = () => {
    const id = ServerContext.useStoreState((state) => state.server.data!.id);
    const directory = ServerContext.useStoreState((state) => state.files.directory);
    const parts = directory.split('/').filter(Boolean);

    return (
        <nav className={'bxf-crumbs'} aria-label={'Current folder'}>
            <NavLink to={`/server/${id}/files`} className={'bxf-crumb-home'} aria-label={'Home folder'}>
                <Icon>
                    <path d={'M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z'} />
                </Icon>
            </NavLink>
            <Icon>
                <path d={'m9 18 6-6-6-6'} />
            </Icon>
            {parts.length ? (
                <NavLink to={`/server/${id}/files`} className={'bxf-crumb'}>
                    container
                </NavLink>
            ) : (
                <span className={'bxf-crumb is-current'}>container</span>
            )}
            {parts.map((part, index) => {
                const last = index === parts.length - 1;
                const path = `/${parts.slice(0, index + 1).join('/')}`;

                return (
                    <React.Fragment key={path}>
                        <Icon>
                            <path d={'m9 18 6-6-6-6'} />
                        </Icon>
                        {last ? (
                            <span className={'bxf-crumb is-current'}>{part}</span>
                        ) : (
                            <NavLink to={`/server/${id}/files#${encodePathSegments(path)}`} className={'bxf-crumb'}>
                                {part}
                            </NavLink>
                        )}
                    </React.Fragment>
                );
            })}
        </nav>
    );
};

/* -------------------------------------------------------------- manager */

export default () => {
    const id = ServerContext.useStoreState((state) => state.server.data!.id);
    const { hash } = useLocation();
    const { data: files, error, mutate } = useFileManagerSwr();
    const directory = ServerContext.useStoreState((state) => state.files.directory);
    const selectedFiles = ServerContext.useStoreState((state) => state.files.selectedFiles);
    const clearFlashes = useStoreActions((actions) => actions.flashes.clearFlashes);
    const setDirectory = ServerContext.useStoreActions((actions) => actions.files.setDirectory);
    const setSelectedFiles = ServerContext.useStoreActions((actions) => actions.files.setSelectedFiles);
    const [query, setQuery] = useState('');
    const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'name', dir: 1 });

    useEffect(() => {
        clearFlashes('files');
        setSelectedFiles([]);
        setDirectory(hashToPath(hash));
    }, [hash]);

    useEffect(() => {
        mutate();
        setQuery('');
    }, [directory]);

    const visible = useMemo(() => {
        if (!files) return [];
        const term = query.trim().toLowerCase();
        const seen = new Set<string>();
        const list = files.slice(0, 250).filter((file) => {
            if (seen.has(file.name)) return false;
            seen.add(file.name);

            return !term || file.name.toLowerCase().includes(term);
        });

        return list.sort((a, b) => {
            // Folders always come first, like a desktop file manager.
            if (a.isFile !== b.isFile) return a.isFile ? 1 : -1;
            let result = 0;
            if (sort.key === 'size') result = (a.isFile ? a.size : 0) - (b.isFile ? b.size : 0);
            else if (sort.key === 'date') result = a.modifiedAt.getTime() - b.modifiedAt.getTime();
            else result = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });

            return result * sort.dir || a.name.localeCompare(b.name);
        });
    }, [files, query, sort]);

    const selected = useMemo(() => new Set(selectedFiles), [selectedFiles]);
    const allSelected = visible.length > 0 && visible.every((file) => selected.has(file.name));
    const folders = visible.filter((file) => !file.isFile).length;
    const totalSize = visible.reduce((sum, file) => sum + (file.isFile ? file.size : 0), 0);

    const toggleSort = (key: SortKey) =>
        setSort((current) =>
            current.key === key ? { key, dir: current.dir === 1 ? -1 : 1 } : { key, dir: key === 'name' ? 1 : -1 }
        );

    const sortHeader = (name: SortKey, label: string, align?: 'right') => (
        <button
            type={'button'}
            className={`bxf-sort ${sort.key === name ? 'is-active' : ''} ${align === 'right' ? 'is-right' : ''}`}
            onClick={() => toggleSort(name)}
            aria-label={`Sort by ${label}`}
        >
            {label}
            <Icon>{sort.key === name && sort.dir === -1 ? <path d={'M12 19V5m-6 6 6-6 6 6'} /> : <path d={'M12 5v14m6-6-6 6-6-6'} />}</Icon>
        </button>
    );

    if (error) {
        return <ServerError message={httpErrorToHuman(error)} onRetry={() => mutate()} />;
    }

    return (
        <ServerContentBlock title={'File Manager'} showFlashKey={'files'} className={'bx-files-page'}>
            <ErrorBoundary>
                <BeforeContent />
                <header className={'bxf-head'}>
                    <span className={'bxf-head-icon'}>
                        <Icon>
                            <path d={'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z'} />
                        </Icon>
                    </span>
                    <h1>File Manager</h1>
                </header>

                <section className={'bxf-panel'}>
                    <div className={'bxf-top'}>
                        <div className={'bxf-top-left'}>
                            <label className={'bxf-search'}>
                                <Icon>
                                    <circle cx={'11'} cy={'11'} r={'7'} />
                                    <path d={'m20 20-3.5-3.5'} />
                                </Icon>
                                <input
                                    value={query}
                                    onChange={(event) => setQuery(event.target.value)}
                                    placeholder={'Search this folder…'}
                                    aria-label={'Search files in this folder'}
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
                            <Crumbs />
                        </div>
                        <Can action={'file.create'}>
                            <div className={'bxf-toolbar'}>
                                <FileButtons />
                                <NewDirectoryButton />
                                <UploadButton />
                                <NavLink to={`/server/${id}/files/new${window.location.hash}`} className={'bxf-new'}>
                                    <Icon>
                                        {FILE_SHAPE}
                                        <path d={'M12 12v6'} />
                                        <path d={'M9 15h6'} />
                                    </Icon>
                                    New file
                                </NavLink>
                                <BinButton />
                            </div>
                        </Can>
                    </div>

                    <div className={'bxf-status'}>
                        <FileManagerStatus />
                    </div>

                    <div className={'bxf-table'} role={'table'} aria-label={'Files'}>
                        <div className={'bxf-thead'} role={'row'}>
                            <div className={'bxf-check'}>
                                <FileActionCheckbox
                                    type={'checkbox'}
                                    checked={allSelected}
                                    onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                                        setSelectedFiles(event.currentTarget.checked ? visible.map((file) => file.name) : [])
                                    }
                                    aria-label={'Select all'}
                                />
                            </div>
                            <div className={'bxf-thead-cols'}>
                                {sortHeader('name', 'Name')}
                                {sortHeader('size', 'Size', 'right')}
                                {sortHeader('date', 'Modified', 'right')}
                            </div>
                            <div />
                        </div>

                        {!files ? (
                            <div className={'bxf-loading'}>
                                <Spinner size={'large'} centered />
                            </div>
                        ) : !visible.length ? (
                            <div className={'bxf-empty'}>
                                <span className={'bxf-empty-icon'}>
                                    <KindIcon kind={'folder'} />
                                </span>
                                <h3>{query ? `Nothing matches "${query}"` : 'This folder is empty'}</h3>
                                <p>{query ? 'Try a different name.' : 'Upload files or create a new file or folder to get started.'}</p>
                            </div>
                        ) : (
                            <>
                                {files.length > 250 && (
                                    <div className={'bxf-limit'}>
                                        This folder is too large to show in the browser, so only the first 250 items are listed.
                                    </div>
                                )}
                                {visible.map((file) => (
                                    <FileRow key={file.key} file={file} selected={selected.has(file.name)} />
                                ))}
                            </>
                        )}
                    </div>

                    {!!files && !!visible.length && (
                        <footer className={'bxf-foot'}>
                            <span>
                                {folders} {folders === 1 ? 'folder' : 'folders'} · {visible.length - folders}{' '}
                                {visible.length - folders === 1 ? 'file' : 'files'}
                            </span>
                            <span>{bytesToString(totalSize)} in this folder</span>
                        </footer>
                    )}
                </section>
                <MassActionsBar />
                <AfterContent />
            </ErrorBoundary>
        </ServerContentBlock>
    );
};
