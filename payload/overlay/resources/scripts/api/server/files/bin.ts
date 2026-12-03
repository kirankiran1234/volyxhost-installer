import http from '@/api/http';

export interface BinItem {
    id: number;
    name: string;
    directory: string;
    size: number;
    isFile: boolean;
    deletedAt: Date;
}

export interface BinContents {
    items: BinItem[];
    used: number;
    capacity: number;
}

export const getBin = async (uuid: string): Promise<BinContents> => {
    const { data } = await http.get(`/api/client/servers/${uuid}/files/bin`);

    return {
        items: (data.data || []).map(
            ({ attributes }: any): BinItem => ({
                id: attributes.id,
                name: attributes.name,
                directory: attributes.directory,
                size: Number(attributes.size),
                isFile: attributes.is_file,
                deletedAt: new Date(attributes.deleted_at),
            })
        ),
        used: Number(data.meta?.used || 0),
        capacity: Number(data.meta?.capacity || 0),
    };
};

export const restoreBinItems = async (uuid: string, items: number[]): Promise<void> => {
    await http.post(`/api/client/servers/${uuid}/files/bin/restore`, { items });
};

export const deleteBinItems = async (uuid: string, items: number[]): Promise<void> => {
    await http.post(`/api/client/servers/${uuid}/files/bin/delete`, { items });
};

export const emptyBin = async (uuid: string): Promise<void> => {
    await http.post(`/api/client/servers/${uuid}/files/bin/empty`);
};
