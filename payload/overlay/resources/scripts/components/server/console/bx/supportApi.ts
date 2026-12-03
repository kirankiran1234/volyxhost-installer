import http from '@/api/http';

export type TicketStatus = 'open' | 'answered' | 'closed';
export type TicketCategory = 'general' | 'technical' | 'billing' | 'server' | 'other';
export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface Ticket {
    id: number;
    subject: string;
    category: TicketCategory;
    priority: TicketPriority;
    status: TicketStatus;
    server: { identifier: string; name: string } | null;
    unread: boolean;
    preview: string | null;
    previewIsStaff: boolean;
    createdAt: Date;
    lastReplyAt: Date;
}

export interface TicketMessage {
    id: number;
    message: string;
    isStaff: boolean;
    author: string;
    createdAt: Date;
}

export interface NewTicket {
    subject: string;
    category: TicketCategory;
    priority: TicketPriority;
    server: string | null;
    message: string;
}

const toTicket = (raw: any): Ticket => ({
    id: Number(raw.id),
    subject: String(raw.subject || ''),
    category: raw.category,
    priority: raw.priority,
    status: raw.status,
    server: raw.server || null,
    unread: !!raw.unread,
    preview: raw.preview || null,
    previewIsStaff: !!raw.preview_is_staff,
    createdAt: new Date(raw.created_at),
    lastReplyAt: new Date(raw.last_reply_at || raw.created_at),
});

const toThread = (data: any): { ticket: Ticket; messages: TicketMessage[] } => ({
    ticket: toTicket(data.ticket),
    messages: (data.messages || []).map((raw: any) => ({
        id: Number(raw.id),
        message: String(raw.message || ''),
        isStaff: !!raw.is_staff,
        author: String(raw.author || ''),
        createdAt: new Date(raw.created_at),
    })),
});

export const listTickets = async (): Promise<{ tickets: Ticket[]; unread: number }> => {
    const { data } = await http.get('/api/client/tickets');

    return { tickets: (data.data || []).map(toTicket), unread: Number(data.unread) || 0 };
};

export const getTicket = async (id: number) => toThread((await http.get(`/api/client/tickets/${id}`)).data);

export const createTicket = async (values: NewTicket) => toThread((await http.post('/api/client/tickets', values)).data);

export const replyToTicket = async (id: number, message: string) =>
    toThread((await http.post(`/api/client/tickets/${id}/reply`, { message })).data);

export const closeTicket = async (id: number) => toThread((await http.post(`/api/client/tickets/${id}/close`)).data);

export const listMyServers = async (): Promise<{ identifier: string; name: string }[]> => {
    const { data } = await http.get('/api/client', { params: { per_page: 100 } });

    return (data.data || []).map((item: any) => ({
        identifier: String(item.attributes.identifier),
        name: String(item.attributes.name),
    }));
};

export const getServerName = async (identifier: string): Promise<string | null> => {
    try {
        const { data } = await http.get(`/api/client/servers/${identifier}`);

        return String(data.attributes.name);
    } catch {
        return null;
    }
};
