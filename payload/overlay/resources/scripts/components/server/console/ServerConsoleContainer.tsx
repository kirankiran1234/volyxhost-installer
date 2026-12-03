import React, { memo } from 'react';
import { ServerContext } from '@/state/server';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import isEqual from 'react-fast-compare';
import Spinner from '@/components/elements/Spinner';
import Features from '@feature/Features';
import Console from '@/components/server/console/Console';
import ServerDetailsBlock from '@/components/server/console/ServerDetailsBlock';
import ServerHeroCard from '@/components/server/console/ServerHeroCard';
import ServerStudioCards from '@/components/server/console/ServerStudioCards';
import { Alert } from '@/components/elements/alert';
import BxHome from '@/components/server/console/bx/BxHome';
import { isBxSkin } from '@/components/server/console/bx/skin';

import BeforeContent from '@blueprint/components/Server/Terminal/BeforeContent';
import AfterContent from '@blueprint/components/Server/Terminal/AfterContent';

export type PowerAction = 'start' | 'stop' | 'restart' | 'kill';

const ServerConsoleContainer = () => {
    const isInstalling = ServerContext.useStoreState((state) => state.server.isInstalling);
    const isTransferring = ServerContext.useStoreState((state) => state.server.data!.isTransferring);
    const eggFeatures = ServerContext.useStoreState((state) => state.server.data!.eggFeatures, isEqual);
    const isNodeUnderMaintenance = ServerContext.useStoreState((state) => state.server.data!.isNodeUnderMaintenance);
    const bxSkin = isBxSkin();

    return (
        <ServerContentBlock title={'Home'} className={bxSkin ? 'vh-server-home bx-home-page' : 'vh-server-home'}>
            {(isNodeUnderMaintenance || isInstalling || isTransferring) && (
                <Alert type={'warning'} className={'mb-4'}>
                    {isNodeUnderMaintenance
                        ? 'The node of this server is currently under maintenance and all actions are unavailable.'
                        : isInstalling
                        ? 'This server is currently running its installation process and most actions are unavailable.'
                        : 'This server is currently being transferred to another node and all actions are unavailable.'}
                </Alert>
            )}
            <BeforeContent />
            {bxSkin ? (
                <BxHome />
            ) : (
                <>
                    <ServerHeroCard />
                    <ServerStudioCards />
                    <div className={'vh-console-shell vh-console-home-preview'}>
                        <div className={'grid grid-cols-4 gap-2 sm:gap-4 mb-4'}>
                            <div className={'flex col-span-4 lg:col-span-3'}>
                                <Spinner.Suspense>
                                    <Console variant={'compact'} />
                                </Spinner.Suspense>
                            </div>
                            <ServerDetailsBlock className={'col-span-4 lg:col-span-1 order-last lg:order-none'} />
                        </div>
                    </div>
                </>
            )}
            <AfterContent />
            <Features enabled={eggFeatures} />
        </ServerContentBlock>
    );
};

export default memo(ServerConsoleContainer, isEqual);
