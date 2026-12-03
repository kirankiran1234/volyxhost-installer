import axios from 'axios';
import http from '@/api/http';
import getFileDownloadUrl from '@/api/server/files/getFileDownloadUrl';
import getFileUploadUrl from '@/api/server/files/getFileUploadUrl';
import deleteFiles from '@/api/server/files/deleteFiles';

export const ICON_FILE = 'server-icon.png';
export const ICON_SIZE = 64;

/**
 * Loads the current server-icon.png as a local object URL, or null when the
 * server has none. Wings download links work once, so the bytes are fetched
 * and kept in the browser.
 */
export const loadServerIcon = async (uuid: string): Promise<string | null> => {
    let url: string;
    try {
        url = await getFileDownloadUrl(uuid, `/${ICON_FILE}`);
    } catch {
        return null;
    }
    try {
        const response = await fetch(url);
        if (!response.ok) return null;
        const blob = await response.blob();
        return blob.size > 0 ? URL.createObjectURL(blob) : null;
    } catch {
        // Cross-origin fetch blocked (e.g. panel opened on another hostname):
        // an <img> can still show the link directly.
        return url;
    }
};

/** Uploads a PNG to /server-icon.png, replacing any existing icon. */
export const uploadServerIcon = async (uuid: string, png: Blob): Promise<void> => {
    const url = await getFileUploadUrl(uuid);
    const file = new File([png], ICON_FILE, { type: 'image/png' });
    await axios.post(
        url,
        { files: file },
        {
            headers: { 'Content-Type': 'multipart/form-data' },
            params: { directory: '/' },
        }
    );
};

export const removeServerIcon = (uuid: string): Promise<void> => deleteFiles(uuid, '/', [ICON_FILE]);

export const restartServer = async (uuid: string): Promise<void> => {
    await http.post(`/api/client/servers/${uuid}/power`, { signal: 'restart' });
};
