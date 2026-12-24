#!/usr/bin/env node
// Checks that every relative Markdown link and anchor resolves, and that each guide follows the docs house style.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const repository = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const blob = 'https://github.com/2wce/easy-hms-local/blob/main/';

// Files that are linked before they exist. Each one is created by a documented step.
const pending = new Set(['tooling/release/minisign.pub']);

export function slug(heading) {
    return heading
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}_\- ]/gu, '')
        .replaceAll(' ', '-');
}

function withoutCode(text) {
    return text.replace(/^```[\s\S]*?^```/gm, '').replace(/`[^`\n]*`/g, (code) => code.replace(/[[\]()]/g, ' '));
}

export function anchors(text) {
    const found = new Set();
    for (const [, heading] of withoutCode(text).matchAll(/^#{1,6} (.+)$/gm)) {
        found.add(slug(heading));
    }
    return found;
}

export function links(text) {
    return [...withoutCode(text).matchAll(/\]\(([^)\s]+)\)/g)].map(([, url]) => url);
}

function markdownFiles() {
    return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '*.md'], {
        cwd: repository,
        encoding: 'utf8',
    })
        .split('\n')
        .filter((file) => file && !file.startsWith('.changeset/') && !file.startsWith('apps/web/.agents/'))
        .filter((file) => existsSync(join(repository, file)));
}

function check() {
    const problems = [];
    const cache = new Map();
    const anchorsOf = (file) => {
        if (!cache.has(file)) cache.set(file, anchors(readFileSync(join(repository, file), 'utf8')));
        return cache.get(file);
    };

    for (const file of markdownFiles()) {
        const text = readFileSync(join(repository, file), 'utf8');

        if (file.startsWith('docs/') && file !== 'docs/README.md') {
            if (!/^## Introduction$/m.test(text)) problems.push(`${file}: add an "## Introduction" section`);
            if (!/^- \[Introduction\]\(#introduction\)$/m.test(text)) {
                problems.push(`${file}: start with a table of contents that links to #introduction`);
            }
        }

        for (const url of links(text)) {
            let target;
            let anchor;
            if (url.startsWith(blob)) {
                [target, anchor] = url.slice(blob.length).split('#');
            } else if (/^[a-z]+:/i.test(url)) {
                continue;
            } else {
                const [path, hash] = url.split('#');
                target = path ? normalize(join(dirname(file), decodeURI(path))) : file;
                anchor = hash;
            }

            if (pending.has(target)) continue;
            if (!existsSync(join(repository, target))) {
                problems.push(`${file}: ${url} points to a missing file`);
            } else if (anchor && target.endsWith('.md') && !anchorsOf(target).has(anchor)) {
                problems.push(`${file}: ${url} points to a missing heading`);
            }
        }
    }
    return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const problems = check();
    for (const problem of problems) console.error(problem);
    if (problems.length > 0) {
        console.error(`\nFound ${problems.length} documentation problem(s).`);
        process.exit(1);
    }
    console.log('Documentation links and structure are valid.');
}
