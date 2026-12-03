import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { format, formatDistanceToNowStrict, isToday, isYesterday } from 'date-fns';
import { httpErrorToHuman } from '@/api/http';
import { isBxSkin } from '@/components/server/console/bx/skin';
import {
    closeTicket,
    createTicket,
    getServerName,
    getTicket,
    listMyServers,
    listTickets,
    replyToTicket,
    Ticket,
    TicketCategory,
    TicketMessage,
    TicketPriority,
} from '@/components/server/console/bx/supportApi';

type View = { name: 'list' } | { name: 'new' } | { name: 'thread'; id: number };

export interface SupportUnreadDetail {
    count: number;
    items: { id: number; subject: string }[];
}

const CATEGORIES: { value: TicketCategory; label: string; hint: string; icon: React.ReactNode }[] = [
    {
        value: 'technical',
        label: 'Technical',
        hint: 'Crashes, lag, errors',
        icon: <path d={'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z'} />,
    },
    {
        value: 'server',
        label: 'Server Issue',
        hint: "Won't start, files, data",
        icon: (
            <>
                <rect x={'3'} y={'4'} width={'18'} height={'7'} rx={'2'} />
                <rect x={'3'} y={'13'} width={'18'} height={'7'} rx={'2'} />
                <path d={'M7 7.5h.01'} />
                <path d={'M7 16.5h.01'} />
            </>
        ),
    },
    {
        value: 'billing',
        label: 'Billing',
        hint: 'Payments, upgrades',
        icon: (
            <>
                <rect x={'2'} y={'5'} width={'20'} height={'14'} rx={'2'} />
                <path d={'M2 10h20'} />
                <path d={'M6 15h4'} />
            </>
        ),
    },
    {
        value: 'general',
        label: 'General',
        hint: 'Anything else',
        icon: (
            <>
                <circle cx={'12'} cy={'12'} r={'10'} />
                <path d={'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3'} />
                <path d={'M12 17h.01'} />
            </>
        ),
    },
];

const PRIORITIES: { value: TicketPriority; label: string }[] = [
    { value: 'low', label: 'Low' },
    { value: 'normal', label: 'Normal' },
    { value: 'high', label: 'High' },
    { value: 'urgent', label: 'Urgent' },
];

const STATUS_LABEL: Record<string, string> = { open: 'Awaiting staff', answered: 'Staff replied', closed: 'Closed' };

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

const ago = (date: Date) => {
    const seconds = (Date.now() - date.getTime()) / 1000;
    if (seconds < 45) return 'just now';

    return `${formatDistanceToNowStrict(date)} ago`;
};

const dayLabel = (date: Date) => (isToday(date) ? 'Today' : isYesterday(date) ? 'Yesterday' : format(date, 'd MMM yyyy'));

const currentServerId = () => {
    const match = window.location.pathname.match(/^\/server\/([a-z0-9-]+)/i);

    return match ? match[1] : null;
};

const announce = (tickets: Ticket[]) => {
    const unread = tickets.filter((ticket) => ticket.unread);
    const detail: SupportUnreadDetail = {
        count: unread.length,
        items: unread.slice(0, 6).map((ticket) => ({ id: ticket.id, subject: ticket.subject })),
    };
    (window as any).BxSupportUnread = detail;
    window.dispatchEvent(new CustomEvent<SupportUnreadDetail>('bx:support-unread', { detail }));
};

const LifeRing = () => (
    <Icon>
        <circle cx={'12'} cy={'12'} r={'10'} />
        <circle cx={'12'} cy={'12'} r={'4'} />
        <path d={'m4.93 4.93 4.24 4.24'} />
        <path d={'m14.83 9.17 4.24-4.24'} />
        <path d={'m14.83 14.83 4.24 4.24'} />
        <path d={'m9.17 14.83-4.24 4.24'} />
    </Icon>
);

/* ------------------------------------------------------------------ list */

const TicketList = ({
    tickets,
    loading,
    error,
    onOpen,
    onNew,
}: {
    tickets: Ticket[];
    loading: boolean;
    error: string | null;
    onOpen: (id: number) => void;
    onNew: () => void;
}) => {
    const [filter, setFilter] = useState<'active' | 'closed'>('active');
    const active = tickets.filter((ticket) => ticket.status !== 'closed');
    const closed = tickets.filter((ticket) => ticket.status === 'closed');
    const shown = filter === 'active' ? active : closed;

    return (
        <div className={'bxs-body bxs-list'}>
            <button type={'button'} className={'bxs-new'} onClick={onNew}>
                <span className={'bxs-new-icon'}>
                    <Icon>
                        <path d={'M12 5v14'} />
                        <path d={'M5 12h14'} />
                    </Icon>
                </span>
                <span className={'bxs-new-copy'}>
                    <strong>Open a new ticket</strong>
                    <small>Tell us what's wrong and we'll reply right here.</small>
                </span>
                <Icon className={'bxs-new-arrow'}>
                    <path d={'m9 18 6-6-6-6'} />
                </Icon>
            </button>

            <div className={'bxs-filter'} role={'tablist'}>
                <button
                    type={'button'}
                    role={'tab'}
                    aria-selected={filter === 'active'}
                    className={filter === 'active' ? 'is-active' : ''}
                    onClick={() => setFilter('active')}
                >
                    Active <em>{active.length}</em>
                </button>
                <button
                    type={'button'}
                    role={'tab'}
                    aria-selected={filter === 'closed'}
                    className={filter === 'closed' ? 'is-active' : ''}
                    onClick={() => setFilter('closed')}
                >
                    Closed <em>{closed.length}</em>
                </button>
            </div>

            {error && <div className={'bxs-alert'}>{error}</div>}

            {loading && tickets.length === 0 ? (
                <div className={'bxs-skeletons'}>
                    {[0, 1, 2].map((i) => (
                        <div key={i} className={'bxs-skeleton'} />
                    ))}
                </div>
            ) : shown.length === 0 ? (
                <div className={'bxs-empty'}>
                    <div className={'bxs-empty-art'}>
                        <LifeRing />
                    </div>
                    <h4>{filter === 'active' ? 'No open tickets' : 'No closed tickets'}</h4>
                    <p>
                        {filter === 'active'
                            ? 'Need a hand? Open a ticket and our team will get back to you here.'
                            : 'Tickets you or our team close will appear here.'}
                    </p>
                </div>
            ) : (
                <ul className={'bxs-tickets'}>
                    {shown.map((ticket) => (
                        <li key={ticket.id}>
                            <button
                                type={'button'}
                                className={`bxs-ticket ${ticket.unread ? 'is-unread' : ''}`}
                                onClick={() => onOpen(ticket.id)}
                            >
                                <div className={'bxs-ticket-top'}>
                                    <span className={'bxs-ticket-id'}>#{ticket.id}</span>
                                    <span className={`bxs-status st-${ticket.status}`}>{STATUS_LABEL[ticket.status]}</span>
                                    <span className={'bxs-ticket-time'}>{ago(ticket.lastReplyAt)}</span>
                                </div>
                                <strong className={'bxs-ticket-subject'}>
                                    {ticket.unread && <span className={'bxs-unread-dot'} aria-label={'New reply'} />}
                                    {ticket.subject}
                                </strong>
                                {ticket.preview && (
                                    <p className={'bxs-ticket-preview'}>
                                        {ticket.previewIsStaff && <b>Staff: </b>}
                                        {ticket.preview}
                                    </p>
                                )}
                                {ticket.server && <span className={'bxs-server-chip'}>{ticket.server.name}</span>}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

/* ------------------------------------------------------------------- new */

const NewTicketForm = ({ onCreated, onCancel }: { onCreated: (id: number) => void; onCancel: () => void }) => {
    const [category, setCategory] = useState<TicketCategory>('technical');
    const [priority, setPriority] = useState<TicketPriority>('normal');
    const [server, setServer] = useState<string>(() => currentServerId() || '');
    const [servers, setServers] = useState<{ identifier: string; name: string }[]>([]);
    const [subject, setSubject] = useState('');
    const [message, setMessage] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const subjectRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        subjectRef.current?.focus();
        let cancelled = false;
        const here = currentServerId();
        listMyServers()
            .then(async (list) => {
                if (here && !list.some((item) => item.identifier === here)) {
                    const name = await getServerName(here);
                    if (name) list = [{ identifier: here, name }, ...list];
                }
                if (!cancelled) setServers(list);
            })
            .catch(() => undefined);

        return () => {
            cancelled = true;
        };
    }, []);

    const valid = subject.trim().length >= 4 && message.trim().length >= 10;

    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!valid || submitting) return;
        setSubmitting(true);
        setError(null);
        createTicket({ subject: subject.trim(), category, priority, server: server || null, message: message.trim() })
            .then(({ ticket }) => onCreated(ticket.id))
            .catch((err) => {
                setError(httpErrorToHuman(err));
                setSubmitting(false);
            });
    };

    return (
        <form className={'bxs-body bxs-form'} onSubmit={submit}>
            <div className={'bxs-field'}>
                <span className={'bxs-label'}>What do you need help with?</span>
                <div className={'bxs-categories'}>
                    {CATEGORIES.map((item) => (
                        <button
                            type={'button'}
                            key={item.value}
                            className={`bxs-category ${category === item.value ? 'is-active' : ''}`}
                            onClick={() => setCategory(item.value)}
                            aria-pressed={category === item.value}
                        >
                            <span className={'bxs-category-icon'}>
                                <Icon>{item.icon}</Icon>
                            </span>
                            <strong>{item.label}</strong>
                            <small>{item.hint}</small>
                        </button>
                    ))}
                </div>
            </div>

            <div className={'bxs-grid-2'}>
                <label className={'bxs-field'}>
                    <span className={'bxs-label'}>Server</span>
                    <span className={'bxs-select'}>
                        <select value={server} onChange={(event) => setServer(event.target.value)}>
                            <option value={''}>Not about a server</option>
                            {servers.map((item) => (
                                <option key={item.identifier} value={item.identifier}>
                                    {item.name}
                                </option>
                            ))}
                            {server && !servers.some((item) => item.identifier === server) && (
                                <option value={server}>This server</option>
                            )}
                        </select>
                        <Icon>
                            <path d={'m6 9 6 6 6-6'} />
                        </Icon>
                    </span>
                </label>
                <div className={'bxs-field'}>
                    <span className={'bxs-label'}>Priority</span>
                    <div className={'bxs-segment'} role={'radiogroup'} aria-label={'Priority'}>
                        {PRIORITIES.map((item) => (
                            <button
                                type={'button'}
                                key={item.value}
                                role={'radio'}
                                aria-checked={priority === item.value}
                                className={`pri-${item.value} ${priority === item.value ? 'is-active' : ''}`}
                                onClick={() => setPriority(item.value)}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            <label className={'bxs-field'}>
                <span className={'bxs-label'}>Subject</span>
                <input
                    ref={subjectRef}
                    className={'bxs-input'}
                    value={subject}
                    maxLength={150}
                    placeholder={'e.g. Server crashes when players join'}
                    onChange={(event) => setSubject(event.target.value)}
                />
            </label>

            <label className={'bxs-field'}>
                <span className={'bxs-label'}>
                    Message
                    <em className={message.length > 4800 ? 'is-warn' : ''}>{message.length} / 5000</em>
                </span>
                <textarea
                    className={'bxs-input bxs-textarea'}
                    value={message}
                    maxLength={5000}
                    placeholder={'Describe the problem: what happened, when it started, and any error you saw.'}
                    onChange={(event) => setMessage(event.target.value)}
                />
            </label>

            {error && <div className={'bxs-alert'}>{error}</div>}

            <div className={'bxs-form-foot'}>
                <button type={'button'} className={'bxs-btn bxs-btn-ghost'} onClick={onCancel}>
                    Cancel
                </button>
                <button type={'submit'} className={'bxs-btn bxs-btn-primary'} disabled={!valid || submitting}>
                    {submitting ? <span className={'bxs-spinner'} /> : (
                        <Icon>
                            <path d={'m22 2-7 20-4-9-9-4Z'} />
                            <path d={'M22 2 11 13'} />
                        </Icon>
                    )}
                    {submitting ? 'Sending…' : 'Submit ticket'}
                </button>
            </div>
        </form>
    );
};

/* ---------------------------------------------------------------- thread */

const Thread = ({
    id,
    onLoaded,
    onBack,
}: {
    id: number;
    onLoaded: (ticket: Ticket) => void;
    onBack: () => void;
}) => {
    const [ticket, setTicket] = useState<Ticket | null>(null);
    const [messages, setMessages] = useState<TicketMessage[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [draft, setDraft] = useState('');
    const [sending, setSending] = useState(false);
    const [closing, setClosing] = useState(false);
    const scroller = useRef<HTMLDivElement>(null);
    const composer = useRef<HTMLTextAreaElement>(null);
    const lastCount = useRef(0);

    const apply = useCallback(
        (data: { ticket: Ticket; messages: TicketMessage[] }) => {
            setTicket(data.ticket);
            setMessages(data.messages);
            onLoaded(data.ticket);
        },
        [onLoaded]
    );

    useEffect(() => {
        let cancelled = false;
        const load = () =>
            getTicket(id)
                .then((data) => {
                    if (!cancelled) {
                        apply(data);
                        setError(null);
                    }
                })
                .catch((err) => !cancelled && setError(httpErrorToHuman(err)));
        load();
        const interval = setInterval(load, 10000);

        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [id]);

    useLayoutEffect(() => {
        if (messages.length !== lastCount.current && scroller.current) {
            scroller.current.scrollTop = scroller.current.scrollHeight;
            lastCount.current = messages.length;
        }
    }, [messages.length]);

    useLayoutEffect(() => {
        const box = composer.current;
        if (!box) return;
        box.style.height = 'auto';
        box.style.height = `${Math.min(Math.max(box.scrollHeight, 38), 180)}px`;
    }, [draft]);

    const send = () => {
        const text = draft.trim();
        if (!text || sending) return;
        setSending(true);
        replyToTicket(id, text)
            .then((data) => {
                apply(data);
                setDraft('');
                setError(null);
            })
            .catch((err) => setError(httpErrorToHuman(err)))
            .then(() => setSending(false));
    };

    const close = () => {
        if (closing) return;
        setClosing(true);
        closeTicket(id)
            .then(apply)
            .catch((err) => setError(httpErrorToHuman(err)))
            .then(() => setClosing(false));
    };

    let lastDay = '';

    return (
        <div className={'bxs-thread'}>
            <div className={'bxs-thread-head'}>
                <button type={'button'} className={'bxs-icon-btn'} onClick={onBack} aria-label={'Back to tickets'}>
                    <Icon>
                        <path d={'m15 18-6-6 6-6'} />
                    </Icon>
                </button>
                <div className={'bxs-thread-title'}>
                    <strong title={ticket?.subject}>{ticket ? ticket.subject : 'Loading…'}</strong>
                    {ticket && (
                        <span>
                            #{ticket.id}
                            {ticket.server && <> · {ticket.server.name}</>}
                        </span>
                    )}
                </div>
                {ticket && <span className={`bxs-status st-${ticket.status}`}>{STATUS_LABEL[ticket.status]}</span>}
            </div>

            <div className={'bxs-messages'} ref={scroller}>
                {!ticket && !error && (
                    <div className={'bxs-skeletons'}>
                        <div className={'bxs-skeleton is-bubble'} />
                        <div className={'bxs-skeleton is-bubble is-right'} />
                    </div>
                )}
                {messages.map((message) => {
                    const day = dayLabel(message.createdAt);
                    const showDay = day !== lastDay;
                    lastDay = day;

                    return (
                        <React.Fragment key={message.id}>
                            {showDay && <div className={'bxs-day'}>{day}</div>}
                            <div className={`bxs-msg ${message.isStaff ? 'is-staff' : 'is-me'}`}>
                                {message.isStaff && <span className={'bxs-avatar'}>{message.author.charAt(0)}</span>}
                                <div className={'bxs-msg-body'}>
                                    <div className={'bxs-msg-meta'}>
                                        <strong>{message.isStaff ? message.author : 'You'}</strong>
                                        {message.isStaff && <span className={'bxs-role'}>Staff</span>}
                                        <time title={format(message.createdAt, 'PPpp')}>
                                            {format(message.createdAt, 'h:mm a')}
                                        </time>
                                    </div>
                                    <div className={'bxs-bubble'}>{message.message}</div>
                                </div>
                            </div>
                        </React.Fragment>
                    );
                })}
                {ticket && ticket.status === 'open' && messages.length > 0 && !messages[messages.length - 1].isStaff && (
                    <div className={'bxs-waiting'}>
                        <span className={'bxs-typing'}>
                            <i />
                            <i />
                            <i />
                        </span>
                        Our team has your message and will reply here.
                    </div>
                )}
            </div>

            {error && <div className={'bxs-alert bxs-alert-inline'}>{error}</div>}

            <div className={'bxs-composer'}>
                {ticket?.status === 'closed' && (
                    <div className={'bxs-closed'}>
                        <Icon>
                            <rect x={'3'} y={'11'} width={'18'} height={'11'} rx={'2'} />
                            <path d={'M7 11V7a5 5 0 0 1 10 0v4'} />
                        </Icon>
                        This ticket is closed. Send a message to reopen it.
                    </div>
                )}
                <div className={'bxs-composer-row'}>
                    <textarea
                        ref={composer}
                        value={draft}
                        maxLength={5000}
                        rows={1}
                        placeholder={'Write a reply…'}
                        onChange={(event) => setDraft(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                                event.preventDefault();
                                send();
                            }
                        }}
                    />
                    <button
                        type={'button'}
                        className={'bxs-send'}
                        onClick={send}
                        disabled={!draft.trim() || sending}
                        aria-label={'Send reply'}
                        title={'Send (Ctrl + Enter)'}
                    >
                        {sending ? <span className={'bxs-spinner'} /> : (
                            <Icon>
                                <path d={'m22 2-7 20-4-9-9-4Z'} />
                                <path d={'M22 2 11 13'} />
                            </Icon>
                        )}
                    </button>
                </div>
                <div className={'bxs-composer-foot'}>
                    <small>Ctrl + Enter to send</small>
                    {ticket && ticket.status !== 'closed' && (
                        <button type={'button'} className={'bxs-link-btn'} onClick={close} disabled={closing}>
                            {closing ? 'Closing…' : 'Close ticket'}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

/* ---------------------------------------------------------------- drawer */

const Drawer = () => {
    const [open, setOpen] = useState(false);
    const [view, setView] = useState<View>({ name: 'list' });
    const [tickets, setTickets] = useState<Ticket[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const panel = useRef<HTMLDivElement>(null);

    const refresh = useCallback(() => {
        setLoading(true);

        return listTickets()
            .then(({ tickets }) => {
                setTickets(tickets);
                setError(null);
                announce(tickets);
            })
            .catch((err) => setError(httpErrorToHuman(err)))
            .then(() => setLoading(false));
    }, []);

    // Background check for staff replies, so the dock badge and the bell stay current.
    useEffect(() => {
        refresh();
        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') refresh();
        }, 60000);

        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        const onOpen = (event: Event) => {
            const detail = (event as CustomEvent<{ ticket?: number; view?: 'new' | 'list' }>).detail || {};
            setOpen(true);
            if (detail.ticket) setView({ name: 'thread', id: detail.ticket });
            else if (detail.view === 'new') setView({ name: 'new' });
            else setView((current) => (current.name === 'thread' ? current : { name: 'list' }));
        };
        window.addEventListener('bx:support', onOpen);

        return () => window.removeEventListener('bx:support', onOpen);
    }, []);

    useEffect(() => {
        if (!open) return;
        refresh();
        const interval = setInterval(refresh, 30000);
        const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
        document.addEventListener('keydown', onKey);
        panel.current?.focus();

        return () => {
            clearInterval(interval);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const onThreadLoaded = useCallback((ticket: Ticket) => {
        setTickets((current) => {
            const next = current.some((item) => item.id === ticket.id)
                ? current.map((item) => (item.id === ticket.id ? { ...ticket, unread: false } : item))
                : [{ ...ticket, unread: false }, ...current];
            announce(next);

            return next;
        });
    }, []);

    const unreadCount = tickets.filter((ticket) => ticket.unread).length;

    const title = useMemo(() => {
        if (view.name === 'new') return { main: 'New ticket', sub: 'Our team replies right here in the panel.' };

        return { main: 'Support Center', sub: 'Talk to the VolyxHost team without leaving the panel.' };
    }, [view.name]);

    return (
        <>
            {/* Phones have no dock or top bar, so they get a floating Help button instead. */}
            <button
                type={'button'}
                className={`bxs-fab ${open ? 'is-hidden' : ''}`}
                onClick={() => setOpen(true)}
                aria-label={'Open support'}
            >
                <LifeRing />
                {unreadCount > 0 && <span className={'bxs-fab-badge'}>{unreadCount}</span>}
            </button>
            <div className={`bxs-root ${open ? 'is-open' : ''}`} aria-hidden={!open}>
                <div className={'bxs-backdrop'} onClick={() => setOpen(false)} />
                <aside
                    className={'bxs-panel'}
                    role={'dialog'}
                    aria-modal={'true'}
                    aria-label={'Support tickets'}
                    tabIndex={-1}
                    ref={panel}
                >
                    {view.name !== 'thread' && (
                        <header className={'bxs-head'}>
                            {view.name === 'new' ? (
                                <button
                                    type={'button'}
                                    className={'bxs-icon-btn'}
                                    onClick={() => setView({ name: 'list' })}
                                    aria-label={'Back to tickets'}
                                >
                                    <Icon>
                                        <path d={'m15 18-6-6 6-6'} />
                                    </Icon>
                                </button>
                            ) : (
                                <span className={'bxs-head-icon'}>
                                    <LifeRing />
                                </span>
                            )}
                            <div className={'bxs-head-copy'}>
                                <strong>{title.main}</strong>
                                <span>{title.sub}</span>
                            </div>
                            <button type={'button'} className={'bxs-icon-btn'} onClick={() => setOpen(false)} aria-label={'Close'}>
                                <Icon>
                                    <path d={'M18 6 6 18'} />
                                    <path d={'m6 6 12 12'} />
                                </Icon>
                            </button>
                        </header>
                    )}

                    {open && view.name === 'list' && (
                        <TicketList
                            tickets={tickets}
                            loading={loading}
                            error={error}
                            onOpen={(id) => setView({ name: 'thread', id })}
                            onNew={() => setView({ name: 'new' })}
                        />
                    )}
                    {open && view.name === 'new' && (
                        <NewTicketForm
                            onCancel={() => setView({ name: 'list' })}
                            onCreated={(id) => {
                                refresh();
                                setView({ name: 'thread', id });
                            }}
                        />
                    )}
                    {open && view.name === 'thread' && (
                        <Thread key={view.id} id={view.id} onLoaded={onThreadLoaded} onBack={() => setView({ name: 'list' })} />
                    )}
                </aside>
            </div>
        </>
    );
};

// The drawer only exists with the Bisect skin; it opens on the window "bx:support" event.
export default () => (isBxSkin() ? <Drawer /> : null);
