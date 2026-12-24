import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { request as upstreamRequest } from 'node:http';
import { createServer, request as tlsRequest } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const workspace = fileURLToPath(new URL('../..', import.meta.url));
const app = join(workspace, 'apps', 'web');
const root = mkdtempSync(join(realpathSync(tmpdir()), 'easy-hms-musha-e2e-'));
const source = join(root, 'case-source');
const restore = join(root, 'case-restore');
const backup = join(root, 'backup.sqlite');
const appBinary = join(root, 'clinic');
const seedBinary = join(root, 'synthetic-seed');
const password = randomBytes(24).toString('hex');
const appKey = `base64:${randomBytes(32).toString('base64')}`;
const startedAt = performance.now();
let proxy, backend, origin, ca, stopApp;

function run(command, args, options = {}) {
    return execFileSync(command, args, { encoding: 'utf8', stdio: 'pipe', timeout: 120_000, ...options }).trim();
}

function environment(directory) {
    return {
        PATH: process.env.PATH,
        TZ: 'UTC',
        APP_ENV: 'production',
        APP_DEBUG: 'false',
        APP_URL: origin,
        APP_KEY: appKey,
        APP_NAME: 'Synthetic LAN Clinic',
        DATABASE_URL: `sqlite:${join(directory, 'clinic.sqlite')}`,
        SESSION_DRIVER: 'database',
        SESSION_SECURE_COOKIE: 'true',
        EASY_HMS_MUSHA_TRUST_LOOPBACK_PROXY: 'true',
        CACHE_STORE: 'memory',
        QUEUE_CONNECTION: 'sync',
        OTEL_SDK_DISABLED: 'true',
    };
}

async function start(directory) {
    const child = spawn(appBinary, ['serve', '--host=127.0.0.1', '--port=0'], {
        cwd: directory,
        env: environment(directory),
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    const closed = new Promise((resolve) => child.once('close', resolve));
    stopApp = async () => {
        child.kill('SIGTERM');
        const force = setTimeout(() => child.kill('SIGKILL'), 5000);
        try {
            await closed;
        } finally {
            clearTimeout(force);
        }
    };
    backend = await new Promise((resolve, reject) => {
        let output = '';
        const timer = setTimeout(() => reject(new Error('Clinic startup timed out')), 10_000);
        closed.then(() => { clearTimeout(timer); reject(new Error(`Clinic exited before startup: ${output}`)); });
        child.once('error', reject);
        const collect = (chunk) => {
            output = (output + chunk).slice(-6000);
            const address = output.match(/127\.0\.0\.1:\d+(?=`)/)?.[0];
            if (address) {
                clearTimeout(timer);
                resolve(new URL(`http://${address}`));
            }
        };
        child.stdout.on('data', collect);
        child.stderr.on('data', collect);
    });
    assert.equal((await transport('/up', { ca })).status, 200);
}

function transport(path, options = {}) {
    return new Promise((resolve, reject) => {
        const outgoing = tlsRequest(`${origin}${path}`, options, (response) => {
            const chunks = [];
            response.on('data', (chunk) => chunks.push(chunk));
            response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) }));
            response.on('error', reject);
        });
        outgoing.on('error', reject);
        outgoing.setTimeout(10_000, () => outgoing.destroy(new Error(`Timed out: ${path}`)));
        outgoing.end(options.body);
    });
}

function session() {
    const cookies = new Map();
    async function send(path, { method = 'GET', headers = {}, body } = {}) {
        const response = await transport(path, {
            ca, method, body,
            headers: {
                Cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join('; '),
                ...(method === 'POST' && {
                    Origin: origin,
                    'X-XSRF-TOKEN': decodeURIComponent(cookies.get('XSRF-TOKEN') ?? ''),
                    'Content-Length': Buffer.byteLength(body ?? ''),
                }),
                ...headers,
            },
        });
        for (const cookie of response.headers['set-cookie'] ?? []) {
            const assignment = cookie.split(';', 1)[0];
            const separator = assignment.indexOf('=');
            cookies.set(assignment.slice(0, separator), assignment.slice(separator + 1));
        }
        return response;
    }
    async function post(path, fields) {
        const response = await send(path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(fields),
        });
        assert.ok([302, 303].includes(response.status), `${path}: ${response.status} ${response.body.toString().slice(0, 400)}`);
        const location = new URL(response.headers.location, origin);
        assert.equal(location.origin, origin, `${path}: redirects must stay on HTTPS`);
        return response;
    }
    async function props(path) {
        const response = await send(path, { headers: { Accept: 'text/html' } });
        assert.equal(response.status, 200, path);
        const payload = response.body.toString().match(/<script data-page="app" type="application\/json">(.*?)<\/script>/s)?.[1];
        assert.ok(payload, `No Inertia payload in ${path}`);
        return JSON.parse(payload).props;
    }
    async function signIn(role) {
        const login = await send('/login');
        assert.equal(login.status, 200);
        const response = await post('/login', { email: `${role}@clinic.example.test`, password });
        const sessionCookie = response.headers['set-cookie']?.find((cookie) => /;\s*HttpOnly\b/i.test(cookie));
        assert.match(sessionCookie ?? '', /;\s*Secure\b/i, 'Login must issue a Secure, HttpOnly session cookie');
        assert.equal((await send('/visits')).status, 200);
    }
    return { send, post, props, signIn };
}

try {
    run('npm', ['run', 'build'], { cwd: workspace });
    run('go', ['build', '-o', appBinary, '.'], { cwd: app });
    run('go', ['build', '-o', seedBinary, './tests/e2e/host'], { cwd: app });
    mkdirSync(source);
    mkdirSync(restore);
    for (const directory of [source, restore]) {
        mkdirSync(join(directory, 'public'));
        for (const asset of ['build', 'clinic-sign-in.svg', 'favicon.ico']) {
            cpSync(join(app, 'public', asset), join(directory, 'public', asset), { recursive: true });
        }
    }

    const caKey = join(root, 'ca.key');
    const caCert = join(root, 'ca.pem');
    const serverKey = join(root, 'server.key');
    const serverCert = join(root, 'server.pem');
    const csr = join(root, 'server.csr');
    const extensions = join(root, 'server.ext');
    writeFileSync(extensions, 'subjectAltName=IP:127.0.0.1\nextendedKeyUsage=serverAuth\n');
    run('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=Synthetic LAN Drill CA', '-keyout', caKey, '-out', caCert]);
    run('openssl', ['req', '-new', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=127.0.0.1', '-keyout', serverKey, '-out', csr]);
    run('openssl', ['x509', '-req', '-in', csr, '-CA', caCert, '-CAkey', caKey, '-CAcreateserial', '-days', '1', '-extfile', extensions, '-out', serverCert]);
    ca = readFileSync(caCert);
    proxy = createServer({ key: readFileSync(serverKey), cert: readFileSync(serverCert) }, (request, response) => {
        const headers = Object.fromEntries(Object.entries(request.headers).filter(([key]) => key !== 'forwarded' && !key.startsWith('x-forwarded-')));
        const upstream = upstreamRequest(backend, {
            path: request.url, method: request.method,
            headers: { ...headers, 'x-forwarded-proto': 'https', 'x-forwarded-for': request.socket.remoteAddress },
        }, (result) => {
            response.writeHead(result.statusCode, result.headers);
            result.pipe(response);
        });
        upstream.on('error', () => { response.writeHead(502); response.end(); });
        request.pipe(upstream);
    });
    await new Promise((resolve, reject) => { proxy.once('error', reject); proxy.listen(0, '127.0.0.1', resolve); });
    origin = `https://127.0.0.1:${proxy.address().port}`;
    const seed = { ...environment(source), APP_ENV: 'testing', BCRYPT_ROUNDS: '4', E2E_PASSWORD: password, E2E_CLINIC_TIME: '2030-04-15T12:00:00Z', E2E_OVERDUE_BOOKING_DAY: '2001-01-08' };
    run(appBinary, ['migrate', '--force'], { cwd: source, env: environment(source) });
    run(seedBinary, ['db:seed', 'playwright'], { cwd: source, env: seed });
    await start(source);
    await assert.rejects(transport('/up'), { code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' });
    assert.equal((await transport('/up', { ca })).status, 200);

    const clinician = session();
    await clinician.signIn('clinician');
    const registration = await clinician.post('/patients', {
        firstName: 'Synthetic', lastName: 'Recovery', birthDate: '1989-03-12', intent: 'check_in',
        referralSource: 'clinician', referralReferrer: 'Synthetic practice', referralReason: 'Synthetic referral',
    });
    const visit = new URL(registration.headers.location, origin).pathname;
    assert.match(visit, /^\/visits\/[0-9a-f-]{36}$/);
    const patientProps = await clinician.props(visit);
    const patient = `/patients/${patientProps.patientId ?? patientProps.visit?.patientId ?? patientProps.patient?.id}`;
    const referral = (await clinician.props(patient)).referrals[0].id;
    const file = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/n0sAAAAASUVORK5CYII=', 'base64');
    const boundary = randomBytes(12).toString('hex');
    const attachmentRoot = `${patient}/referrals/${referral}/documents`;
    const upload = await clinician.send(attachmentRoot, {
        method: 'POST', headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
        body: Buffer.concat([
            Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="document"; filename="synthetic.png"\r\nContent-Type: image/png\r\n\r\n`),
            file, Buffer.from(`\r\n--${boundary}--\r\n`),
        ]),
    });
    assert.ok([302, 303].includes(upload.status), `Attachment upload: ${upload.status}`);
    const attachment = `${attachmentRoot}/${(await clinician.props(patient)).documents[0].id}`;
    await clinician.post(`${visit}/exam`, {
        intent: 'finalize', examVersion: 1, chiefComplaint: 'Synthetic distance blur',
        readings: [{ kind: 'subjective', eye: 'right', sphere: '0' }],
    });
    await clinician.post(`${visit}/complete-consultation`, { version: 1 });
    await clinician.post(`${visit}/prescription`, { version: 0, intent: 'issue', right: { sphere: '0' } });
    await clinician.post(`${visit}/invoice`, { amount: '80', currency: 'EUR' });
    const quote = await clinician.props(`${visit}/dispensing-billing`);
    assert.equal(quote.frames[0].code, 'TEST-FRAME');
    await clinician.post(`${visit}/dispensing`, { version: 0, invoiceId: quote.account.id, frameId: quote.frames[0].id, lensId: quote.lenses[0].id });
    const draft = (await clinician.props(`${visit}/dispensing-billing`)).order;
    await clinician.post(`${visit}/dispensing/confirm`, { orderId: draft.id, version: draft.version });
    await clinician.post(`${visit}/invoice/payments`, { amount: '180', invoiceId: quote.account.id, submissionKey: 'AAAAAAAAAAAAAAAAAAAAAAAAAA' });
    await clinician.post(`${visit}/lab`, { dispensingId: draft.id });
    const lab = (await clinician.props(`${visit}/lab`)).order;
    await clinician.post(`${visit}/lab/fulfillment`, { action: 'send', orderId: lab.id, revision: lab.fulfillmentRevision, note: 'Synthetic latest lab event' });
    await clinician.post('/logout', {});
    assert.equal((await clinician.send('/visits')).status, 302);
    console.log('PASS: TLS trust enforced; production app signs in, writes, and signs out over HTTPS.');

    const backedUpAt = new Date().toISOString();
    run('sqlite3', [join(source, 'clinic.sqlite'), `.timeout 5000`, `.backup '${backup}'`]);
    await stopApp();
    stopApp = undefined;
    cpSync(backup, join(restore, 'clinic.sqlite'));
    assert.equal(run('sqlite3', [join(restore, 'clinic.sqlite'), 'PRAGMA integrity_check; PRAGMA foreign_key_check;']), 'ok');
    await start(restore);
    const recoveredClinician = session();
    await recoveredClinician.signIn('clinician');
    assert.equal((await recoveredClinician.props(patient)).referrals[0].id, referral);
    assert.equal((await recoveredClinician.props(`${visit}/lab`)).fulfillmentEvents[0].note, 'Synthetic latest lab event');
    const recovered = await recoveredClinician.send(attachment);
    assert.equal(recovered.status, 200);
    assert.match(recovered.headers['cache-control'] ?? '', /no-store/);
    const checksum = (value) => createHash('sha256').update(value).digest('hex');
    assert.equal(checksum(recovered.body), checksum(file));
    const staff = session();
    await staff.signIn('staff');
    assert.equal((await staff.send(attachment)).status, 403);
    console.log(`PASS: Restored ${backedUpAt} backup; integrity, latest visit and lab event, attachment SHA-256 ${checksum(file)}, and staff denial verified.`);
    console.log(`Loopback synthetic rehearsal finished in ${Math.round((performance.now() - startedAt) / 1000)}s; no LAN device or host was changed.`);
} finally {
    await stopApp?.();
    proxy?.closeAllConnections();
    if (proxy?.listening) await new Promise((resolve) => proxy.close(resolve));
    rmSync(root, { recursive: true, force: true });
}
