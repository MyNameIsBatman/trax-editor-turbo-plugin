import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createViewChoice } from '../src/viewChoice.ts';

test('each player keeps the view they chose, and starts with the classic one', () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) };

    createViewChoice(() => storage, 1).keep('modern');

    assert.equal(createViewChoice(() => storage, 1).read(), 'modern');
    assert.equal(createViewChoice(() => storage, 2).read(), 'classic');

    createViewChoice(() => storage, 1).keep('classic');

    assert.equal(createViewChoice(() => storage, 1).read(), 'classic');

    for (const key of values.keys()) values.set(key, 'nonsense');

    assert.equal(createViewChoice(() => storage, 1).read(), 'classic');
});

test('a browser that refuses storage gets the classic view', () => {
    const choice = createViewChoice(() => {
        throw new Error('SecurityError');
    }, 1);

    choice.keep('modern');

    assert.equal(choice.read(), 'classic');
});
