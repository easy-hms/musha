let launchToken: string | null = null;

export function captureSetupToken() {
    if (typeof window === 'undefined' || !['/setup', '/staff/setup'].includes(window.location.pathname)) return;
    const fragment = window.location.hash.slice(1);
    if (!fragment) return;
    launchToken = /^[a-f\d]{64}$/i.test(fragment) ? fragment : null;
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
}

export function getSetupToken() {
    return launchToken;
}

export function clearSetupToken() {
    launchToken = null;
}
