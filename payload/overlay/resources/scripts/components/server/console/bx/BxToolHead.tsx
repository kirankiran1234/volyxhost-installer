import React from 'react';

// Page header for the Minecraft tool pages (MOTD Maker, Server Icon, Performance) in the VolyxHost skin.

type Tone = 'violet' | 'green' | 'amber' | 'blue';

const paths: Record<string, React.ReactNode> = {
    motd: (
        <>
            <path d={'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'} />
            <path d={'M8 9h8'} />
            <path d={'M8 13h5'} />
        </>
    ),
    icon: (
        <>
            <rect x={'3'} y={'3'} width={'18'} height={'18'} rx={'3'} />
            <circle cx={'9'} cy={'9'} r={'2'} />
            <path d={'m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21'} />
        </>
    ),
    performance: (
        <>
            <path d={'M12 14l4-4'} />
            <path d={'M3.34 19a10 10 0 1 1 17.32 0'} />
            <path d={'M12 14h.01'} />
        </>
    ),
};

export default ({
    icon,
    title,
    subtitle,
    tone = 'violet',
    tag,
}: {
    icon: 'motd' | 'icon' | 'performance';
    title: string;
    subtitle: string;
    tone?: Tone;
    tag?: string;
}) => (
    <div className={'bxt-head'}>
        <span className={`bxt-head-icon is-${tone}`}>
            <svg
                viewBox={'0 0 24 24'}
                fill={'none'}
                stroke={'currentColor'}
                strokeWidth={2}
                strokeLinecap={'round'}
                strokeLinejoin={'round'}
                aria-hidden={'true'}
            >
                {paths[icon]}
            </svg>
        </span>
        <div className={'bxt-head-copy'}>
            <h1>
                {title}
                {tag ? <code>{tag}</code> : null}
            </h1>
            <p>{subtitle}</p>
        </div>
    </div>
);
