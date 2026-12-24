import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { artifacts, clinicVersion, repository } from './clinic-payload.mjs';

const nativeArchitecture = { arm64: 'arm64', x64: 'amd64' }[process.arch];
const architecture = process.argv[2] ?? nativeArchitecture;
if (process.platform !== 'darwin' || !nativeArchitecture || architecture !== nativeArchitecture || process.argv.length > 3) {
    throw new Error('Run npm run package:mac -- [arm64|amd64] on a matching macOS host.');
}

const appIdentity = process.env.EASY_HMS_MUSHA_MAC_APP_SIGN_IDENTITY;
const installerIdentity = process.env.EASY_HMS_MUSHA_MAC_INSTALLER_SIGN_IDENTITY;
if (
    (appIdentity || installerIdentity) &&
    !(appIdentity?.startsWith('Developer ID Application: ') && installerIdentity?.startsWith('Developer ID Installer: '))
) {
    throw new Error('A signed installer requires both Developer ID signing identities.');
}

const desktop = join(repository, 'apps', 'desktop');
const generated = join(desktop, 'src-tauri', 'generated');
const target = `${architecture === 'amd64' ? 'x86_64' : 'aarch64'}-apple-darwin`;
const targetDirectory = join(artifacts, `tauri-mac-${architecture}`);
const bundle = join(targetDirectory, target, 'release', 'bundle', 'macos', 'Easy HMS Musha Console.app');
const run = (command, args, options = {}) => execFileSync(command, args, { stdio: 'inherit', ...options });
const tauri = (args, env = process.env) =>
    run('npx', ['--yes', '@tauri-apps/cli@2.10.1', ...args], { cwd: desktop, env });

run('npm', ['run', 'desktop:prepare'], { cwd: repository });
tauri(['icon', 'icon.svg', '--output', join(generated, 'icons')]);
for (const executable of [join(generated, 'payload', 'clinic'), join(generated, 'payload', 'caddy', 'caddy')]) {
    run('codesign', [
        '--force',
        '--sign', appIdentity || '-',
        ...(appIdentity ? ['--options', 'runtime', '--timestamp'] : []),
        executable,
    ]);
}
tauri(['build', '--ci', '--target', target, '--bundles', 'app', '--', '--locked'], {
    ...process.env,
    CARGO_TARGET_DIR: targetDirectory,
    APPLE_SIGNING_IDENTITY: appIdentity || '-',
});
run('codesign', ['--verify', '--deep', '--strict', bundle]);
run('pkgbuild', [
    '--component', bundle,
    '--install-location', '/Applications',
    '--identifier', 'com.easyhms.musha.console.pkg',
    '--version', clinicVersion,
    ...(installerIdentity ? ['--sign', installerIdentity] : []),
    join(artifacts, `easy-hms-musha-macos-${architecture}.pkg`),
]);
