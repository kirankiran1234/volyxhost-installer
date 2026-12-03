// Minimal, comment-preserving access to scalar values in YAML files.
// Only the value on the matching line is changed; everything else in the
// file (comments, ordering, formatting) stays exactly as it was.

interface Hit {
    line: number;
    keyEnd: number;
    value: string;
}

const KEY_LINE = /^(\s*)(?:"([^"]+)"|'([^']+)'|([^\s#"'][^:#]*?))\s*:(\s*)(.*)$/;

const stripValue = (raw: string): string => {
    let value = raw;
    // Drop a trailing comment that is not inside quotes.
    if (!/^["']/.test(value)) value = value.replace(/\s+#.*$/, '');
    return value.trim().replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
};

const find = (text: string, path: string[]): Hit | null => {
    const lines = text.split('\n');
    const stack: { indent: number; key: string }[] = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].replace(/\r$/, '');
        if (!line.trim() || line.trimStart().startsWith('#') || line.trimStart().startsWith('- ')) continue;
        const match = KEY_LINE.exec(line);
        if (!match) continue;

        const indent = match[1].length;
        const key = (match[2] ?? match[3] ?? match[4] ?? '').trim();
        while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
        stack.push({ indent, key });

        if (stack.length !== path.length) continue;
        if (!stack.every((entry, idx) => entry.key === path[idx])) continue;

        const value = match[6];
        if (!value.trim() || value.trim().startsWith('#')) return null; // a section, not a scalar
        return { line: i, keyEnd: line.length - value.length, value };
    }

    return null;
};

/** Current scalar value at `path`, or null when the key is missing. */
export const getYamlValue = (text: string, path: string[]): string | null => {
    const hit = find(text, path);
    return hit ? stripValue(hit.value) : null;
};

/** Returns the text with the value at `path` replaced, or null when missing. */
export const setYamlValue = (text: string, path: string[], value: string): string | null => {
    const hit = find(text, path);
    if (!hit) return null;
    const lines = text.split('\n');
    const original = lines[hit.line];
    const carriage = original.endsWith('\r') ? '\r' : '';
    const quoted = /^\s*"/.test(hit.value) ? `"${value}"` : /^\s*'/.test(hit.value) ? `'${value}'` : value;
    lines[hit.line] = original.slice(0, hit.keyEnd).replace(/\r$/, '') + quoted + carriage;
    return lines.join('\n');
};
