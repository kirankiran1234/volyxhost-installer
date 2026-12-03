export type PropertyLine =
    | { kind: 'blank' }
    | { kind: 'comment'; text: string }
    | { kind: 'property'; key: string; value: string };

export const parseProperties = (raw: string): PropertyLine[] =>
    raw.replace(/\r\n/g, '\n').split('\n').map((line) => {
        if (line.trim() === '') {
            return { kind: 'blank' as const };
        }

        const trimmed = line.trimStart();
        if (trimmed.startsWith('#') || trimmed.startsWith('!')) {
            return { kind: 'comment' as const, text: line };
        }

        const eq = line.indexOf('=');
        if (eq === -1) {
            return { kind: 'comment' as const, text: line };
        }

        return {
            kind: 'property' as const,
            key: line.slice(0, eq).trim(),
            value: line.slice(eq + 1),
        };
    });

export const linesToMap = (lines: PropertyLine[]): Record<string, string> => {
    const map: Record<string, string> = {};
    lines.forEach((line) => {
        if (line.kind === 'property') {
            map[line.key] = line.value;
        }
    });
    return map;
};

export const serializeProperties = (lines: PropertyLine[], values: Record<string, string>): string => {
    const seen = new Set<string>();
    const out: string[] = [];

    lines.forEach((line) => {
        if (line.kind === 'blank') {
            out.push('');
            return;
        }
        if (line.kind === 'comment') {
            out.push(line.text);
            return;
        }
        seen.add(line.key);
        out.push(`${line.key}=${values[line.key] ?? line.value}`);
    });

    Object.keys(values).forEach((key) => {
        if (!seen.has(key)) {
            out.push(`${key}=${values[key]}`);
        }
    });

    return `${out.join('\n').replace(/\n+$/, '')}\n`;
};
