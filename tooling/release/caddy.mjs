import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { artifacts } from './clinic-payload.mjs';

const pin = JSON.parse(readFileSync(join(import.meta.dirname, 'caddy.json'), 'utf8'));
const cache = join(artifacts, 'caddy-cache');

const sha512 = (path) => createHash('sha512').update(readFileSync(path)).digest('hex');

async function download({ file, sha512: expected }) {
    mkdirSync(cache, { recursive: true });
    const archive = join(cache, file);
    if (existsSync(archive) && sha512(archive) === expected) return archive;
    const url = `https://github.com/caddyserver/caddy/releases/download/v${pin.version}/${file}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Downloading ${url} failed: ${response.status}`);
    const contents = Buffer.from(await response.arrayBuffer());
    const actual = createHash('sha512').update(contents).digest('hex');
    if (actual !== expected) throw new Error(`${file} does not match the SHA-512 pinned in caddy.json`);
    writeFileSync(archive, contents);
    return archive;
}

// Places the pinned Caddy binary and its licence in <bundle>/caddy. Returns false
// for targets that do not bundle Caddy.
export async function bundleCaddy(bundle, { platform, architecture }) {
    const target = pin.targets[`${platform}-${architecture}`];
    if (!target) return false;
    const archive = await download(target);
    const binary = platform === 'windows' ? 'caddy.exe' : 'caddy';
    const extracted = mkdtempSync(join(cache, 'extract-'));
    try {
        if (archive.endsWith('.tar.gz')) {
            execFileSync('tar', ['-xzf', archive, '-C', extracted, binary, 'LICENSE']);
        } else if (process.platform === 'win32') {
            execFileSync(join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', archive, '-C', extracted, binary, 'LICENSE']);
        } else {
            execFileSync('unzip', ['-q', archive, binary, 'LICENSE', '-d', extracted]);
        }
        const destination = join(bundle, 'caddy');
        mkdirSync(destination, { recursive: true });
        copyFileSync(join(extracted, binary), join(destination, binary));
        copyFileSync(join(extracted, 'LICENSE'), join(destination, 'LICENSE'));
        if (platform !== 'windows') chmodSync(join(destination, binary), 0o755);
        writeFileSync(join(destination, 'VERSION'), `${pin.version}\n`);
    } finally {
        rmSync(extracted, { recursive: true, force: true });
    }
    return true;
}
