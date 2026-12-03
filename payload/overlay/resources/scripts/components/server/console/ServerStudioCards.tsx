import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faExclamationTriangle } from '@fortawesome/free-solid-svg-icons';
import { ServerContext } from '@/state/server';
import getServerStartup from '@/api/swr/getServerStartup';
import getInstalled from '@blueprint/extensions/versionchanger/api/getInstalled';
import { MinecraftVersionBuild } from '@blueprint/extensions/versionchanger/api/getVersionsForType';
import updateStartupVariable from '@/api/server/updateStartupVariable';
import setSelectedDockerImage from '@/api/server/setSelectedDockerImage';
import { ServerEggVariable } from '@/api/server/types';
import { usePermissions } from '@/plugins/usePermissions';
import Spinner from '@/components/elements/Spinner';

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

const SETTING_GROUPS = [
    {
        keys: ['VIEW_DISTANCE', 'VIEWDISTANCE', 'SIMULATION_DISTANCE'],
        fallback: 'View Distance',
        hint: 'How far players can see. Higher values use more RAM and CPU.',
    },
    {
        keys: ['LEVEL_NAME', 'WORLD', 'SERVER_NAME', 'LEVEL'],
        fallback: 'Level Name',
        hint: 'The world folder this server loads on startup.',
    },
    {
        keys: ['MAX_PLAYERS', 'SERVER_MAX_PLAYERS', 'PLAYER_COUNT'],
        fallback: 'Max Players',
        hint: 'Maximum number of players that can join at once.',
    },
    {
        keys: ['WHITELIST', 'ENABLE_WHITELIST', 'WHITE_LIST', 'ENFORCE_WHITELIST'],
        fallback: 'Enable Whitelist',
        hint: 'Only allow listed players to connect when enabled.',
    },
];

const prettyType = (type?: string) => {
    if (!type) return 'Minecraft Java';
    return TYPE_LABELS[type.toUpperCase()] || type;
};

const formatJavaLabel = (image: string, label?: string) => {
    if (label && !label.includes('/')) {
        return label;
    }

    const match = image.match(/java[_-]?(\d+)/i);
    return match ? `Java ${match[1]}` : image.split('/').pop() || image;
};

const isBooleanVariable = (variable: ServerEggVariable) =>
    variable.rules.some((rule) =>
        ['boolean', 'in:0,1', 'in:1,0', 'in:true,false', 'in:false,true'].includes(rule)
    );

const booleanOptions = (variable: ServerEggVariable) => {
    if (variable.rules.includes('in:true,false') || variable.rules.includes('in:false,true')) {
        return [
            { value: 'true', label: 'Enabled' },
            { value: 'false', label: 'Disabled' },
        ];
    }

    return [
        { value: '1', label: 'Enabled' },
        { value: '0', label: 'Disabled' },
    ];
};

const selectOptions = (variable: ServerEggVariable) => {
    const rule = variable.rules.find((item) => item.startsWith('in:'));
    if (!rule) {
        return [];
    }

    return rule
        .replace('in:', '')
        .split(',')
        .filter((item) => item !== 'in:')
        .map((value) => ({ value, label: value }));
};

const findSetting = (variables: ServerEggVariable[], keys: string[]) =>
    variables.find((variable) => keys.includes(variable.envVariable.toUpperCase()));

export default () => {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const id = ServerContext.useStoreState((state) => state.server.data!.id);
    const name = ServerContext.useStoreState((state) => state.server.data!.name);
    const dockerImage = ServerContext.useStoreState((state) => state.server.data!.dockerImage);
    const eggFeatures = ServerContext.useStoreState((state) => state.server.data!.eggFeatures);
    const invocation = ServerContext.useStoreState((state) => state.server.data!.invocation);
    const variables = ServerContext.useStoreState((state) => state.server.data!.variables);
    const setServerFromState = ServerContext.useStoreActions((actions) => actions.server.setServerFromState);
    const [canEdit] = usePermissions(['startup.update']);

    const isMinecraft =
        (eggFeatures || []).some((feature) => ['eula', 'java_version'].includes(feature)) ||
        /java|paper|spigot|forge|fabric|purpur|quilt|minecraft|folia|velocity|bungeecord|waterfall/i.test(
            `${dockerImage || ''} ${invocation || ''}`
        );

    const { data, mutate } = getServerStartup(uuid, {
        variables,
        invocation,
        dockerImages: { [dockerImage]: dockerImage },
    });

    useEffect(() => {
        mutate();
    }, []);

    const [installed, setInstalled] = useState<{
        build: MinecraftVersionBuild;
        latest: MinecraftVersionBuild;
    } | null>(null);
    const [draft, setDraft] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const [switchingImage, setSwitchingImage] = useState(false);

    useEffect(() => {
        if (!isMinecraft) {
            return;
        }

        getInstalled(uuid)
            .then(setInstalled)
            .catch(() => setInstalled(null));
    }, [isMinecraft, uuid]);

    const settings = useMemo(() => {
        const variables = data?.variables || [];
        const matched = SETTING_GROUPS.map((group) => {
            const variable = findSetting(variables, group.keys);
            return variable
                ? { variable, hint: group.hint, title: variable.name }
                : null;
        }).filter(Boolean) as { variable: ServerEggVariable; hint: string; title: string }[];

        if (matched.length >= 2) {
            return matched;
        }

        return variables.slice(0, 4).map((variable) => ({
            variable,
            hint: variable.description,
            title: variable.name,
        }));
    }, [data?.variables]);

    useEffect(() => {
        const next: Record<string, string> = {};
        settings.forEach(({ variable }) => {
            next[variable.envVariable] = variable.serverValue ?? variable.defaultValue ?? '';
        });
        setDraft(next);
    }, [settings]);

    const versionLabel = installed
        ? `${prettyType(installed.build.type)} ${installed.build.versionId || installed.build.projectVersionId || ''}`.trim()
        : isMinecraft
        ? 'Minecraft Java'
        : 'Game Server';

    const dockerImages = data?.dockerImages || { [dockerImage]: dockerImage };
    const dirty = settings.some(({ variable }) => {
        const current = variable.serverValue ?? variable.defaultValue ?? '';
        return (draft[variable.envVariable] ?? current) !== current;
    });

    const onSave = () => {
        if (!canEdit || !dirty) {
            return;
        }

        setSaving(true);
        Promise.all(
            settings.map(({ variable }) => {
                const value = draft[variable.envVariable];
                const current = variable.serverValue ?? variable.defaultValue ?? '';
                if (value === undefined || value === current) {
                    return Promise.resolve();
                }

                return updateStartupVariable(uuid, variable.envVariable, value);
            })
        )
            .then(() => mutate())
            .catch((error) => console.error(error))
            .then(() => setSaving(false));
    };

    const onDockerChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
        const image = event.target.value;
        setSwitchingImage(true);
        setSelectedDockerImage(uuid, image)
            .then(() => setServerFromState((server) => ({ ...server, dockerImage: image })))
            .catch((error) => console.error(error))
            .then(() => setSwitchingImage(false));
    };

    return (
        <div className={'vh-home-grid'}>
            <section className={'vh-panel'}>
                <div className={'vh-panel-block'}>
                    <div>
                        <p className={'vh-kicker'}>Active Instance</p>
                        <h2>{name}</h2>
                    </div>
                    <Link to={`/server/${id}/splitter`} className={'vh-ghost-btn'}>
                        Swap Instance
                    </Link>
                </div>

                <div className={'vh-panel-block vh-installed'}>
                    <div className={'vh-installed-copy'}>
                        <p className={'vh-kicker'}>Installed</p>
                        <div className={'vh-installed-title'}>
                            <img src={'/assets/volyxhost/minecraft-icon.png'} alt={''} />
                            <div>
                                <h3>{isMinecraft ? 'Minecraft Java' : 'Installed Software'}</h3>
                                <p>
                                    {versionLabel}
                                    {installed?.latest &&
                                        installed.latest.buildNumber > installed.build.buildNumber && (
                                            <span className={'vh-badge'}>Update</span>
                                        )}
                                </p>
                            </div>
                        </div>
                    </div>
                    <div className={'vh-installed-actions'}>
                        <Link to={`/server/${id}/minecraft/versions`} className={'vh-ghost-btn'}>
                            Swap Jar
                        </Link>
                        <Link to={`/server/${id}/minecraft/versions`} className={'vh-ghost-btn'}>
                            Swap Game
                        </Link>
                    </div>
                </div>

                <div className={'vh-panel-block vh-java-block'}>
                    <label htmlFor={'vh-java-version'}>Java Version</label>
                    <select
                        id={'vh-java-version'}
                        className={'vh-field'}
                        value={dockerImage}
                        disabled={switchingImage || Object.keys(dockerImages).length < 2}
                        onChange={onDockerChange}
                    >
                        {Object.keys(dockerImages).map((label) => (
                            <option key={dockerImages[label]} value={dockerImages[label]}>
                                {formatJavaLabel(dockerImages[label], label)}
                            </option>
                        ))}
                    </select>
                </div>
            </section>

            <section className={'vh-panel vh-settings-card'}>
                {!data ? (
                    <Spinner centered />
                ) : (
                    <>
                        <div className={'vh-settings-grid'}>
                            {settings.map(({ variable, hint, title }) => {
                                const value = draft[variable.envVariable] ?? '';
                                const options = isBooleanVariable(variable)
                                    ? booleanOptions(variable)
                                    : selectOptions(variable);
                                const warn =
                                    variable.envVariable.toUpperCase().includes('VIEW') &&
                                    Number(value) > 10;

                                return (
                                    <label key={variable.envVariable} className={'vh-setting'}>
                                        <span>
                                            {title}
                                            {warn && (
                                                <FontAwesomeIcon
                                                    icon={faExclamationTriangle}
                                                    className={'vh-warn'}
                                                    title={'High view distance can impact performance'}
                                                />
                                            )}
                                        </span>
                                        {options.length > 0 ? (
                                            <select
                                                className={'vh-field'}
                                                disabled={!canEdit || !variable.isEditable}
                                                value={value}
                                                onChange={(event) =>
                                                    setDraft((current) => ({
                                                        ...current,
                                                        [variable.envVariable]: event.target.value,
                                                    }))
                                                }
                                            >
                                                {options.map((option) => (
                                                    <option key={option.value} value={option.value}>
                                                        {option.label}
                                                    </option>
                                                ))}
                                            </select>
                                        ) : (
                                            <input
                                                className={'vh-field'}
                                                disabled={!canEdit || !variable.isEditable}
                                                value={value}
                                                onChange={(event) =>
                                                    setDraft((current) => ({
                                                        ...current,
                                                        [variable.envVariable]: event.target.value,
                                                    }))
                                                }
                                            />
                                        )}
                                        <small>{hint || variable.description}</small>
                                    </label>
                                );
                            })}
                        </div>
                        <div className={'vh-settings-foot'}>
                            {isMinecraft ? (
                                <Link to={`/server/${id}/config-files/server-properties`} className={'vh-text-link'}>
                                    Open Server Properties
                                </Link>
                            ) : (
                                <Link to={`/server/${id}/startup`} className={'vh-text-link'}>
                                    Open Startup Variables
                                </Link>
                            )}
                            <button
                                type={'button'}
                                className={'vh-save-btn'}
                                disabled={!canEdit || !dirty || saving}
                                onClick={onSave}
                            >
                                {saving ? 'Saving...' : 'Save'}
                            </button>
                        </div>
                    </>
                )}
            </section>
        </div>
    );
};
