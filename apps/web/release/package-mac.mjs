import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('..', import.meta.url));
const workspace = fileURLToPath(new URL('../../..', import.meta.url));
const architecture = process.argv[2] ?? (process.arch === 'arm64' ? 'arm64' : 'amd64');
if (process.platform !== 'darwin' || !['arm64', 'amd64'].includes(architecture) || process.argv.length > 3) {
    throw new Error('Run on macOS with the Command Line Tools: npm run package:mac -- [arm64|amd64]');
}

const run = (command, args, options = {}) => execFileSync(command, args, { stdio: 'inherit', ...options });
const release = join(app, 'release', 'mac');
const output = join(workspace, '.agents', 'artifacts');
const appIdentity = process.env.LARA_MAC_APP_SIGN_IDENTITY;
const installerIdentity = process.env.LARA_MAC_INSTALLER_SIGN_IDENTITY;
const sparkleSource = process.env.LARA_MAC_SPARKLE_FRAMEWORK;
const feed = process.env.LARA_MAC_UPDATE_FEED_URL;
const publicKey = process.env.LARA_MAC_UPDATE_PUBLIC_KEY;
if (feed || publicKey) {
    const feedURL = URL.parse(feed ?? '');
    if (feedURL?.protocol !== 'https:' || feedURL.username || feedURL.password || /[?#]/.test(feed)) {
        throw new Error('LARA_MAC_UPDATE_FEED_URL must be an HTTPS URL without credentials, query, or fragment.');
    }
    const keyBytes = Buffer.from(publicKey ?? '', 'base64');
    if (keyBytes.length !== 32 || keyBytes.toString('base64') !== publicKey) {
        throw new Error('LARA_MAC_UPDATE_PUBLIC_KEY must be the base64 Sparkle public key.');
    }
    if (
        !sparkleSource ||
        !appIdentity?.startsWith('Developer ID Application:') ||
        !installerIdentity?.startsWith('Developer ID Installer:')
    ) {
        throw new Error('A live update channel requires Sparkle and both Developer ID signing identities.');
    }
}
const staging = mkdtempSync(join(tmpdir(), 'lara-lan-mac-'));
const bundle = join(staging, 'Lara LAN.app');
const contents = join(bundle, 'Contents');
const resources = join(contents, 'Resources');
const version = execFileSync('plutil', ['-extract', 'CFBundleShortVersionString', 'raw', join(release, 'Info.plist')], {
    encoding: 'utf8',
}).trim();
try {
    run('npm', ['run', 'build'], { cwd: workspace });
    mkdirSync(join(resources, 'public'), { recursive: true });
    mkdirSync(join(contents, 'MacOS'), { recursive: true });
    mkdirSync(output, { recursive: true });
    const executable = join(resources, 'clinic');
    run('go', ['build', '-trimpath', '-o', executable, '.'], {
        cwd: app,
        env: { ...process.env, GOOS: 'darwin', GOARCH: architecture, CGO_ENABLED: '0' },
    });
    const swiftArchitecture = architecture === 'amd64' ? 'x86_64' : 'arm64';
    const frameworks = join(contents, 'Frameworks');
    const sparkle = join(frameworks, 'Sparkle.framework');
    if (sparkleSource) run('ditto', [sparkleSource, sparkle]);
    run('swiftc', [
        '-swift-version',
        '5',
        '-O',
        '-target',
        `${swiftArchitecture}-apple-macos13.0`,
        ...(sparkleSource
            ? [
                  '-F',
                  frameworks,
                  '-framework',
                  'Sparkle',
                  '-Xlinker',
                  '-rpath',
                  '-Xlinker',
                  '@executable_path/../Frameworks',
              ]
            : []),
        join(release, 'Launcher.swift'),
        '-o',
        join(contents, 'MacOS', 'LaraLAN'),
    ]);
    const plist = join(contents, 'Info.plist');
    cpSync(join(release, 'Info.plist'), plist);
    if (feed) {
        run('plutil', ['-insert', 'SUFeedURL', '-string', feed, plist]);
        run('plutil', ['-insert', 'SUPublicEDKey', '-string', publicKey, plist]);
        run('plutil', ['-insert', 'SUEnableAutomaticChecks', '-bool', 'NO', plist]);
        run('plutil', ['-insert', 'SUAllowsAutomaticUpdates', '-bool', 'NO', plist]);
    }
    cpSync(join(app, 'release', 'install.env'), join(resources, 'install.env'));
    for (const asset of ['build', 'clinic-sign-in.svg', 'favicon.ico']) {
        cpSync(join(app, 'public', asset), join(resources, 'public', asset), { recursive: true });
    }
    const signing = appIdentity ? ['--sign', appIdentity, '--options', 'runtime', '--timestamp'] : ['--sign', '-'];
    run('codesign', ['--force', ...signing, executable]);
    if (sparkleSource) {
        const frameworkVersion = join(sparkle, 'Versions', 'Current');
        for (const helper of ['Autoupdate', 'Updater.app', 'XPCServices/Downloader.xpc', 'XPCServices/Installer.xpc']) {
            run('codesign', [
                '--force',
                '--preserve-metadata=entitlements',
                ...signing,
                join(frameworkVersion, helper),
            ]);
        }
        run('codesign', ['--force', ...signing, sparkle]);
    }
    run('codesign', ['--force', ...signing, bundle]);
    run('codesign', ['--verify', '--deep', '--strict', bundle]);
    const installer = join(output, `lara-lan-macos-${architecture}.pkg`);
    run('pkgbuild', [
        '--component',
        bundle,
        '--identifier',
        'com.laralan.desktop',
        '--version',
        version,
        '--install-location',
        '/Applications',
        ...(installerIdentity ? ['--sign', installerIdentity] : []),
        installer,
    ]);
    console.log(`Mac installer: ${installer}`);
    if (feed) {
        const update = join(output, `lara-lan-macos-${architecture}-${version}.zip`);
        run('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', bundle, update]);
        console.log(`Signed app archive (notarize and staple before publishing): ${update}`);
    }
    if (!installerIdentity || !appIdentity) console.log('Local test build. Sign and notarize before distributing.');
} finally {
    rmSync(staging, { recursive: true, force: true });
}
