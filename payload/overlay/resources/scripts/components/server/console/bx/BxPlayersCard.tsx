import React, { useEffect, useState } from 'react';
import http from '@/api/http';
import { ServerContext } from '@/state/server';

interface OnlinePlayer {
    name: string;
    uuid: string;
    avatar: string;
}

interface PlayerState {
    online: number;
    max: number | null;
    list: OnlinePlayer[];
}

const EMPTY: PlayerState = { online: 0, max: null, list: [] };

export default () => {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const status = ServerContext.useStoreState((state) => state.status.value);
    const [players, setPlayers] = useState<PlayerState>(EMPTY);

    useEffect(() => {
        if (status !== 'running') {
            setPlayers(EMPTY);
            return;
        }

        let cancelled = false;
        const load = () =>
            http
                .get(`/api/client/extensions/minecraftplayermanager/servers/${uuid}`)
                .then(({ data }) => {
                    if (cancelled) return;
                    if (!data?.online || !data.players) {
                        setPlayers(EMPTY);
                        return;
                    }
                    setPlayers({
                        online: Number(data.players.online) || 0,
                        max: data.players.max ? Number(data.players.max) : null,
                        list: Array.isArray(data.players.list) ? data.players.list : [],
                    });
                })
                .catch(() => {
                    if (!cancelled) setPlayers(EMPTY);
                });

        load();
        const interval = setInterval(load, 30000);

        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [uuid, status]);

    return (
        <section className={'bx-card bx-players'}>
            <header className={'bx-card-head'}>
                <h3 className={'bx-card-title'}>Connected Players</h3>
                <span className={'bx-count-pill'}>
                    {players.online}
                    {players.max ? ` / ${players.max}` : ''} Online
                </span>
            </header>
            {players.list.length > 0 ? (
                <ul className={'bx-player-list'}>
                    {players.list.map((player) => (
                        <li key={player.uuid || player.name}>
                            <img src={player.avatar} alt={''} loading={'lazy'} />
                            <span>{player.name}</span>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className={'bx-empty'}>
                    {players.online > 0 ? `${players.online} players online.` : 'No players connected yet.'}
                </p>
            )}
        </section>
    );
};
