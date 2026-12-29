import assert from 'node:assert/strict';
import { test } from 'node:test';

import { blockAt, type Composition, EMPTY, insertPack, place, removeAt, removePack, usesPack } from '../src/composition.ts';
import { PACKS } from '../src/packs.ts';

// Cartridge 1's samples: 1 lasts one cell, 4 lasts four. Cartridge 2's 10 lasts two.
const BARS = { 1: 1, 4: 4, 10: 2 };
const MAX = 150;
const at = (start: number, sample = 4, track = 0) => ({ track, start, sample });

test('a sample takes as many cells as it lasts and none of another', () => {
    const one = place(EMPTY, at(0), BARS, MAX);

    for (const cell of [ 0, 1, 2, 3 ]) assert.deepEqual(blockAt(one, 0, cell, BARS), at(0));

    assert.equal(blockAt(one, 0, 4, BARS), undefined);
    assert.equal(blockAt(one, 1, 0, BARS), undefined);
    assert.equal(place(one, at(3, 1), BARS, MAX), one);
    assert.equal(place(place(EMPTY, at(2, 1), BARS, MAX), at(0), BARS, MAX).blocks.length, 1);
    assert.equal(place(one, at(4), BARS, MAX).blocks.length, 2);
    assert.equal(place(one, at(0, 4, 1), BARS, MAX).blocks.length, 2);
    assert.deepEqual(EMPTY.blocks, []);
});

test('nothing goes past the end of the longest song', () => {
    assert.equal(place(EMPTY, at(147), BARS, MAX), EMPTY);
    assert.equal(place(EMPTY, at(146), BARS, MAX).blocks.length, 1);
});

test('a click on any cell of a block takes the whole block', () => {
    const two = place(place(EMPTY, at(0), BARS, MAX), at(4, 1), BARS, MAX);

    assert.deepEqual(removeAt(two, 0, 3, BARS).blocks, [ at(4, 1) ]);
    assert.equal(removeAt(two, 0, 9, BARS), two);
});

test('every cartridge fits, each once, the first free slot first', () => {
    let composition: Composition = EMPTY;

    for (const pack of [ 1, 2, 2, 80, 5, 6, 7 ]) composition = insertPack(composition, pack);

    assert.deepEqual(composition.slots, [ 1, 2, 80, 5, 6, 7 ]);
    assert.equal(insertPack(composition, 7), composition);
    assert.deepEqual(insertPack(removePack(composition, 1), 8).slots, [ 1, 8, 80, 5, 6, 7 ]);
    assert.equal(PACKS.reduce(insertPack, EMPTY).slots.length, PACKS.length);
});

test('empty slots at the end go away, down to the four of the machine', () => {
    let composition = [ 1, 2, 3, 4, 5, 6 ].reduce(insertPack, EMPTY);

    composition = removePack(composition, 4);

    assert.deepEqual(composition.slots, [ 1, 2, 3, 4, null, 6 ]);

    composition = removePack(composition, 5);

    assert.deepEqual(composition.slots, [ 1, 2, 3, 4 ]);
    assert.deepEqual(removePack(composition, 3).slots, [ 1, 2, 3, null ]);
});

test('a cartridge leaves with its blocks', () => {
    let composition = insertPack(insertPack(EMPTY, 1), 2);

    composition = place(place(composition, at(0), BARS, MAX), at(4, 10), BARS, MAX);

    assert.equal(usesPack(composition, 0), true);
    assert.equal(usesPack(composition, 2), false);

    const left = removePack(composition, 0);

    assert.deepEqual(left.slots, [ null, 2, null, null ]);
    assert.deepEqual(left.blocks, [ at(4, 10) ]);
    assert.equal(usesPack(left, 0), false);
});
