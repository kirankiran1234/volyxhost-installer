import { linesToMap, parseProperties, serializeProperties } from '@/lib/properties';
import { getYamlValue, setYamlValue } from './yamlLines';

export type Profile = 'balanced' | 'performance';
export type Software = 'paper' | 'purpur' | 'spigot' | 'fabric' | 'forge' | 'vanilla' | 'proxy' | 'unknown';
export type FileKey = 'properties' | 'spigot' | 'bukkit' | 'paperWorld';

export const FILES: Record<FileKey, string> = {
    properties: '/server.properties',
    spigot: '/spigot.yml',
    bukkit: '/bukkit.yml',
    paperWorld: '/config/paper-world-defaults.yml',
};

export const SOFTWARE_LABEL: Record<Software, string> = {
    paper: 'Paper',
    purpur: 'Purpur',
    spigot: 'Spigot',
    fabric: 'Fabric',
    forge: 'Forge',
    vanilla: 'Vanilla',
    proxy: 'Proxy',
    unknown: 'Unknown',
};

/** lower: only lower a value. higher: only raise it. equal: set exactly. limit: -1 means no limit. */
type Rule = 'lower' | 'higher' | 'equal' | 'limit';

export type Category = 'Chunks' | 'Entities' | 'Mobs' | 'Network' | 'Disk' | 'Redstone';

interface Setting {
    id: string;
    label: string;
    file: FileKey;
    key: string[];
    category: Category;
    rule: Rule;
    gameplay?: boolean;
    value: (profile: Profile, memoryMb: number) => string | null;
}

const byMemory = (memoryMb: number, small: number, medium: number, large: number) => {
    const mem = memoryMb <= 0 ? Infinity : memoryMb;
    if (mem <= 2048) return String(small);
    if (mem <= 4096) return String(medium);
    return String(large);
};

const both = (value: string) => () => value;
const perfOnly = (value: string) => (profile: Profile) => (profile === 'performance' ? value : null);
const pick = (balanced: string | null, performance: string) => (profile: Profile) =>
    profile === 'performance' ? performance : balanced;

const SPIGOT = ['world-settings', 'default'];

export const SETTINGS: Setting[] = [
    // server.properties
    { id: 'view-distance', label: 'View distance', file: 'properties', key: ['view-distance'], category: 'Chunks', rule: 'lower',
        value: (p, m) => (p === 'performance' ? byMemory(m, 5, 6, 8) : byMemory(m, 6, 8, 10)) },
    { id: 'simulation-distance', label: 'Simulation distance', file: 'properties', key: ['simulation-distance'], category: 'Chunks', rule: 'lower',
        value: (p, m) => (p === 'performance' ? byMemory(m, 4, 4, 6) : byMemory(m, 6, 6, 8)) },
    { id: 'sync-chunk-writes', label: 'Synchronous chunk writes', file: 'properties', key: ['sync-chunk-writes'], category: 'Disk', rule: 'equal',
        value: both('false') },
    { id: 'entity-broadcast', label: 'Entity broadcast range', file: 'properties', key: ['entity-broadcast-range-percentage'], category: 'Network', rule: 'lower',
        value: perfOnly('75') },

    // spigot.yml
    { id: 'ear-animals', label: 'Activation range: animals', file: 'spigot', key: [...SPIGOT, 'entity-activation-range', 'animals'], category: 'Entities', rule: 'lower',
        value: pick('24', '16') },
    { id: 'ear-monsters', label: 'Activation range: monsters', file: 'spigot', key: [...SPIGOT, 'entity-activation-range', 'monsters'], category: 'Entities', rule: 'lower',
        value: perfOnly('24') },
    { id: 'ear-misc', label: 'Activation range: misc', file: 'spigot', key: [...SPIGOT, 'entity-activation-range', 'misc'], category: 'Entities', rule: 'lower',
        value: pick('12', '8') },
    { id: 'ear-water', label: 'Activation range: water', file: 'spigot', key: [...SPIGOT, 'entity-activation-range', 'water'], category: 'Entities', rule: 'lower',
        value: pick('12', '8') },
    { id: 'ear-villagers', label: 'Activation range: villagers', file: 'spigot', key: [...SPIGOT, 'entity-activation-range', 'villagers'], category: 'Entities', rule: 'lower',
        value: pick('24', '16') },
    { id: 'etr-animals', label: 'Tracking range: animals', file: 'spigot', key: [...SPIGOT, 'entity-tracking-range', 'animals'], category: 'Network', rule: 'lower',
        value: pick('64', '48') },
    { id: 'etr-monsters', label: 'Tracking range: monsters', file: 'spigot', key: [...SPIGOT, 'entity-tracking-range', 'monsters'], category: 'Network', rule: 'lower',
        value: pick('64', '48') },
    { id: 'etr-misc', label: 'Tracking range: misc', file: 'spigot', key: [...SPIGOT, 'entity-tracking-range', 'misc'], category: 'Network', rule: 'lower',
        value: pick('48', '32') },
    { id: 'merge-item', label: 'Item merge radius', file: 'spigot', key: [...SPIGOT, 'merge-radius', 'item'], category: 'Entities', rule: 'higher',
        value: pick('2.5', '3.5') },
    { id: 'merge-exp', label: 'XP orb merge radius', file: 'spigot', key: [...SPIGOT, 'merge-radius', 'exp'], category: 'Entities', rule: 'higher',
        value: both('4.0') },
    { id: 'nerf-spawner', label: 'Spawner mobs without AI', file: 'spigot', key: [...SPIGOT, 'nerf-spawner-mobs'], category: 'Mobs', rule: 'equal', gameplay: true,
        value: perfOnly('true') },

    // bukkit.yml
    { id: 'limit-monsters', label: 'Mob cap: monsters', file: 'bukkit', key: ['spawn-limits', 'monsters'], category: 'Mobs', rule: 'lower',
        value: pick('50', '35') },
    { id: 'limit-animals', label: 'Mob cap: animals', file: 'bukkit', key: ['spawn-limits', 'animals'], category: 'Mobs', rule: 'lower',
        value: pick('10', '8') },
    { id: 'limit-water', label: 'Mob cap: water animals', file: 'bukkit', key: ['spawn-limits', 'water-animals'], category: 'Mobs', rule: 'lower',
        value: pick('5', '3') },
    { id: 'limit-water-ambient', label: 'Mob cap: water ambient', file: 'bukkit', key: ['spawn-limits', 'water-ambient'], category: 'Mobs', rule: 'lower',
        value: pick('10', '5') },
    { id: 'limit-ambient', label: 'Mob cap: ambient', file: 'bukkit', key: ['spawn-limits', 'ambient'], category: 'Mobs', rule: 'lower',
        value: pick('5', '2') },
    { id: 'ticks-monster', label: 'Monster spawn interval (ticks)', file: 'bukkit', key: ['ticks-per', 'monster-spawns'], category: 'Mobs', rule: 'higher',
        value: pick('4', '10') },
    { id: 'chunk-gc', label: 'Chunk unload check (ticks)', file: 'bukkit', key: ['chunk-gc', 'period-in-ticks'], category: 'Chunks', rule: 'lower',
        value: both('400') },

    // config/paper-world-defaults.yml
    { id: 'unloaded-chunks', label: 'Block movement into unloaded chunks', file: 'paperWorld', key: ['chunks', 'prevent-moving-into-unloaded-chunks'], category: 'Chunks', rule: 'equal',
        value: both('true') },
    { id: 'autosave-chunks', label: 'Chunks saved per tick', file: 'paperWorld', key: ['chunks', 'max-auto-save-chunks-per-tick'], category: 'Disk', rule: 'lower',
        value: pick('12', '8') },
    { id: 'save-arrow', label: 'Saved arrows per chunk', file: 'paperWorld', key: ['chunks', 'entity-per-chunk-save-limit', 'arrow'], category: 'Entities', rule: 'limit',
        value: both('16') },
    { id: 'save-xp', label: 'Saved XP orbs per chunk', file: 'paperWorld', key: ['chunks', 'entity-per-chunk-save-limit', 'experience_orb'], category: 'Entities', rule: 'limit',
        value: both('16') },
    { id: 'save-snowball', label: 'Saved snowballs per chunk', file: 'paperWorld', key: ['chunks', 'entity-per-chunk-save-limit', 'snowball'], category: 'Entities', rule: 'limit',
        value: both('8') },
    { id: 'explosions', label: 'Optimized explosions', file: 'paperWorld', key: ['environment', 'optimize-explosions'], category: 'Entities', rule: 'equal',
        value: both('true') },
    { id: 'collisions', label: 'Max entity collisions', file: 'paperWorld', key: ['collisions', 'max-entity-collisions'], category: 'Entities', rule: 'lower',
        value: pick('4', '2') },
    { id: 'spawner-rate', label: 'Spawner tick rate', file: 'paperWorld', key: ['tick-rates', 'mob-spawner'], category: 'Mobs', rule: 'higher',
        value: perfOnly('2') },
    { id: 'redstone', label: 'Redstone engine', file: 'paperWorld', key: ['misc', 'redstone-implementation'], category: 'Redstone', rule: 'equal', gameplay: true,
        value: perfOnly('ALTERNATE_CURRENT') },
    { id: 'hopper-event', label: 'Hopper move events', file: 'paperWorld', key: ['hopper', 'disable-move-event'], category: 'Entities', rule: 'equal', gameplay: true,
        value: perfOnly('true') },
    { id: 'armor-stand-tick', label: 'Armor stand ticking', file: 'paperWorld', key: ['entities', 'armor-stands', 'tick'], category: 'Entities', rule: 'equal', gameplay: true,
        value: perfOnly('false') },
];

export const filesFor = (software: Software): FileKey[] => {
    if (software === 'paper' || software === 'purpur') return ['properties', 'spigot', 'bukkit', 'paperWorld'];
    if (software === 'spigot') return ['properties', 'spigot', 'bukkit'];
    if (software === 'proxy' || software === 'unknown') return [];
    return ['properties'];
};

export type FileContents = Partial<Record<FileKey, string>>;

export interface Change {
    id: string;
    label: string;
    file: FileKey;
    category: Category;
    gameplay: boolean;
    current: string;
    target: string;
}

const readValue = (contents: string, setting: Setting): string | null => {
    if (setting.file === 'properties') {
        const map = linesToMap(parseProperties(contents));
        const value = map[setting.key[0]];
        return value === undefined ? null : value.trim();
    }
    return getYamlValue(contents, setting.key);
};

const needsChange = (rule: Rule, current: string, target: string): boolean => {
    const a = Number(current);
    const b = Number(target);
    const numeric = current !== '' && !Number.isNaN(a) && !Number.isNaN(b);
    switch (rule) {
        case 'lower':
            return numeric ? a > b : false;
        case 'higher':
            return numeric ? a < b : false;
        case 'limit':
            return numeric ? a < 0 || a > b : false;
        default:
            return current.toLowerCase() !== target.toLowerCase();
    }
};

export interface Analysis {
    changes: Change[];
    optimal: number;
}

/** Works out which settings would improve this server for the chosen profile. */
export const analyse = (files: FileContents, profile: Profile, memoryMb: number): Analysis => {
    const changes: Change[] = [];
    let optimal = 0;

    SETTINGS.forEach((setting) => {
        const contents = files[setting.file];
        if (contents === undefined) return;
        const target = setting.value(profile, memoryMb);
        if (target === null) return;
        const current = readValue(contents, setting);
        if (current === null) return;
        if (needsChange(setting.rule, current, target)) {
            changes.push({
                id: setting.id,
                label: setting.label,
                file: setting.file,
                category: setting.category,
                gameplay: !!setting.gameplay,
                current,
                target,
            });
        } else {
            optimal++;
        }
    });

    return { changes, optimal };
};

/** Applies the selected changes and returns the new contents of each touched file. */
export const applyChanges = (files: FileContents, changes: Change[]): FileContents => {
    const out: FileContents = {};
    changes.forEach((change) => {
        const setting = SETTINGS.find((s) => s.id === change.id);
        const base = out[change.file] ?? files[change.file];
        if (!setting || base === undefined) return;

        if (setting.file === 'properties') {
            const lines = parseProperties(base);
            const map = linesToMap(lines);
            out[change.file] = serializeProperties(lines, { ...map, [setting.key[0]]: change.target });
            return;
        }

        const next = setYamlValue(base, setting.key, change.target);
        if (next !== null) out[change.file] = next;
    });
    return out;
};

/** Works out the server software from the files in its root folder. */
export const detectSoftware = (root: string[], config: string[]): Software => {
    const has = (name: string) => root.includes(name);
    if (has('velocity.toml') || (has('config.yml') && has('modules.yml') && !has('server.properties'))) return 'proxy';
    if (has('purpur.yml')) return 'purpur';
    if (config.includes('paper-global.yml') || config.includes('paper-world-defaults.yml')) return 'paper';
    if (has('spigot.yml')) return 'spigot';
    if (has('.fabric') || has('fabric-server-launcher.properties') || root.some((n) => /^fabric-server-launch/i.test(n))) return 'fabric';
    if (has('user_jvm_args.txt') || has('unix_args.txt') || root.some((n) => /^forge.*\.jar$/i.test(n))) return 'forge';
    if (has('server.properties')) return 'vanilla';
    return 'unknown';
};
