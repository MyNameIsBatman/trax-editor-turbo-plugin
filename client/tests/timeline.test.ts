import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cellUnder, columnOf, pressOn, scrolled, viewFor } from '../src/timeline.ts';

/** Tracks over the strip of the needle, as the classic window has them. */
const UNDER = { cells: 24, cell: 22, row: 27, rows: 4, x: 6, y: 4, needle: 'under' } as const;
/** The strip over the tracks, as the modern one has it. */
const OVER = { cells: 30, cell: 22, row: 27, rows: 4, x: 0, y: 16, needle: 'over' } as const;

const at = (shape: typeof UNDER | typeof OVER, cell: number, track: number) => ({ x: shape.x + (cell * shape.cell) + 10, y: shape.y + (track * shape.row) + 10 });

test('a press on a cell names its track and its cell of the song', () => {
    for (const shape of [ UNDER, OVER ]) {
        assert.deepEqual(pressOn(shape, at(shape, 0, 0), 0), { track: 0, cell: 0 });
        assert.deepEqual(pressOn(shape, at(shape, 23, 3), 10), { track: 3, cell: 33 });
    }

    assert.deepEqual(pressOn(OVER, at(OVER, 29, 0), 0), { track: 0, cell: 29 });
});

test('a press on the strip beside the tracks is the needle, and one beside the cells is nothing', () => {
    assert.equal(pressOn(UNDER, { x: 50, y: 117 }, 0), 'needle');
    assert.equal(pressOn(OVER, { x: 50, y: 3 }, 0), 'needle');
    assert.deepEqual(pressOn(UNDER, { x: 50, y: 1 }, 0), { track: 0, cell: 2 });
    assert.deepEqual(pressOn(OVER, { x: 50, y: 124 }, 0), { track: 3, cell: 2 });
    assert.equal(pressOn(UNDER, { x: 0, y: 10 }, 0), undefined);
    assert.equal(pressOn(OVER, { x: 660, y: 40 }, 0), undefined);
});

test('the needle dragged past either end stays in the song', () => {
    assert.equal(cellUnder(UNDER, -500, 0, 150), 0);
    assert.equal(cellUnder(UNDER, at(UNDER, 4, 0).x, 5, 150), 9);
    assert.equal(cellUnder(OVER, 5000, 120, 150), 149);
});

test('the view scrolls by ten seconds and stops at both ends', () => {
    assert.equal(scrolled(0, 1, 24, 150), 5);
    assert.equal(scrolled(125, 1, 24, 150), 126);
    assert.equal(scrolled(118, 1, 30, 150), 120);
    assert.equal(scrolled(3, -1, 24, 150), 0);
});

test('the view follows the needle only when it leaves', () => {
    assert.equal(viewFor(10, 0, 24, 150), 0);
    assert.equal(viewFor(24, 0, 24, 150), 24);
    assert.equal(viewFor(24, 0, 30, 150), 0);
    assert.equal(viewFor(140, 100, 24, 150), 126);
    assert.equal(viewFor(2, 50, 24, 150), 2);
});

test('a cell is in its column of the view, and in none out of it', () => {
    assert.equal(columnOf(0, 0, 24), 0);
    assert.equal(columnOf(6, 5, 24), 1);
    assert.equal(columnOf(4, 5, 24), undefined);
    assert.equal(columnOf(29, 5, 24), undefined);
    assert.equal(columnOf(29, 5, 30), 24);
});
