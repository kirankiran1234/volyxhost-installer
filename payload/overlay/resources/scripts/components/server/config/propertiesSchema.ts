export type PropertyFieldType = 'text' | 'number' | 'boolean' | 'select';

export interface PropertyField {
    key: string;
    label: string;
    type: PropertyFieldType;
    description?: string;
    options?: { value: string; label: string }[];
}

const bool = (key: string, label: string, description?: string): PropertyField => ({
    key,
    label,
    type: 'boolean',
    description,
    options: [
        { value: 'true', label: 'True' },
        { value: 'false', label: 'False' },
    ],
});

export const SERVER_PROPERTY_FIELDS: PropertyField[] = [
    {
        key: 'motd',
        label: 'Message of The Day',
        type: 'text',
        description: 'Shown in the server list.',
    },
    {
        key: 'level-name',
        label: 'Level Name',
        type: 'text',
        description: 'Changes the world save folder.',
    },
    {
        key: 'level-seed',
        label: 'Level Seed',
        type: 'text',
        description: 'World seed used on first generation.',
    },
    {
        key: 'level-type',
        label: 'Level Type',
        type: 'select',
        description: 'Overworld generator preset.',
        options: [
            { value: 'minecraft:normal', label: 'Normal' },
            { value: 'minecraft:flat', label: 'Flat' },
            { value: 'minecraft:large_biomes', label: 'Large Biomes' },
            { value: 'minecraft:amplified', label: 'Amplified' },
            { value: 'minecraft:single_biome_surface', label: 'Single Biome' },
            { value: 'default', label: 'Default' },
            { value: 'flat', label: 'Flat (legacy)' },
            { value: 'largebiomes', label: 'Large Biomes (legacy)' },
            { value: 'amplified', label: 'Amplified (legacy)' },
        ],
    },
    {
        key: 'gamemode',
        label: 'Default Gamemode',
        type: 'select',
        options: [
            { value: 'survival', label: 'Survival' },
            { value: 'creative', label: 'Creative' },
            { value: 'adventure', label: 'Adventure' },
            { value: 'spectator', label: 'Spectator' },
        ],
    },
    {
        key: 'difficulty',
        label: 'Difficulty',
        type: 'select',
        options: [
            { value: 'peaceful', label: 'Peaceful' },
            { value: 'easy', label: 'Easy' },
            { value: 'normal', label: 'Normal' },
            { value: 'hard', label: 'Hard' },
        ],
    },
    bool('hardcore', 'Hardcore', 'Players are banned after death.'),
    bool('pvp', 'PvP', 'Allow players to damage each other.'),
    bool('online-mode', 'Toggle Online Mode', 'Require a paid Minecraft account.'),
    bool('white-list', 'Whitelist', 'Only allow listed players to join.'),
    bool('enforce-whitelist', 'Enforce Whitelist', 'Kick players who are removed from the whitelist.'),
    {
        key: 'max-players',
        label: 'Max Players',
        type: 'number',
        description: 'Maximum players that can be online at once.',
    },
    {
        key: 'max-world-size',
        label: 'Max World Size',
        type: 'number',
        description: 'Maximum radius of the world border in blocks.',
    },
    {
        key: 'view-distance',
        label: 'View Distance',
        type: 'number',
        description: 'How far players can see, in chunks.',
    },
    {
        key: 'simulation-distance',
        label: 'Simulation Distance',
        type: 'number',
        description: 'How far the world ticks around each player.',
    },
    {
        key: 'spawn-protection',
        label: 'Spawn Protection',
        type: 'number',
        description: 'Block radius around spawn that only ops can edit.',
    },
    {
        key: 'player-idle-timeout',
        label: 'Player Idle Timeout',
        type: 'number',
        description: 'Minutes before idle players are kicked. 0 disables this.',
    },
    bool('spawn-animals', 'Spawn Animals'),
    bool('spawn-monsters', 'Spawn Monsters'),
    bool('spawn-npcs', 'Spawn NPCs'),
    bool('generate-structures', 'Generate Structures'),
    bool('allow-nether', 'Allow Nether'),
    bool('allow-flight', 'Allow Flight'),
    bool('enable-command-block', 'Enable Command Blocks'),
    bool('force-gamemode', 'Force Gamemode', 'Set joining players back to the default gamemode.'),
    bool('hide-online-players', 'Hide Online Players'),
    bool('enable-status', 'Enable Status', 'Show this server in the multiplayer list.'),
    bool('enable-query', 'Enable Query'),
    bool('enable-rcon', 'Enable RCON'),
    bool('broadcast-console-to-ops', 'Broadcast Console To Ops'),
    bool('broadcast-rcon-to-ops', 'Broadcast RCON To Ops'),
    bool('prevent-proxy-connections', 'Prevent Proxy Connections'),
    bool('sync-chunk-writes', 'Sync Chunk Writes'),
    bool('use-native-transport', 'Use Native Transport'),
    bool('enforce-secure-profile', 'Enforce Secure Profile'),
    {
        key: 'resource-pack',
        label: 'Resource Pack URL',
        type: 'text',
    },
    {
        key: 'resource-pack-sha1',
        label: 'Resource Pack SHA-1',
        type: 'text',
    },
    bool('require-resource-pack', 'Require Resource Pack'),
    {
        key: 'resource-pack-prompt',
        label: 'Resource Pack Prompt',
        type: 'text',
    },
    {
        key: 'server-ip',
        label: 'Server IP',
        type: 'text',
        description: 'Leave empty unless you need to bind a specific address.',
    },
    {
        key: 'server-port',
        label: 'Server Port',
        type: 'number',
    },
    {
        key: 'query.port',
        label: 'Query Port',
        type: 'number',
    },
    {
        key: 'rcon.port',
        label: 'RCON Port',
        type: 'number',
    },
    {
        key: 'rcon.password',
        label: 'RCON Password',
        type: 'text',
    },
    {
        key: 'network-compression-threshold',
        label: 'Network Compression Threshold',
        type: 'number',
    },
    {
        key: 'max-tick-time',
        label: 'Max Tick Time',
        type: 'number',
        description: 'Milliseconds before the server watchdog kills the process. -1 disables it.',
    },
    {
        key: 'function-permission-level',
        label: 'Function Permission Level',
        type: 'number',
    },
    {
        key: 'op-permission-level',
        label: 'OP Permission Level',
        type: 'number',
    },
    {
        key: 'entity-broadcast-range-percentage',
        label: 'Entity Broadcast Range',
        type: 'number',
        description: 'Percentage of default entity tracking range.',
    },
];

export const PROPERTY_FIELD_MAP = SERVER_PROPERTY_FIELDS.reduce<Record<string, PropertyField>>((map, field) => {
    map[field.key] = field;
    return map;
}, {});

export const DEFAULT_SERVER_PROPERTIES = `#Minecraft server properties
max-players=20
motd=A Minecraft Server
online-mode=true
difficulty=easy
gamemode=survival
level-name=world
pvp=true
white-list=false
view-distance=10
simulation-distance=10
spawn-protection=16
max-world-size=29999984
enable-command-block=false
allow-flight=false
spawn-animals=true
spawn-monsters=true
spawn-npcs=true
generate-structures=true
broadcast-console-to-ops=true
broadcast-rcon-to-ops=true
`;
