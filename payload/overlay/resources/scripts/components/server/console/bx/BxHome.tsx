import React from 'react';
import BxHeroCard from '@/components/server/console/bx/BxHeroCard';
import BxInstanceCard from '@/components/server/console/bx/BxInstanceCard';
import BxLocationCard from '@/components/server/console/bx/BxLocationCard';
import BxPlayersCard from '@/components/server/console/bx/BxPlayersCard';
import BxMetricCards from '@/components/server/console/bx/BxMetricCards';
import { ServerContext } from '@/state/server';
import { isMinecraftServer } from '@/components/server/console/bx/skin';

export default () => {
    const server = ServerContext.useStoreState((state) => state.server.data!);
    const isMinecraft = isMinecraftServer(server);

    return (
        <div className={'bx-home'}>
            <div className={'bx-main'}>
                <BxHeroCard />
                <div className={'bx-row'}>
                    <BxInstanceCard />
                    <BxLocationCard />
                </div>
                {isMinecraft && <BxPlayersCard />}
            </div>
            <BxMetricCards />
        </div>
    );
};
