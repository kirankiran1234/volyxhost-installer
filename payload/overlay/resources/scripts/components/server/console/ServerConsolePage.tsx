import React, { memo } from 'react';
import { ServerContext } from '@/state/server';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import isEqual from 'react-fast-compare';
import Spinner from '@/components/elements/Spinner';
import Features from '@feature/Features';
import Console from '@/components/server/console/Console';
import StatGraphs from '@/components/server/console/StatGraphs';
import { Alert } from '@/components/elements/alert';
import BxConsolePage from '@/components/server/console/bx/BxConsolePage';
import { isBxSkin } from '@/components/server/console/bx/skin';

import BeforeContent from '@blueprint/components/Server/Terminal/BeforeContent';
import AfterContent from '@blueprint/components/Server/Terminal/AfterContent';

export default memo(() => {
    const isInstalling = ServerContext.useStoreState((state) => state.server.isInstalling);
    const isTransferring = ServerContext.useStoreState((state) => state.server.data!.isTransferring);
    const eggFeatures = ServerContext.useStoreState((state) => state.server.data!.eggFeatures, isEqual);
    const isNodeUnderMaintenance = ServerContext.useStoreState((state) => state.server.data!.isNodeUnderMaintenance);
    const bxSkin = isBxSkin();

    return (
        <ServerContentBlock title={'Console'} className={bxSkin ? 'vh-console-page bx-console-page' : 'vh-console-page'}>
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
                <Spinner.Suspense>
                    <BxConsolePage />
                </Spinner.Suspense>
            ) : (
                <>
                    <Spinner.Suspense>
                        <Console variant={'studio'} />
                    </Spinner.Suspense>
                    <div className={'vh-console-graphs'}>
                        <Spinner.Suspense>
                            <StatGraphs />
                        </Spinner.Suspense>
                    </div>
                </>
            )}
            <AfterContent />
            <Features enabled={eggFeatures} />
        </ServerContentBlock>
    );
}, isEqual);
