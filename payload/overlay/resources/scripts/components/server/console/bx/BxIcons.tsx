import React from 'react';

type IconProps = React.SVGProps<SVGSVGElement>;

const base = (children: React.ReactNode) => {
    const Icon = (props: IconProps) => (
        <svg
            viewBox={'0 0 24 24'}
            fill={'none'}
            stroke={'currentColor'}
            strokeWidth={2}
            strokeLinecap={'round'}
            strokeLinejoin={'round'}
            aria-hidden={'true'}
            focusable={'false'}
            {...props}
        >
            {children}
        </svg>
    );

    return Icon;
};

export const PlayIcon = base(<path d={'M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5Z'} />);

export const StopIcon = base(<rect x={'5'} y={'5'} width={'14'} height={'14'} rx={'2.5'} />);

export const RestartIcon = base(
    <>
        <path d={'M3 12a9 9 0 0 1 15.36-6.36L21 8'} />
        <path d={'M21 3v5h-5'} />
        <path d={'M21 12a9 9 0 0 1-15.36 6.36L3 16'} />
        <path d={'M3 21v-5h5'} />
    </>
);

export const LinkIcon = base(
    <>
        <path d={'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71'} />
        <path d={'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'} />
    </>
);

export const PencilIcon = base(
    <>
        <path d={'M16.86 3.49a2.1 2.1 0 1 1 2.97 2.97L7.5 18.79 3 20l1.21-4.5L16.86 3.49Z'} />
        <path d={'M14.5 6 18 9.5'} />
    </>
);

export const SwapIcon = base(
    <>
        <path d={'M7 4 3 8l4 4'} />
        <path d={'M3 8h14'} />
        <path d={'m17 20 4-4-4-4'} />
        <path d={'M21 16H7'} />
    </>
);

export const DownloadBoxIcon = base(
    <>
        <rect x={'4'} y={'3'} width={'16'} height={'18'} rx={'3'} />
        <path d={'M12 7v7'} />
        <path d={'m9 11 3 3 3-3'} />
        <path d={'M9 17h6'} />
    </>
);

export const SendIcon = (props: IconProps) => (
    <svg viewBox={'0 0 24 24'} aria-hidden={'true'} focusable={'false'} {...props}>
        <path fill={'currentColor'} d={'M22 2 2.6 9.55c-.86.33-.84 1.56.03 1.86L10 14l2.6 7.37c.3.87 1.53.89 1.86.03L22 2Z'} />
        <path fill={'rgba(0,0,0,0.28)'} d={'M22 2 10 14l.9 2.55L22 2Z'} />
    </svg>
);

export const ChevronDownIcon = base(<path d={'m6 9 6 6 6-6'} />);

export const ChevronsLeftIcon = base(
    <>
        <path d={'m11 17-5-5 5-5'} />
        <path d={'m18 17-5-5 5-5'} />
    </>
);

export const ChevronsRightIcon = base(
    <>
        <path d={'m13 17 5-5-5-5'} />
        <path d={'m6 17 5-5-5-5'} />
    </>
);

export const ChartIcon = base(
    <>
        <rect x={'3'} y={'3'} width={'18'} height={'18'} rx={'3'} />
        <path d={'M8 16v-4'} />
        <path d={'M12 16V8'} />
        <path d={'M16 16v-6'} />
    </>
);

export const RocketIcon = base(
    <>
        <path d={'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09Z'} />
        <path d={'m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2Z'} />
        <path d={'M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0'} />
        <path d={'M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5'} />
    </>
);

export const TasksIcon = base(
    <>
        <path d={'M13 5h8'} />
        <path d={'M13 12h8'} />
        <path d={'M13 19h8'} />
        <path d={'m3 17 2 2 4-4'} />
        <path d={'m3 7 2 2 4-4'} />
    </>
);

export const NotesIcon = base(
    <>
        <path d={'M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z'} />
        <path d={'M15 3v6h6'} />
        <path d={'M7 13h6'} />
        <path d={'M7 17h8'} />
    </>
);

export const GlobeIcon = base(
    <>
        <circle cx={'12'} cy={'12'} r={'10'} />
        <path d={'M2 12h20'} />
        <path d={'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z'} />
    </>
);

export const CloseIcon = base(
    <>
        <path d={'M18 6 6 18'} />
        <path d={'m6 6 12 12'} />
    </>
);
