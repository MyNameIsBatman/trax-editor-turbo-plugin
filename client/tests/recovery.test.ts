import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createRecovery } from '../src/recovery.ts';

const COPY = { id: 3, name: 'My song', slots: [ 1, 0, 0, 0 ], track: '1:4,4:' };

const memory = () => {
    const values = new Map<string, string>();

    return {
        values,
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => void values.set(key, value),
        removeItem: (key: string) => void values.delete(key),
    };
};

test('each player has a copy of their own, until it is forgotten', () => {
    const storage = memory();
    const alice = createRecovery(() => storage, 1);
    const bob = createRecovery(() => storage, 2);

    alice.keep(COPY);

    assert.deepEqual(alice.read(), COPY);
    assert.equal(bob.read(), undefined);

    bob.forget();

    assert.deepEqual(alice.read(), COPY);

    alice.forget();

    assert.equal(alice.read(), undefined);
    assert.equal(storage.values.size, 0);
});

test('a copy that is not one is ignored', () => {
    const storage = memory();
    const recovery = createRecovery(() => storage, 1);

    recovery.keep(COPY);

    const [ key ] = storage.values.keys();

    for (const text of [ '{', 'null', '7', '{}', JSON.stringify({ ...COPY, slots: 'x' }), JSON.stringify({ ...COPY, track: 1 }), JSON.stringify({ ...COPY, slots: [ '1' ] }) ]) {
        storage.values.set(key, text);

        assert.equal(recovery.read(), undefined, text);
    }
});

test('a browser that refuses storage loses the copy and nothing else', () => {
    const refuse = () => {
        throw new Error('SecurityError');
    };

    for (const recovery of [ createRecovery(refuse, 1), createRecovery(() => ({ getItem: refuse, setItem: refuse, removeItem: refuse }), 1) ]) {
        recovery.keep(COPY);
        recovery.forget();

        assert.equal(recovery.read(), undefined);
    }
});
