import assert from 'node:assert/strict';
import test from 'node:test';
import { anchors, links, slug } from './check-docs.mjs';

test('slug matches GitHub heading anchors', () => {
    assert.equal(slug('Bundled HTTPS (Windows and Linux)'), 'bundled-https-windows-and-linux');
    assert.equal(slug('ADR 001 — One host'), 'adr-001--one-host');
    assert.equal(slug('The .local address does not open'), 'the-local-address-does-not-open');
    assert.equal(slug('Use `lan:configure`'), 'use-lanconfigure');
});

test('code blocks contribute no headings or links', () => {
    const text = '# Title\n\n```sh\n# not a heading\necho [x](missing.md)\n```\n\nSee `[y](inline.md)` and [z](real.md).\n';
    assert.deepEqual([...anchors(text)], ['title']);
    assert.deepEqual(links(text), ['real.md']);
});
