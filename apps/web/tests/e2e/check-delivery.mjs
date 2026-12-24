import { readdirSync, readFileSync } from 'node:fs';

const root = new URL('./', import.meta.url);
const delivery = readFileSync(new URL('../../../../docs/project/product-delivery.md', root), 'utf8');
const declared = new Set();
const browser = new Set();
for (const [, id, layer] of delivery.matchAll(/^\| ([A-Z]+-\d{2}) \| (Browser|HTTP|Planned) \|/gm)) {
    if (declared.has(id)) throw new Error(`Duplicate delivery ID: ${id}`);
    declared.add(id);
    if (layer === 'Browser') browser.add(id);
}

const exercised = new Set();
for (const file of readdirSync(root).filter((name) => name.endsWith('.spec.ts'))) {
    const source = readFileSync(new URL(file, root), 'utf8');
    for (const [, name] of source.matchAll(/\btest\(\s*['"]([^'"\n]+)/g)) {
        const ids = name.match(/^\[([A-Z\d, -]+)\]/)?.[1].split(', ');
        if (!ids?.length || ids.some((id) => !browser.has(id))) {
            throw new Error(`${file}: "${name}" must start with documented Browser delivery IDs`);
        }
        for (const id of ids) exercised.add(id);
    }
}

const missing = [...browser].filter((id) => !exercised.has(id));
if (!exercised.size || missing.length) throw new Error(`Browser delivery rules missing tests: ${missing.join(', ')}`);
console.log(`Delivery matrix: ${exercised.size} browser rules linked to Playwright specs.`);
