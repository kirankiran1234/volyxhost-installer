import React, { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFileAlt, faFolder, faTrashAlt, faUndo } from '@fortawesome/free-solid-svg-icons';
import { format } from 'date-fns';
import classNames from 'classnames';
import { ServerContext } from '@/state/server';
import { Button } from '@/components/elements/button/index';
import { Dialog } from '@/components/elements/dialog';
import Spinner from '@/components/elements/Spinner';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import FlashMessageRender from '@/components/FlashMessageRender';
import Can from '@/components/elements/Can';
import { useFlashKey } from '@/plugins/useFlash';
import useFileManagerSwr from '@/plugins/useFileManagerSwr';
import { bytesToString } from '@/lib/formatters';
import { WithClassname } from '@/components/types';
import { BinContents, deleteBinItems, emptyBin, getBin, restoreBinItems } from '@/api/server/files/bin';
import style from './style.module.css';

const FLASH_KEY = 'files:bin';

const BinDialog = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { mutate } = useFileManagerSwr();
    const { clearFlashes, clearAndAddHttpError } = useFlashKey(FLASH_KEY);

    const [bin, setBin] = useState<BinContents | null>(null);
    const [working, setWorking] = useState(false);
    const [confirmEmpty, setConfirmEmpty] = useState(false);

    const load = () =>
        getBin(uuid)
            .then(setBin)
            .catch((error) => clearAndAddHttpError(error));

    useEffect(() => {
        if (!open) return;

        clearFlashes();
        setBin(null);
        load();
    }, [open]);

    const run = (action: () => Promise<void>, refreshFiles = false) => {
        setWorking(true);
        clearFlashes();

        action()
            .then(() => {
                if (refreshFiles) mutate();
            })
            .catch((error) => clearAndAddHttpError(error))
            .then(() => load())
            .then(() => setWorking(false));
    };

    const percent = bin && bin.capacity > 0 ? Math.min(100, (bin.used / bin.capacity) * 100) : 0;
    const full = percent >= 100;

    return (
        <>
            <Dialog.Confirm
                open={confirmEmpty}
                onClose={() => setConfirmEmpty(false)}
                title={'Empty Bin'}
                confirm={'Empty Bin'}
                onConfirmed={() => {
                    setConfirmEmpty(false);
                    run(() => emptyBin(uuid));
                }}
            >
                Everything in the bin will be permanently deleted. This cannot be undone.
            </Dialog.Confirm>
            <Dialog open={open && !confirmEmpty} onClose={onClose} title={'Bin'}>
                <SpinnerOverlay visible={working} />
                <FlashMessageRender byKey={FLASH_KEY} className={'mb-4'} />
                {!bin ? (
                    <Spinner size={'large'} centered />
                ) : (
                    <>
                        <div className={style.bin_usage}>
                            <div className={'flex justify-between text-sm mb-2'}>
                                <span className={'text-neutral-200'}>
                                    {bytesToString(bin.used)} of {bytesToString(bin.capacity)} used
                                </span>
                                <span className={full ? 'text-red-400 font-semibold' : 'text-neutral-400'}>
                                    {full ? 'Bin is full' : `${percent.toFixed(percent < 10 ? 1 : 0)}%`}
                                </span>
                            </div>
                            <div className={style.bin_bar}>
                                <div
                                    className={classNames(style.bin_bar_fill, {
                                        [style.warning]: percent >= 75 && percent < 90,
                                        [style.danger]: percent >= 90,
                                    })}
                                    style={{ width: `${percent}%` }}
                                />
                            </div>
                            <p className={'text-xs text-neutral-400 mt-2'}>
                                Deleted files are kept here and count towards this server&apos;s disk space. When the
                                bin is full, delete files from it before deleting anything else.
                            </p>
                        </div>
                        {!bin.items.length ? (
                            <p className={'text-sm text-neutral-400 text-center py-6'}>The bin is empty.</p>
                        ) : (
                            <div className={style.bin_list}>
                                {bin.items.map((item) => (
                                    <div key={item.id} className={style.bin_row}>
                                        <FontAwesomeIcon
                                            icon={item.isFile ? faFileAlt : faFolder}
                                            className={'text-neutral-400 flex-none'}
                                            fixedWidth
                                        />
                                        <div className={'flex-1 min-w-0 ml-3'}>
                                            <p className={'text-sm text-neutral-100 truncate'} title={item.name}>
                                                {item.name}
                                            </p>
                                            <p className={'text-xs text-neutral-400 truncate'}>
                                                /home/container{item.directory === '/' ? '' : item.directory}
                                                &nbsp;&bull;&nbsp;{bytesToString(item.size)}
                                                &nbsp;&bull;&nbsp;{format(item.deletedAt, 'MMM do, yyyy h:mma')}
                                            </p>
                                        </div>
                                        <Can action={'file.create'}>
                                            <button
                                                type={'button'}
                                                className={style.bin_action}
                                                title={'Restore'}
                                                onClick={() => run(() => restoreBinItems(uuid, [item.id]), true)}
                                            >
                                                <FontAwesomeIcon icon={faUndo} fixedWidth />
                                            </button>
                                        </Can>
                                        <Can action={'file.delete'}>
                                            <button
                                                type={'button'}
                                                className={classNames(style.bin_action, style.danger)}
                                                title={'Delete permanently'}
                                                onClick={() => run(() => deleteBinItems(uuid, [item.id]))}
                                            >
                                                <FontAwesomeIcon icon={faTrashAlt} fixedWidth />
                                            </button>
                                        </Can>
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )}
                <Dialog.Footer>
                    <Button.Text onClick={onClose}>Close</Button.Text>
                    <Can action={'file.delete'}>
                        <Button.Danger disabled={!bin || !bin.items.length} onClick={() => setConfirmEmpty(true)}>
                            Empty Bin
                        </Button.Danger>
                    </Can>
                </Dialog.Footer>
            </Dialog>
        </>
    );
};

export default ({ className }: WithClassname) => {
    const [open, setOpen] = useState(false);

    return (
        <>
            <BinDialog open={open} onClose={() => setOpen(false)} />
            <Button.Text onClick={() => setOpen(true)} className={className}>
                <FontAwesomeIcon icon={faTrashAlt} className={'mr-2'} />
                Bin
            </Button.Text>
        </>
    );
};
