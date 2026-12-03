// Minecraft MOTD helpers: legacy colour codes, rendering segments,
// server.properties escaping and server-list width maths.

export interface McColor {
    code: string;
    name: string;
    hex: string;
}

export const COLORS: McColor[] = [
    { code: '0', name: 'Black', hex: '#000000' },
    { code: '1', name: 'Dark Blue', hex: '#0000AA' },
    { code: '2', name: 'Dark Green', hex: '#00AA00' },
    { code: '3', name: 'Dark Aqua', hex: '#00AAAA' },
    { code: '4', name: 'Dark Red', hex: '#AA0000' },
    { code: '5', name: 'Dark Purple', hex: '#AA00AA' },
    { code: '6', name: 'Gold', hex: '#FFAA00' },
    { code: '7', name: 'Gray', hex: '#AAAAAA' },
    { code: '8', name: 'Dark Gray', hex: '#555555' },
    { code: '9', name: 'Blue', hex: '#5555FF' },
    { code: 'a', name: 'Green', hex: '#55FF55' },
    { code: 'b', name: 'Aqua', hex: '#55FFFF' },
    { code: 'c', name: 'Red', hex: '#FF5555' },
    { code: 'd', name: 'Light Purple', hex: '#FF55FF' },
    { code: 'e', name: 'Yellow', hex: '#FFFF55' },
    { code: 'f', name: 'White', hex: '#FFFFFF' },
];

export const FORMATS = [
    { code: 'l', name: 'Bold', label: 'B' },
    { code: 'o', name: 'Italic', label: 'I' },
    { code: 'n', name: 'Underline', label: 'U' },
    { code: 'm', name: 'Strikethrough', label: 'S' },
    { code: 'k', name: 'Obfuscated', label: '?' },
    { code: 'r', name: 'Reset', label: 'R' },
];

// The server list draws the MOTD in gray unless a colour is set.
export const DEFAULT_COLOR = '#AAAAAA';
// Width of the MOTD area in the multiplayer list, in Minecraft font pixels.
export const MAX_LINE_WIDTH = 270;
export const MAX_LINES = 2;

const COLOR_MAP: Record<string, string> = COLORS.reduce((acc, c) => ({ ...acc, [c.code]: c.hex }), {});

export interface Segment {
    text: string;
    color: string;
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strike: boolean;
    obfuscated: boolean;
}

interface Style {
    color: string;
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strike: boolean;
    obfuscated: boolean;
}

const baseStyle = (): Style => ({
    color: DEFAULT_COLOR,
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    obfuscated: false,
});

/**
 * Splits MOTD text (using & or § codes) into styled segments, one array per
 * line. Styles carry over a line break, the same way the client does it.
 */
export const parseMotd = (text: string): Segment[][] => {
    const lines: Segment[][] = [[]];
    let style = baseStyle();
    let buffer = '';

    const flush = () => {
        if (buffer) {
            lines[lines.length - 1].push({ text: buffer, ...style });
            buffer = '';
        }
    };

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if ((ch === '&' || ch === '§') && i + 1 < text.length) {
            const code = text[i + 1].toLowerCase();
            if (COLOR_MAP[code]) {
                flush();
                style = { ...baseStyle(), color: COLOR_MAP[code] };
                i++;
                continue;
            }
            if ('lonmkr'.includes(code)) {
                flush();
                if (code === 'r') style = baseStyle();
                if (code === 'l') style = { ...style, bold: true };
                if (code === 'o') style = { ...style, italic: true };
                if (code === 'n') style = { ...style, underline: true };
                if (code === 'm') style = { ...style, strike: true };
                if (code === 'k') style = { ...style, obfuscated: true };
                i++;
                continue;
            }
        }
        if (ch === '\n') {
            flush();
            lines.push([]);
            continue;
        }
        buffer += ch;
    }
    flush();

    return lines;
};

/** Minecraft default font advance widths (glyph + 1px spacing). */
const charWidth = (ch: string): number => {
    if ("!',.:;i|".includes(ch)) return 2;
    if ('`l'.includes(ch)) return 3;
    if ('It[] '.includes(ch)) return 4;
    if ('"()*<>fk{}'.includes(ch)) return 5;
    if ('@~'.includes(ch)) return 7;
    return 6;
};

/** Pixel width of one line, as the server list would draw it. */
export const lineWidth = (segments: Segment[]): number =>
    segments.reduce(
        (sum, seg) =>
            sum + Array.from(seg.text).reduce((w, ch) => w + charWidth(ch) + (seg.bold && ch !== ' ' ? 1 : 0), 0),
        0
    );

/** Text without any colour or format codes. */
export const stripCodes = (text: string): string => text.replace(/[&§][0-9a-fk-or]/gi, '');

/** Adds leading spaces so a line sits in the middle of the server list. */
export const centerLine = (line: string): string => {
    const trimmed = line.replace(/^(\s|[&§][0-9a-fk-or])*/i, (lead) => lead.replace(/\s/g, ''));
    const width = lineWidth(parseMotd(trimmed)[0] || []);
    const spaces = Math.max(0, Math.floor((MAX_LINE_WIDTH - width) / 2 / 4));
    return ' '.repeat(spaces) + trimmed;
};

/** Shadow colour Minecraft draws under text: each channel divided by four. */
export const shadowOf = (hex: string): string => {
    const n = parseInt(hex.slice(1), 16);
    const r = ((n >> 16) & 255) >> 2;
    const g = ((n >> 8) & 255) >> 2;
    const b = (n & 255) >> 2;
    return `rgb(${r}, ${g}, ${b})`;
};

/** Decodes a raw server.properties value (Java .properties escapes). */
export const unescapeProperty = (raw: string): string =>
    raw
        .replace(/Â§/g, '§')
        .replace(/^\s+/, '')
        .replace(/\\u([0-9a-fA-F]{4})|\\(.)/g, (_m, hex: string | undefined, ch: string | undefined) => {
            if (hex) return String.fromCharCode(parseInt(hex, 16));
            if (ch === 'n') return '\n';
            if (ch === 't') return '\t';
            if (ch === 'r') return '';
            if (ch === 'f') return '';
            return ch || '';
        });

/**
 * Encodes a value for server.properties. Everything outside printable ASCII
 * becomes \uXXXX so it works on every Minecraft version, whatever charset
 * the server reads the file with.
 */
export const escapeProperty = (value: string): string => {
    let out = '';
    for (let i = 0; i < value.length; i++) {
        const ch = value[i];
        const code = value.charCodeAt(i);
        if (ch === '\\') out += '\\\\';
        else if (ch === '\n') out += '\\n';
        else if (ch === '\r') continue;
        else if (code < 0x20 || code > 0x7e) out += '\\u' + code.toString(16).toUpperCase().padStart(4, '0');
        else out += ch;
    }
    // Java drops leading spaces from a value unless the first one is escaped.
    return out.replace(/^ /, '\\ ');
};

/** Editor text (& codes) to the § form Minecraft reads. */
export const toSection = (text: string): string => text.replace(/&([0-9a-fk-or])/gi, '§$1');

/** § form to editor text (& codes). */
export const toAmpersand = (text: string): string => text.replace(/§([0-9a-fk-or])/gi, '&$1');

export interface MotdPreset {
    name: string;
    lines: [string, string];
}

export const PRESETS: MotdPreset[] = [
    { name: 'Survival', lines: ['&a&l{name} &8» &fSurvival', '&7Land claims, economy and a friendly community'] },
    { name: 'Network', lines: ['&6&l✦ &e&l{name} &6&l✦', '&bSkyBlock &8| &aSurvival &8| &dMinigames'] },
    { name: 'Event', lines: ['&d&l★ EVENT LIVE ★ &f{name}', '&bDouble XP all weekend &7- join now!'] },
    { name: 'New season', lines: ['&b&lNEW SEASON &8» &f{name}', '&7Fresh map, new ranks and rewards'] },
    { name: 'Maintenance', lines: ['&c&lMAINTENANCE &8» &7{name}', '&7We will be back shortly. Check our Discord.'] },
    { name: 'Minimal', lines: ['&f{name}', '&7A Minecraft server'] },
];
