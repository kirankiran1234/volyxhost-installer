import http from '@/api/http';
import getFileContents from '@/api/server/files/getFileContents';
import saveFileContents from '@/api/server/files/saveFileContents';
import createDirectory from '@/api/server/files/createDirectory';
import loadDirectory from '@/api/server/files/loadDirectory';
import deleteFiles from '@/api/server/files/deleteFiles';
import { FileContents, FileKey, FILES } from './optimizer';

export interface PerformanceState {
    java: boolean;
    optimized: boolean;
    customFlags: boolean;
    memory: number;
    canRevert: boolean;
}

const toState = (data: any): PerformanceState => ({
    java: !!data.attributes.java,
    optimized: !!data.attributes.optimized,
    customFlags: !!data.attributes.custom_flags,
    memory: Number(data.attributes.memory) || 0,
    canRevert: !!data.attributes.can_revert,
});

export const getPerformance = async (uuid: string): Promise<PerformanceState> => {
    const { data } = await http.get(`/api/client/servers/${uuid}/performance`);
    return toState(data);
};

export const setJvmFlags = async (uuid: string, enabled: boolean): Promise<PerformanceState> => {
    const { data } = await http.post(`/api/client/servers/${uuid}/performance/jvm`, { enabled });
    return toState(data);
};

export const sendCommand = (uuid: string, command: string) =>
    http.post(`/api/client/servers/${uuid}/command`, { command });

/** Optional files: resolves to undefined when the file does not exist. */
export const readOptional = (uuid: string, path: string): Promise<string | undefined> =>
    getFileContents(uuid, path).catch((error) => {
        if (error?.response?.status === 404 || error?.response?.status === 400) return undefined;
        throw error;
    });

export const listNames = (uuid: string, directory: string): Promise<string[]> =>
    loadDirectory(uuid, directory)
        .then((files) => files.map((file) => file.name))
        .catch(() => []);

// ---- Backups --------------------------------------------------------------

export const BACKUP_ROOT = '/.volyx-optimizer';

export interface BackupMeta {
    created: string;
    count: number;
    jvm: boolean;
    files: FileKey[];
}

export interface Backup {
    stamp: string;
    meta: BackupMeta;
}

const stampNow = () => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
};

/** Saves the original files before anything is changed. */
export const createBackup = async (
    uuid: string,
    original: FileContents,
    files: FileKey[],
    jvm: boolean,
    count: number
): Promise<Backup> => {
    const stamp = stampNow();
    await createDirectory(uuid, '/', BACKUP_ROOT.slice(1)).catch(() => undefined);
    await createDirectory(uuid, BACKUP_ROOT, stamp);
    const dir = `${BACKUP_ROOT}/${stamp}`;
    for (const key of files) {
        await saveFileContents(uuid, `${dir}/${key}.bak`, original[key] ?? '');
    }
    const meta: BackupMeta = { created: new Date().toISOString(), count, jvm, files };
    await saveFileContents(uuid, `${dir}/meta.json`, JSON.stringify(meta, null, 2));
    return { stamp, meta };
};

/** Most recent optimization backup, if any. */
export const latestBackup = async (uuid: string): Promise<Backup | null> => {
    let entries;
    try {
        // Look for the folder first: listing a folder that doesn't exist makes Wings answer with a 500,
        // which shows up as an error in the browser console on servers that were never optimized.
        const root = await loadDirectory(uuid, '/');
        if (!root.some((entry) => !entry.isFile && entry.name === BACKUP_ROOT.slice(1))) return null;
        entries = await loadDirectory(uuid, BACKUP_ROOT);
    } catch {
        return null;
    }
    const stamps = entries
        .filter((entry) => !entry.isFile)
        .map((entry) => entry.name)
        .sort()
        .reverse();
    for (const stamp of stamps) {
        try {
            const meta = JSON.parse(await getFileContents(uuid, `${BACKUP_ROOT}/${stamp}/meta.json`)) as BackupMeta;
            return { stamp, meta };
        } catch {
            // Skip folders without a readable meta file.
        }
    }
    return null;
};

/** Puts the original files back and removes the backup folder. */
export const restoreBackup = async (uuid: string, backup: Backup): Promise<void> => {
    for (const key of backup.meta.files) {
        const content = await getFileContents(uuid, `${BACKUP_ROOT}/${backup.stamp}/${key}.bak`);
        await saveFileContents(uuid, FILES[key], content);
    }
    await deleteFiles(uuid, BACKUP_ROOT, [backup.stamp]);
};
