import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { BUTTONS } from '../src/layout.ts';

const root = path.resolve(import.meta.dirname, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

test('every text the editor shows is in the texts file', () => {
    const known = new Set(read('gamedata/external_texts.txt').split(/\r?\n/).filter(line => line && !line.startsWith('#')).map(line => line.slice(0, line.indexOf('='))));
    const sources = readdirSync(path.join(root, 'client/src')).filter(file => /\.tsx?$/.test(file)).map(file => read(`client/src/${file}`));
    const used = sources.flatMap(source => [ ...source.matchAll(/\btext\('([^']+)'/g) ].map(match => match[1]));
    const reasons = [ ...read('server/TraxMessages.cs').matchAll(/public const string \w+ = "(\w+)";/g) ].map(match => `refused.${match[1]}`);

    assert.ok(used.length > 20);
    assert.equal(reasons.length, 10);

    for (const key of [ ...used, ...reasons, ...Object.keys(BUTTONS) ]) assert.ok(known.has(`trax.${key}`), key);
});
