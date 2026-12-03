export type LogLevel = 'info' | 'warning' | 'error';
export type LogFilter = 'all' | LogLevel;
export type LogEntry = { text: string; level: LogLevel };

export const stripAnsi = (text: string) => text.replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, '').replace(/\u001b\][^\u0007]*(?:\u0007|\u001b\\)/g, '');

export function classifyLog(text: string, previous: LogLevel = 'info'): LogLevel {
    const plain = stripAnsi(text);
    // Plugins can emit a second severity tag after Paper's outer INFO prefix.
    const prefix = plain.match(/^(?:\s*\[[^\]\r\n]*\]\s*:?\s*)+/)?.[0] || '';
    const pluginLevel = prefix.match(/\[\s*(ERROR|FATAL|SEVERE|WARN|WARNING)\s*\]/i);
    if (pluginLevel) return /^(WARN|WARNING)$/i.test(pluginLevel[1]) ? 'warning' : 'error';
    const tag = plain.match(/\[[^\]\r\n]*\b(ERROR|FATAL|SEVERE|WARN|WARNING|INFO|DEBUG|TRACE)\b[^\]\r\n]*\]/i)
        || plain.match(/^(ERROR|FATAL|SEVERE|WARN|WARNING|INFO|DEBUG|TRACE)(?:\s|:)/i);
    if (tag) {
        const level = tag[1].toUpperCase();
        return ['ERROR', 'FATAL', 'SEVERE'].includes(level) ? 'error' : ['WARN', 'WARNING'].includes(level) ? 'warning' : 'info';
    }
    if (/^(?:Caused by:|Suppressed:|[\w.$]+(?:Exception|Error)(?::|$))/.test(plain.trim())) return 'error';
    if (/^\s+(?:at\s|\.\.\. \d+ (?:more|common)|Suppressed:)/.test(plain)) return previous;
    return 'info';
}

export class ConsoleLogBuffer {
    entries: LogEntry[] = [];
    counts = { all: 0, info: 0, warning: 0, error: 0 };
    constructor(readonly limit = 5000) {}

    append(text: string, forced?: LogLevel): LogEntry[] {
        const added: LogEntry[] = [];
        for (const line of text.replace(/\r\n/g, '\n').replace(/[\r\n]+$/, '').split('\n')) {
            const entry = { text: line, level: forced || classifyLog(line, this.entries[this.entries.length - 1]?.level) };
            this.entries.push(entry);
            this.counts.all++;
            this.counts[entry.level]++;
            added.push(entry);
            if (this.entries.length > this.limit) {
                const removed = this.entries.shift()!;
                this.counts.all--;
                this.counts[removed.level]--;
            }
        }
        return added;
    }

    visible(filter: LogFilter): LogEntry[] {
        return filter === 'all' ? this.entries : this.entries.filter(entry => entry.level === filter);
    }

    clear(): void {
        this.entries = [];
        this.counts = { all: 0, info: 0, warning: 0, error: 0 };
    }
}
