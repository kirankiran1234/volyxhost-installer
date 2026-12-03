import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import Spinner from '@/components/elements/Spinner';
import { ServerContext } from '@/state/server';
import loadDirectory, { FileObject } from '@/api/server/files/loadDirectory';
import { httpErrorToHuman } from '@/api/http';

type ConfigEntry = {
    file: string;
    title: string;
    description: string;
    href: string;
    always?: boolean;
};

const KNOWN: ConfigEntry[] = [
    {
        file: 'server.properties',
        title: 'Server Properties',
        description: 'World, MOTD, online mode, difficulty, and gameplay settings.',
        href: 'server-properties',
        always: true,
    },
    {
        file: 'bukkit.yml',
        title: 'Bukkit',
        description: 'Bukkit spawn limits, ticks, and aliases.',
        href: 'raw',
    },
    {
        file: 'spigot.yml',
        title: 'Spigot',
        description: 'Spigot world, entity, and performance settings.',
        href: 'raw',
    },
    {
        file: 'paper.yml',
        title: 'Paper',
        description: 'Legacy Paper configuration.',
        href: 'raw',
    },
    {
        file: 'config/paper-global.yml',
        title: 'Paper Global',
        description: 'Modern Paper global configuration.',
        href: 'raw',
    },
    {
        file: 'config/paper-world-defaults.yml',
        title: 'Paper World Defaults',
        description: 'Default Paper world settings.',
        href: 'raw',
    },
    {
        file: 'purpur.yml',
        title: 'Purpur',
        description: 'Purpur gameplay and world options.',
        href: 'raw',
    },
    {
        file: 'permissions.yml',
        title: 'Permissions',
        description: 'Bukkit permission assignments.',
        href: 'raw',
    },
    {
        file: 'ops.json',
        title: 'Operators',
        description: 'Players with operator access.',
        href: 'raw',
    },
    {
        file: 'whitelist.json',
        title: 'Whitelist',
        description: 'Players allowed to join when whitelist is on.',
        href: 'raw',
    },
];

const flattenFiles = (files: FileObject[], prefix = ''): string[] => {
    const names: string[] = [];
    files.forEach((file) => {
        const path = `${prefix}${file.name}`;
        if (file.isFile) {
            names.push(path);
        }
    });
    return names;
};

export default () => {
    const id = ServerContext.useStoreState((state) => state.server.data!.id);
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const [files, setFiles] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [query, setQuery] = useState('');

    useEffect(() => {
        let cancelled = false;
        Promise.all([
            loadDirectory(uuid, '/').catch(() => [] as FileObject[]),
            loadDirectory(uuid, '/config').catch(() => [] as FileObject[]),
        ])
            .then(([root, config]) => {
                if (cancelled) return;
                setFiles([...flattenFiles(root), ...flattenFiles(config, 'config/')]);
            })
            .catch((err) => {
                if (!cancelled) setError(httpErrorToHuman(err));
            })
            .then(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [uuid]);

    const entries = useMemo(() => {
        const q = query.trim().toLowerCase();
        return KNOWN.filter((entry) => entry.always || files.includes(entry.file)).filter((entry) => {
            if (!q) return true;
            return `${entry.title} ${entry.file} ${entry.description}`.toLowerCase().includes(q);
        });
    }, [files, query]);

    return (
        <ServerContentBlock title={'Config Files'}>
            <div className={'vh-config-page'}>
                <div className={'vh-config-top'}>
                    <div className={'vh-config-crumbs'}>
                        / home / container / <strong>config files</strong>
                    </div>
                </div>
                <input
                    className={'vh-config-search'}
                    placeholder={'Search...'}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                />
                {loading ? (
                    <Spinner centered />
                ) : error ? (
                    <p className={'vh-config-error'}>{error}</p>
                ) : (
                    <div className={'vh-config-list'}>
                        {entries.map((entry) => {
                            const to =
                                entry.href === 'server-properties'
                                    ? `/server/${id}/config-files/server-properties`
                                    : `/server/${id}/files/edit#/${entry.file}`;
                            return (
                                <Link key={entry.file} to={to} className={'vh-config-card'}>
                                    <h3>{entry.title}</h3>
                                    <p>{entry.description}</p>
                                    <span>{entry.file}</span>
                                </Link>
                            );
                        })}
                        {!entries.length && <p className={'vh-config-empty'}>No matching config files.</p>}
                    </div>
                )}
            </div>
        </ServerContentBlock>
    );
};
