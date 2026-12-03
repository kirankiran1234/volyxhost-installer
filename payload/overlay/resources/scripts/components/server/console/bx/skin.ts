// Shared helpers for the Bisect-style VolyxHost skin.
//
// The skin is switched on by the `aabisect` Blueprint dashboard wrapper, which
// sets `window.BxConfig` and adds the `bx-skin` class to <html> before React
// boots. When it is off, every component in this folder stays unused and the
// panel renders its previous layout.

export interface BxConfig {
    enabled: boolean;
    links: {
        billing: string | null;
        support: string | null;
        discord: string | null;
    };
}

const fallback: BxConfig = { enabled: false, links: { billing: null, support: null, discord: null } };

export const getBxConfig = (): BxConfig => {
    const config = (window as unknown as { BxConfig?: Partial<BxConfig> }).BxConfig;
    if (!config) return fallback;

    return {
        enabled: !!config.enabled,
        links: { ...fallback.links, ...(config.links || {}) },
    };
};

export const isBxSkin = (): boolean =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('bx-skin');

export const isMinecraftServer = (server: {
    eggFeatures?: string[];
    dockerImage?: string;
    invocation?: string;
    BlueprintFramework?: { nestId?: number };
}): boolean => {
    if (server.BlueprintFramework?.nestId === 5) return false;
    if ((server.eggFeatures || []).some((feature) => feature === 'eula' || feature === 'java_version')) return true;

    return /java|paper|spigot|forge|fabric|purpur|quilt|minecraft|folia|velocity|bungeecord|waterfall/i.test(
        `${server.dockerImage || ''} ${server.invocation || ''}`
    );
};
