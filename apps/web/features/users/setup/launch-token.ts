let launchToken: string | null = null;
let launchPath: string | null = null;

export function captureSetupToken() {
    if (
        typeof window === 'undefined' ||
        !['/setup', '/staff/setup', '/staff/recover'].includes(window.location.pathname)
    )
        return;
    const fragment = window.location.hash.slice(1);
    if (!fragment) return;
    launchToken = /^[a-f\d]{64}$/i.test(fragment) ? fragment : null;
    launchPath = window.location.pathname;
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
}

export function getSetupToken() {
    return typeof window !== 'undefined' && launchPath === window.location.pathname ? launchToken : null;
}

export function clearSetupToken() {
    launchToken = null;
    launchPath = null;
}
