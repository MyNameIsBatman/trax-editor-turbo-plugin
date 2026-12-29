import assert from 'node:assert/strict';
import { test } from 'node:test';

import { followVolume } from '../src/volume.ts';

const storeOf = (initial: { traxVolume?: number }) => {
    let state = initial;
    const listeners = new Set<(next: { traxVolume?: number }) => void>();

    return {
        getState: () => state,
        subscribe: (listener: (next: { traxVolume?: number }) => void) => {
            listeners.add(listener);

            return () => void listeners.delete(listener);
        },
        change: (next: { traxVolume?: number }) => {
            state = next;
            listeners.forEach(listener => listener(next));
        },
    };
};

test('the volume is the player\'s now, muted or not, and follows its slider until the editor closes', () => {
    const store = storeOf({ traxVolume: 0 });
    const heard: number[] = [];
    const stop = followVolume(store, 1, volume => heard.push(volume));

    store.change({ traxVolume: 0.35 });
    stop?.();
    store.change({ traxVolume: 1 });

    assert.deepEqual(heard, [ 0, 0.35 ]);
});

test('a client that does not tell its volume leaves the one the editor opened with', () => {
    const heard: number[] = [];

    followVolume(undefined, 0.4, volume => heard.push(volume));
    followVolume(storeOf({}), 0.6, volume => heard.push(volume));

    assert.deepEqual(heard, [ 0.4, 0.6 ]);
});
