import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import copy from 'copy-to-clipboard';
import { ServerContext } from '@/state/server';
import getServerStartup from '@/api/swr/getServerStartup';
import getInstalled from '@blueprint/extensions/versionchanger/api/getInstalled';
import { MinecraftVersionBuild } from '@blueprint/extensions/versionchanger/api/getVersionsForType';
import setSelectedDockerImage from '@/api/server/setSelectedDockerImage';
import renameServer from '@/api/server/renameServer';
import { usePermissions } from '@/plugins/usePermissions';
import Can from '@/components/elements/Can';
import { Dialog } from '@/components/elements/dialog';
import { Button } from '@/components/elements/button/index';
import { ip } from '@/lib/formatters';
import { isMinecraftServer } from '@/components/server/console/bx/skin';
import {
    ChevronDownIcon,
    DownloadBoxIcon,
    LinkIcon,
    PencilIcon,
    SendIcon,
    SwapIcon,
} from '@/components/server/console/bx/BxIcons';

const TYPE_LABELS: Record<string, string> = {
    PAPER: 'PaperMC',
    PURPUR: 'Purpur',
    SPIGOT: 'Spigot',
    VANILLA: 'Vanilla',
    FABRIC: 'Fabric',
    FORGE: 'Forge',
    NEOFORGE: 'NeoForge',
    QUILT: 'Quilt',
    FOLIA: 'Folia',
    VELOCITY: 'Velocity',
    BUNGEECORD: 'BungeeCord',
    WATERFALL: 'Waterfall',
    PUFFERFISH: 'Pufferfish',
};

// Used to name the server software from the egg's variables when the version changer has no record.
const SOFTWARE_HINTS: [RegExp, string][] = [
    [/\bpurpur\b/i, 'Purpur'],
    [/\bfolia\b/i, 'Folia'],
    [/\bpufferfish\b/i, 'Pufferfish'],
    [/\bpaper(mc)?\b/i, 'PaperMC'],
    [/\bspigot\b/i, 'Spigot'],
    [/\bneoforge\b/i, 'NeoForge'],
    [/\bforge\b/i, 'Forge'],
    [/\bfabric\b/i, 'Fabric'],
    [/\bquilt\b/i, 'Quilt'],
    [/\bvelocity\b/i, 'Velocity'],
    [/\bwaterfall\b/i, 'Waterfall'],
    [/\bbungee(cord)?\b/i, 'BungeeCord'],
    [/\bvanilla\b/i, 'Vanilla'],
];

const prettyType = (type?: string) => (type ? TYPE_LABELS[type.toUpperCase()] || type : 'Software');

const imageLabel = (image: string, label?: string) => {
    if (label && !label.includes('/')) return label;
    const match = image.match(/java[_-]?(\d+)/i);

    return match ? `Java ${match[1]}` : image.split('/').pop() || image;
};

export default () => {
    const server = ServerContext.useStoreState((state) => state.server.data!);
    const setServer = ServerContext.useStoreActions((actions) => actions.server.setServer);
    const setServerFromState = ServerContext.useStoreActions((actions) => actions.server.setServerFromState);
    const [canChangeImage] = usePermissions(['startup.docker-image']);

    const isMinecraft = isMinecraftServer(server);
    const { data, mutate } = getServerStartup(server.uuid, {
        variables: server.variables,
        invocation: server.invocation,
        dockerImages: { [server.dockerImage]: server.dockerImage },
    });

    useEffect(() => {
        // The initial data only knows the current image; fetch the egg's full image list.
        mutate();
    }, []);

    const [installed, setInstalled] = useState<{ build: MinecraftVersionBuild; latest: MinecraftVersionBuild } | null>(
        null
    );
    const [switchingImage, setSwitchingImage] = useState(false);
    const [renameOpen, setRenameOpen] = useState(false);
    const [nameValue, setNameValue] = useState(server.name);
    const [savingName, setSavingName] = useState(false);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!isMinecraft) return;

        getInstalled(server.uuid)
            .then(setInstalled)
            .catch(() => setInstalled(null));
    }, [isMinecraft, server.uuid]);

    useEffect(() => {
        setNameValue(server.name);
    }, [server.name]);

    useEffect(() => {
        if (!copied) return;
        const timeout = setTimeout(() => setCopied(false), 2000);

        return () => clearTimeout(timeout);
    }, [copied]);

    const allocation = (() => {
        const match = server.allocations.find((item) => item.isDefault);

        return !match ? '' : `${match.alias || ip(match.ip)}:${match.port}`;
    })();

    const dockerImages: Record<string, string> = data?.dockerImages || { [server.dockerImage]: server.dockerImage };
    const imageKeys = Object.keys(dockerImages);
    const hasCurrentImage = imageKeys.some((key) => dockerImages[key] === server.dockerImage);

    const updateAvailable = !!installed?.latest && installed.latest.buildNumber > installed.build.buildNumber;
    const shownBuild = installed ? (updateAvailable ? installed.latest : installed.build) : null;
    // Fall back to the egg's version variable when the version changer has no record for this server.
    const versionVariable = server.variables.find((variable) =>
        ['MINECRAFT_VERSION', 'MC_VERSION', 'VANILLA_VERSION', 'VERSION'].includes(variable.envVariable.toUpperCase())
    );
    const variableVersion = (versionVariable?.serverValue || versionVariable?.defaultValue || '').trim();
    const gameVersion =
        installed?.build.versionId ||
        installed?.build.projectVersionId ||
        (variableVersion.toLowerCase() === 'latest' ? 'Latest' : variableVersion);

    const variableText = server.variables.map((variable) => `${variable.name} ${variable.description}`).join(' ');
    const detectedSoftware =
        SOFTWARE_HINTS.find(([pattern]) => pattern.test(`${variableText} ${server.invocation}`))?.[1] || null;
    const buildVariable = server.variables.find((variable) =>
        ['BUILD_NUMBER', 'BUILD', 'PAPER_BUILD', 'PURPUR_BUILD'].includes(variable.envVariable.toUpperCase())
    );
    const buildValue = (buildVariable?.serverValue || buildVariable?.defaultValue || '').trim();
    const buildIsLatest = !buildValue || buildValue.toLowerCase() === 'latest';

    const softwareRow = shownBuild
        ? {
              label: updateAvailable ? 'Update Available' : 'Up To Date',
              tone: updateAvailable ? 'is-available' : 'is-current',
              name: prettyType(shownBuild.type),
              version: `v${shownBuild.buildNumber}`,
          }
        : detectedSoftware
        ? {
              label: buildIsLatest ? 'Latest Build' : 'Installed Build',
              tone: 'is-available',
              name: detectedSoftware,
              version: buildIsLatest ? 'Latest' : `v${buildValue}`,
          }
        : null;

    const onDockerChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
        const image = event.target.value;
        setSwitchingImage(true);
        setSelectedDockerImage(server.uuid, image)
            .then(() => setServerFromState((current) => ({ ...current, dockerImage: image })))
            .catch((error) => console.error(error))
            .then(() => setSwitchingImage(false));
    };

    const saveName = () => {
        const next = nameValue.trim();
        if (!next || next === server.name) {
            setRenameOpen(false);
            return;
        }

        setSavingName(true);
        renameServer(server.uuid, next, server.description || undefined)
            .then(() => {
                setServer({ ...server, name: next });
                setRenameOpen(false);
            })
            .catch((error) => console.error(error))
            .then(() => setSavingName(false));
    };

    return (
        <section className={'bx-card bx-instance'}>
            <Dialog open={renameOpen} onClose={() => setRenameOpen(false)} title={'Rename Server'}>
                <p className={'text-sm text-neutral-300 mb-3'}>Give this server a name your players will recognize.</p>
                <input
                    className={'vh-field bx-input'}
                    value={nameValue}
                    onChange={(event) => setNameValue(event.target.value)}
                    onKeyDown={(event) => event.key === 'Enter' && saveName()}
                    maxLength={191}
                />
                <Dialog.Footer>
                    <Button.Text onClick={() => setRenameOpen(false)}>Cancel</Button.Text>
                    <Button onClick={saveName} disabled={savingName || !nameValue.trim()}>
                        Save
                    </Button>
                </Dialog.Footer>
            </Dialog>

            <header className={'bx-instance-head'}>
                <div className={'bx-instance-id'}>
                    <p className={'bx-kicker'}>
                        <span className={'bx-dot'} />
                        Active Instance
                    </p>
                    <div className={'bx-instance-name'}>
                        <h2 title={server.name}>{server.name}</h2>
                        <Can action={'settings.rename'}>
                            <button
                                type={'button'}
                                className={'bx-icon-btn'}
                                onClick={() => setRenameOpen(true)}
                                title={'Rename server'}
                                aria-label={'Rename server'}
                            >
                                <PencilIcon />
                            </button>
                        </Can>
                        {allocation && (
                            <button
                                type={'button'}
                                className={'bx-icon-btn'}
                                onClick={() => {
                                    copy(allocation);
                                    setCopied(true);
                                }}
                                title={copied ? 'Address copied' : 'Copy server address'}
                                aria-label={'Copy server address'}
                            >
                                <LinkIcon />
                                {copied && <span className={'bx-copied'}>Copied</span>}
                            </button>
                        )}
                    </div>
                </div>
                <Link to={`/server/${server.id}/splitter`} className={'bx-btn bx-btn-outline'}>
                    Manage
                </Link>
            </header>

            <div className={'bx-game'}>
                <div className={'bx-game-top'}>
                    <div className={'bx-game-tile'}>
                        <img src={'/assets/volyxhost/minecraft-icon.png'} alt={''} />
                    </div>
                    <div className={'bx-game-copy'}>
                        <p className={'bx-label'}>{isMinecraft ? 'Installed Game' : 'Installed Software'}</p>
                        <p className={'bx-game-name'}>
                            {isMinecraft ? 'Minecraft Java' : imageLabel(server.dockerImage)}
                            {gameVersion && <span>{gameVersion}</span>}
                        </p>
                    </div>
                    {isMinecraft && (
                        <Link to={`/server/${server.id}/minecraft/versions`} className={'bx-btn bx-btn-primary'}>
                            <SwapIcon />
                            Swap
                        </Link>
                    )}
                </div>
                {isMinecraft && softwareRow && (
                    <div className={'bx-game-bottom'}>
                        <div className={'bx-soft-tile'}>
                            <SendIcon />
                        </div>
                        <div className={'bx-game-copy'}>
                            <p className={`bx-label bx-update ${softwareRow.tone}`}>
                                <span className={'bx-dot'} />
                                {softwareRow.label}
                            </p>
                            <p className={'bx-game-name'}>
                                {softwareRow.name}
                                <span>{softwareRow.version}</span>
                            </p>
                        </div>
                        <Link to={`/server/${server.id}/minecraft/versions`} className={'bx-text-btn'}>
                            <PencilIcon />
                            Modify
                        </Link>
                        <Link
                            to={`/server/${server.id}/minecraft/versions`}
                            className={'bx-btn bx-btn-primary bx-btn-square'}
                            title={updateAvailable ? 'Install update' : 'Change version'}
                            aria-label={updateAvailable ? 'Install update' : 'Change version'}
                        >
                            <DownloadBoxIcon />
                        </Link>
                    </div>
                )}
            </div>

            <div className={'bx-java'}>
                <label htmlFor={'bx-java-version'}>{isMinecraft ? 'Java Version' : 'Docker Image'}</label>
                <div className={'bx-select'}>
                    <select
                        id={'bx-java-version'}
                        value={server.dockerImage}
                        disabled={!canChangeImage || switchingImage || imageKeys.length < 2}
                        onChange={onDockerChange}
                    >
                        {!hasCurrentImage && <option value={server.dockerImage}>{imageLabel(server.dockerImage)}</option>}
                        {imageKeys.map((key) => (
                            <option key={dockerImages[key]} value={dockerImages[key]}>
                                {imageLabel(dockerImages[key], key)}
                            </option>
                        ))}
                    </select>
                    <ChevronDownIcon />
                </div>
            </div>
        </section>
    );
};
