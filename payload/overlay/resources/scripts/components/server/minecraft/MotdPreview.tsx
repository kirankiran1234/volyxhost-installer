import React, { useEffect, useMemo, useState } from 'react';
import { MAX_LINES, parseMotd, Segment, shadowOf } from './motd';

const OBFUSCATE_POOL = 'ABCDEFGHJKLMNOPQRSTUVWXYZabcdeghjmnopqrsuvwxyz0123456789#$%&?';

const scramble = (text: string) =>
    Array.from(text)
        .map((ch) => (ch === ' ' ? ' ' : OBFUSCATE_POOL[Math.floor(Math.random() * OBFUSCATE_POOL.length)]))
        .join('');

const segmentStyle = (seg: Segment, shadow: number): React.CSSProperties => {
    const decorations = [seg.underline ? 'underline' : '', seg.strike ? 'line-through' : ''].filter(Boolean).join(' ');
    return {
        color: seg.color,
        textShadow: shadow ? `${shadow}px ${shadow}px 0 ${shadowOf(seg.color)}` : undefined,
        fontWeight: seg.bold ? 800 : 400,
        fontStyle: seg.italic ? 'italic' : 'normal',
        textDecoration: decorations || 'none',
    };
};

interface LinesProps {
    text: string;
    shadow?: number;
    className?: string;
}

/** Renders MOTD text (& or § codes) as Minecraft would colour it. */
export const MotdLines = ({ text, shadow = 2, className = 'vxm-mc-line' }: LinesProps) => {
    const lines = useMemo(() => parseMotd(text).slice(0, MAX_LINES), [text]);
    const hasObfuscated = useMemo(() => lines.some((line) => line.some((seg) => seg.obfuscated)), [lines]);
    const [, setTick] = useState(0);

    useEffect(() => {
        if (!hasObfuscated) return;
        const timer = setInterval(() => setTick((t) => t + 1), 90);
        return () => clearInterval(timer);
    }, [hasObfuscated]);

    return (
        <>
            {lines.map((line, i) => (
                <div key={i} className={className}>
                    {line.map((seg, j) => (
                        <span key={j} style={segmentStyle(seg, shadow)}>
                            {seg.obfuscated ? scramble(seg.text) : seg.text}
                        </span>
                    ))}
                </div>
            ))}
        </>
    );
};

interface PreviewProps {
    text: string;
    serverName: string;
    iconUrl?: string | null;
    maxPlayers?: string;
}

/** A Minecraft multiplayer list entry: icon, name, MOTD, players, ping. */
export default ({ text, serverName, iconUrl, maxPlayers = '20' }: PreviewProps) => (
    <div className={'vxm-mc-wrap'}>
        <div className={'vxm-mc-row'}>
            <div className={'vxm-mc-icon'}>
                {iconUrl ? <img src={iconUrl} alt={'Server icon'} /> : <i className={'bi bi-box'} />}
            </div>
            <div className={'vxm-mc-body'}>
                <div className={'vxm-mc-top'}>
                    <span className={'vxm-mc-name'}>{serverName || 'Minecraft Server'}</span>
                    <span className={'vxm-mc-players'}>
                        0/{maxPlayers || '20'}
                        <span className={'vxm-mc-ping'} aria-hidden>
                            {[4, 6, 8, 11, 14].map((h) => (
                                <i key={h} style={{ height: h }} />
                            ))}
                        </span>
                    </span>
                </div>
                <MotdLines text={text} />
            </div>
        </div>
    </div>
);
