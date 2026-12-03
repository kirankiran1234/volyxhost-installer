import React, { useEffect, useState } from 'react';
import copyToClipboard from 'copy-to-clipboard';
import classNames from 'classnames';

interface Props {
    // The text that is copied (and shown, unless children are given).
    value: string;
    children?: React.ReactNode;
    // Turn off when a parent element already copies or navigates on click.
    copy?: boolean;
    className?: string;
}

/**
 * An address or IP that stays blurred until hovered (or focused), and copies itself on click.
 * The blur itself is styled in the Bisect skin (`.bx-ip` in bisect.css).
 */
const BxBlur = ({ value, children, copy = true, className }: Props) => {
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!copied) return;
        const timeout = setTimeout(() => setCopied(false), 1400);

        return () => clearTimeout(timeout);
    }, [copied]);

    const doCopy = (event: React.SyntheticEvent) => {
        if (!copy) return;
        event.preventDefault();
        event.stopPropagation();
        copyToClipboard(value);
        setCopied(true);
    };

    return (
        <span
            className={classNames('bx-ip', { 'is-copyable': copy, 'is-copied': copied }, className)}
            title={copy ? 'Hover to reveal · Click to copy' : 'Hover to reveal'}
            tabIndex={copy ? 0 : undefined}
            role={copy ? 'button' : undefined}
            aria-label={copy ? `Copy ${value}` : undefined}
            onClick={copy ? doCopy : undefined}
            onKeyDown={
                copy
                    ? (event) => {
                          if (event.key === 'Enter' || event.key === ' ') doCopy(event);
                      }
                    : undefined
            }
        >
            <span className={'bx-ip-text'}>{children ?? value}</span>
        </span>
    );
};

export default BxBlur;
