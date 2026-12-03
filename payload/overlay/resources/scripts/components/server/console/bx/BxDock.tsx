import React, { useEffect, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ServerContext } from '@/state/server';
import { isBxSkin } from '@/components/server/console/bx/skin';
import {
    ChevronsLeftIcon,
    ChevronsRightIcon,
    CloseIcon,
    NotesIcon,
    TasksIcon,
} from '@/components/server/console/bx/BxIcons';

const readStorage = (key: string, fallback = '') => {
    try {
        return window.localStorage.getItem(key) ?? fallback;
    } catch {
        return fallback;
    }
};

const writeStorage = (key: string, value: string) => {
    try {
        window.localStorage.setItem(key, value);
    } catch {
        // Storage may be unavailable (private mode); notes then live for this visit only.
    }
};

export default () => {
    const id = ServerContext.useStoreState((state) => state.server.data?.id);
    const uuid = ServerContext.useStoreState((state) => state.server.data?.uuid);
    const status = ServerContext.useStoreState((state) => state.status.value);
    const [collapsed, setCollapsed] = useState(() => readStorage('bx-dock-collapsed') === '1');
    const [notesOpen, setNotesOpen] = useState(false);
    const [notes, setNotes] = useState('');
    const [saved, setSaved] = useState(true);
    const notesRef = useRef<HTMLTextAreaElement>(null);
    const [unread, setUnread] = useState<number>(() => (window as any).BxSupportUnread?.count || 0);

    useEffect(() => {
        const onUnread = (event: Event) => setUnread((event as CustomEvent<{ count: number }>).detail?.count || 0);
        window.addEventListener('bx:support-unread', onUnread);

        return () => window.removeEventListener('bx:support-unread', onUnread);
    }, []);

    useEffect(() => {
        if (uuid) setNotes(readStorage(`bx-notes-${uuid}`));
    }, [uuid]);

    useEffect(() => {
        if (!uuid || saved) return;
        const timeout = setTimeout(() => {
            writeStorage(`bx-notes-${uuid}`, notes);
            setSaved(true);
        }, 400);

        return () => clearTimeout(timeout);
    }, [notes, saved, uuid]);

    useEffect(() => {
        if (notesOpen) notesRef.current?.focus();
    }, [notesOpen]);

    useEffect(() => {
        writeStorage('bx-dock-collapsed', collapsed ? '1' : '0');
        if (collapsed) setNotesOpen(false);
    }, [collapsed]);

    if (!id || !isBxSkin()) return null;

    return (
        <div className={`bx-dock ${collapsed ? 'is-collapsed' : ''}`}>
            {notesOpen && !collapsed && (
                <div className={'bx-notes'} role={'dialog'} aria-label={'Server notes'}>
                    <div className={'bx-notes-head'}>
                        <strong>Notes</strong>
                        <span>{saved ? 'Saved in this browser' : 'Saving…'}</span>
                        <button type={'button'} onClick={() => setNotesOpen(false)} aria-label={'Close notes'}>
                            <CloseIcon />
                        </button>
                    </div>
                    <textarea
                        ref={notesRef}
                        value={notes}
                        placeholder={'Write anything you want to remember about this server…'}
                        onChange={(event) => {
                            setNotes(event.target.value);
                            setSaved(false);
                        }}
                        maxLength={20000}
                    />
                </div>
            )}
            <nav className={'bx-dock-bar'}>
                {!collapsed && (
                    <>
                        <NavLink to={`/server/${id}/console`} className={'bx-dock-item'}>
                            <span className={`bx-dot bx-dock-dot is-${status || 'offline'}`} />
                            Console
                        </NavLink>
                        <NavLink to={`/server/${id}/schedules`} className={'bx-dock-item'}>
                            <TasksIcon />
                            Tasks
                        </NavLink>
                        <button
                            type={'button'}
                            className={`bx-dock-item ${notesOpen ? 'active' : ''}`}
                            onClick={() => setNotesOpen((open) => !open)}
                        >
                            <NotesIcon />
                            Notes
                        </button>
                        <button
                            type={'button'}
                            className={'bx-dock-item bx-dock-help'}
                            onClick={() => {
                                setNotesOpen(false);
                                window.dispatchEvent(new CustomEvent('bx:support'));
                            }}
                            title={unread ? `${unread} new ${unread === 1 ? 'reply' : 'replies'} from support` : 'Support tickets'}
                        >
                            Help
                            {unread > 0 && <span className={'bx-dock-badge'}>{unread}</span>}
                        </button>
                    </>
                )}
                <button
                    type={'button'}
                    className={'bx-dock-item bx-dock-toggle'}
                    onClick={() => setCollapsed((value) => !value)}
                    aria-label={collapsed ? 'Expand toolbar' : 'Collapse toolbar'}
                    title={collapsed ? 'Expand toolbar' : 'Collapse toolbar'}
                >
                    {collapsed ? <ChevronsRightIcon /> : <ChevronsLeftIcon />}
                </button>
            </nav>
        </div>
    );
};
