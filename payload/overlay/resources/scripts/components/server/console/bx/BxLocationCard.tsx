import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ServerContext } from '@/state/server';
import { SocketEvent, SocketRequest } from '@/components/server/events';
import useWebsocketEvent from '@/plugins/useWebsocketEvent';
import { getBxConfig } from '@/components/server/console/bx/skin';
import { GlobeIcon } from '@/components/server/console/bx/BxIcons';

type CountryCode = 'in' | 'sg' | 'us' | 'de' | 'gb' | 'fr' | 'nl' | 'fi' | 'ca' | 'au' | 'jp' | 'ae';

const COUNTRIES: Record<CountryCode, { name: string; tokens: string[] }> = {
    in: { name: 'India', tokens: ['in', 'ind', 'india', 'mumbai', 'bom', 'delhi', 'noida', 'bangalore', 'bengaluru', 'blr', 'chennai', 'hyderabad', 'pune', 'kolkata'] },
    sg: { name: 'Singapore', tokens: ['sg', 'sgp', 'sin', 'singapore'] },
    us: { name: 'United States', tokens: ['us', 'usa', 'dallas', 'miami', 'ashburn', 'virginia', 'chicago', 'seattle', 'newyork', 'losangeles'] },
    de: { name: 'Germany', tokens: ['de', 'germany', 'frankfurt', 'fra', 'falkenstein', 'nuremberg', 'nbg'] },
    gb: { name: 'United Kingdom', tokens: ['uk', 'gb', 'london', 'lon'] },
    fr: { name: 'France', tokens: ['fr', 'france', 'paris', 'gravelines', 'roubaix', 'strasbourg'] },
    nl: { name: 'Netherlands', tokens: ['nl', 'netherlands', 'amsterdam', 'ams'] },
    fi: { name: 'Finland', tokens: ['fi', 'finland', 'helsinki', 'hel'] },
    ca: { name: 'Canada', tokens: ['ca', 'canada', 'toronto', 'montreal', 'beauharnois', 'bhs'] },
    au: { name: 'Australia', tokens: ['au', 'australia', 'sydney', 'syd', 'melbourne'] },
    jp: { name: 'Japan', tokens: ['jp', 'japan', 'tokyo', 'osaka'] },
    ae: { name: 'United Arab Emirates', tokens: ['ae', 'uae', 'dubai', 'dxb'] },
};

const CITIES: Record<string, string> = {
    mumbai: 'Mumbai', bom: 'Mumbai', delhi: 'Delhi', noida: 'Noida', bangalore: 'Bangalore', bengaluru: 'Bangalore',
    blr: 'Bangalore', chennai: 'Chennai', hyderabad: 'Hyderabad', pune: 'Pune', kolkata: 'Kolkata',
    dallas: 'Dallas', miami: 'Miami', ashburn: 'Ashburn', chicago: 'Chicago', seattle: 'Seattle', newyork: 'New York',
    losangeles: 'Los Angeles', frankfurt: 'Frankfurt', fra: 'Frankfurt', falkenstein: 'Falkenstein',
    nuremberg: 'Nuremberg', london: 'London', paris: 'Paris', gravelines: 'Gravelines', roubaix: 'Roubaix',
    strasbourg: 'Strasbourg', amsterdam: 'Amsterdam', helsinki: 'Helsinki', toronto: 'Toronto', montreal: 'Montreal',
    beauharnois: 'Beauharnois', sydney: 'Sydney', melbourne: 'Melbourne', tokyo: 'Tokyo', osaka: 'Osaka', dubai: 'Dubai',
};

const tokens = (value: string) =>
    value
        .toLowerCase()
        .replace(/new york/g, 'newyork')
        .replace(/los angeles/g, 'losangeles')
        .split(/[^a-z]+/)
        .filter(Boolean);

const titleCase = (value: string) =>
    value
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');

const detect = (words: string[]) => {
    let country: CountryCode | null = null;
    let city: string | null = null;
    for (const word of words) {
        if (!city && CITIES[word]) city = CITIES[word];
        if (!country) {
            const found = (Object.keys(COUNTRIES) as CountryCode[]).find((code) => COUNTRIES[code].tokens.includes(word));
            if (found) country = found;
        }
    }

    return { country, city };
};

const Flag = ({ code }: { code: CountryCode | null }) => {
    switch (code) {
        case 'in':
            return (
                <svg viewBox={'0 0 36 36'} aria-hidden={'true'}>
                    <rect width={'36'} height={'12'} fill={'#FF9933'} />
                    <rect y={'12'} width={'36'} height={'12'} fill={'#FFFFFF'} />
                    <rect y={'24'} width={'36'} height={'12'} fill={'#138808'} />
                    <circle cx={'18'} cy={'18'} r={'4.2'} fill={'none'} stroke={'#000080'} strokeWidth={'1.1'} />
                    <circle cx={'18'} cy={'18'} r={'0.9'} fill={'#000080'} />
                    <path
                        d={'M18 13.8v8.4M13.8 18h8.4M15.03 15.03l5.94 5.94M20.97 15.03l-5.94 5.94'}
                        stroke={'#000080'}
                        strokeWidth={'0.5'}
                    />
                </svg>
            );
        case 'sg':
            return (
                <svg viewBox={'0 0 36 36'} aria-hidden={'true'}>
                    <rect width={'36'} height={'18'} fill={'#EF3340'} />
                    <rect y={'18'} width={'36'} height={'18'} fill={'#FFFFFF'} />
                    <circle cx={'11'} cy={'9'} r={'5'} fill={'#FFFFFF'} />
                    <circle cx={'13'} cy={'9'} r={'5'} fill={'#EF3340'} />
                    <g fill={'#FFFFFF'}>
                        <circle cx={'17'} cy={'5.6'} r={'0.9'} />
                        <circle cx={'14.6'} cy={'7.4'} r={'0.9'} />
                        <circle cx={'19.4'} cy={'7.4'} r={'0.9'} />
                        <circle cx={'15.5'} cy={'10.2'} r={'0.9'} />
                        <circle cx={'18.5'} cy={'10.2'} r={'0.9'} />
                    </g>
                </svg>
            );
        case 'us':
            return (
                <svg viewBox={'0 0 36 36'} aria-hidden={'true'}>
                    <rect width={'36'} height={'36'} fill={'#FFFFFF'} />
                    {[0, 2, 4, 6, 8, 10, 12].map((i) => (
                        <rect key={i} y={(i * 36) / 13} width={'36'} height={36 / 13} fill={'#B22234'} />
                    ))}
                    <rect width={'17'} height={(7 * 36) / 13} fill={'#3C3B6E'} />
                </svg>
            );
        case 'de':
            return (
                <svg viewBox={'0 0 36 36'} aria-hidden={'true'}>
                    <rect width={'36'} height={'12'} fill={'#000000'} />
                    <rect y={'12'} width={'36'} height={'12'} fill={'#DD0000'} />
                    <rect y={'24'} width={'36'} height={'12'} fill={'#FFCE00'} />
                </svg>
            );
        case 'gb':
            return (
                <svg viewBox={'0 0 36 36'} aria-hidden={'true'}>
                    <rect width={'36'} height={'36'} fill={'#012169'} />
                    <path d={'M0 0 36 36M36 0 0 36'} stroke={'#FFFFFF'} strokeWidth={'7'} />
                    <path d={'M0 0 36 36M36 0 0 36'} stroke={'#C8102E'} strokeWidth={'2.5'} />
                    <path d={'M18 0v36M0 18h36'} stroke={'#FFFFFF'} strokeWidth={'10'} />
                    <path d={'M18 0v36M0 18h36'} stroke={'#C8102E'} strokeWidth={'6'} />
                </svg>
            );
        case 'fr':
            return (
                <svg viewBox={'0 0 36 36'} aria-hidden={'true'}>
                    <rect width={'12'} height={'36'} fill={'#002395'} />
                    <rect x={'12'} width={'12'} height={'36'} fill={'#FFFFFF'} />
                    <rect x={'24'} width={'12'} height={'36'} fill={'#ED2939'} />
                </svg>
            );
        case 'nl':
            return (
                <svg viewBox={'0 0 36 36'} aria-hidden={'true'}>
                    <rect width={'36'} height={'12'} fill={'#AE1C28'} />
                    <rect y={'12'} width={'36'} height={'12'} fill={'#FFFFFF'} />
                    <rect y={'24'} width={'36'} height={'12'} fill={'#21468B'} />
                </svg>
            );
        case 'fi':
            return (
                <svg viewBox={'0 0 36 36'} aria-hidden={'true'}>
                    <rect width={'36'} height={'36'} fill={'#FFFFFF'} />
                    <path d={'M13 0v36M0 18h36'} stroke={'#003580'} strokeWidth={'7'} />
                </svg>
            );
        case 'ca':
            return (
                <svg viewBox={'0 0 36 36'} aria-hidden={'true'}>
                    <rect width={'36'} height={'36'} fill={'#FFFFFF'} />
                    <rect width={'9'} height={'36'} fill={'#D80621'} />
                    <rect x={'27'} width={'9'} height={'36'} fill={'#D80621'} />
                    <path d={'M18 9l2 4 3-1-1 6 3-1-1 3 2 1-8 4-8-4 2-1-1-3 3 1-1-6 3 1z'} fill={'#D80621'} />
                </svg>
            );
        case 'au':
            return (
                <svg viewBox={'0 0 36 36'} aria-hidden={'true'}>
                    <rect width={'36'} height={'36'} fill={'#012169'} />
                    <path d={'M0 0 16 16M16 0 0 16'} stroke={'#FFFFFF'} strokeWidth={'3'} />
                    <path d={'M8 0v16M0 8h16'} stroke={'#FFFFFF'} strokeWidth={'4'} />
                    <path d={'M8 0v16M0 8h16'} stroke={'#C8102E'} strokeWidth={'2'} />
                    <g fill={'#FFFFFF'}>
                        <circle cx={'9'} cy={'26'} r={'2.4'} />
                        <circle cx={'26'} cy={'10'} r={'1.2'} />
                        <circle cx={'30'} cy={'17'} r={'1.2'} />
                        <circle cx={'26'} cy={'28'} r={'1.2'} />
                        <circle cx={'22'} cy={'18'} r={'1.2'} />
                    </g>
                </svg>
            );
        case 'jp':
            return (
                <svg viewBox={'0 0 36 36'} aria-hidden={'true'}>
                    <rect width={'36'} height={'36'} fill={'#FFFFFF'} />
                    <circle cx={'18'} cy={'18'} r={'7.5'} fill={'#BC002D'} />
                </svg>
            );
        case 'ae':
            return (
                <svg viewBox={'0 0 36 36'} aria-hidden={'true'}>
                    <rect width={'36'} height={'12'} fill={'#00732F'} />
                    <rect y={'12'} width={'36'} height={'12'} fill={'#FFFFFF'} />
                    <rect y={'24'} width={'36'} height={'12'} fill={'#000000'} />
                    <rect width={'10'} height={'36'} fill={'#FF0000'} />
                </svg>
            );
        default:
            return <GlobeIcon className={'bx-flag-globe'} />;
    }
};

export default () => {
    const node = ServerContext.useStoreState((state) => state.server.data!.node);
    const fqdn = ServerContext.useStoreState((state) => state.server.data!.sftpDetails.ip);
    const locationShort = ServerContext.useStoreState((state) => state.server.data!.nodeLocation);
    const locationLong = ServerContext.useStoreState((state) => state.server.data!.nodeLocationLong);
    const instance = ServerContext.useStoreState((state) => state.socket.instance);
    const connected = ServerContext.useStoreState((state) => state.socket.connected);
    const [ping, setPing] = useState<number | null>(null);
    const probeStarted = useRef<number | null>(null);
    const samples = useRef<number[]>([]);
    const support = getBxConfig().links.support;

    const place = useMemo(() => {
        const fromNames = detect(tokens(`${locationLong || ''} ${locationShort || ''}`));
        const fromHost = detect(tokens(fqdn.replace(/\.[^.]+\.[^.]+$/, '')));
        const country = fromNames.country || fromHost.country;
        const city = fromNames.city || fromHost.city;
        const countryName = country ? COUNTRIES[country].name : null;

        let title: string;
        if (locationLong && locationLong.trim()) title = locationLong.trim();
        else if (city && countryName && city !== countryName) title = `${city}, ${countryName}`;
        else if (countryName) title = countryName;
        else title = titleCase(locationShort || node);

        return { country, title, subtitle: countryName && countryName !== title ? countryName : node };
    }, [locationShort, locationLong, fqdn, node]);

    // Latency to the node, measured over the server's existing websocket: ask the daemon for
    // stats and time the reply. The median of recent probes hides the odd periodic stats
    // message that lands while a probe is waiting.
    useWebsocketEvent(SocketEvent.STATS, () => {
        if (probeStarted.current === null) return;
        const elapsed = performance.now() - probeStarted.current;
        probeStarted.current = null;
        samples.current = [...samples.current.slice(-4), elapsed];
        const sorted = [...samples.current].sort((a, b) => a - b);
        setPing(Math.max(1, Math.round(sorted[Math.floor(sorted.length / 2)])));
    });

    useEffect(() => {
        if (!connected || !instance) return;

        const probe = () => {
            probeStarted.current = performance.now();
            instance.send(SocketRequest.SEND_STATS);
        };
        const timers = [1200, 2600, 4000].map((delay) => setTimeout(probe, delay));
        const interval = setInterval(probe, 20000);

        return () => {
            timers.forEach(clearTimeout);
            clearInterval(interval);
            probeStarted.current = null;
        };
    }, [connected, instance]);

    return (
        <section className={'bx-card bx-location'}>
            <h3 className={'bx-card-title'}>Location</h3>
            <div className={'bx-location-box'}>
                <span className={'bx-flag'}>
                    <Flag code={place.country} />
                </span>
                <div className={'bx-location-copy'}>
                    <p className={'bx-location-name'}>
                        <span>{place.title}</span>
                        {ping !== null && (
                            <span className={`bx-ping ${ping > 150 ? 'is-slow' : ping > 80 ? 'is-mid' : ''}`}>
                                <span className={'bx-dot'} />
                                {ping} ms
                            </span>
                        )}
                    </p>
                    <p className={'bx-location-sub'}>{place.subtitle}</p>
                </div>
                {support && (
                    <a
                        className={'bx-btn bx-btn-dark'}
                        href={support}
                        target={support.startsWith('mailto:') ? undefined : '_blank'}
                        rel={'noreferrer'}
                        title={'Ask support to move this server to another location'}
                    >
                        Move
                    </a>
                )}
            </div>
        </section>
    );
};
