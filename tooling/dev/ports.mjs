export function developmentPorts(env = process.env) {
    const definitions = [
        ['https', 'EASY_HMS_LOCAL_DEV_HTTPS_PORT', 8443],
        ['app', 'EASY_HMS_LOCAL_DEV_APP_PORT', 8000],
        ['vite', 'EASY_HMS_LOCAL_DEV_VITE_PORT', 5173],
    ];
    const ports = Object.fromEntries(definitions.map(([label, name, fallback]) => {
        const value = Number(env[name] ?? fallback);
        if (!Number.isInteger(value) || value < 1024 || value > 65535) {
            throw new Error(`${name} must be a port between 1024 and 65535.`);
        }
        return [label, value];
    }));
    if (new Set(Object.values(ports)).size !== definitions.length) {
        throw new Error('Caddy, Laravel, and Vite need distinct ports.');
    }
    return ports;
}
