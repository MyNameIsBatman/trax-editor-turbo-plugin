import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PACKS, packOf, sampleOf } from '../src/packs.ts';
import { decodeTrack, encodeTrack, lengthInCells, secondsOf } from '../src/track.ts';

const BARS = { 1: 1, 2: 2, 3: 4 };

test('a cartridge has nine samples numbered one after another', () => {
    assert.equal(PACKS.length, 74);
    assert.equal(sampleOf(1, 1), 1);
    assert.equal(sampleOf(72, 9), 648);
    assert.equal(sampleOf(80, 1), 737);
    assert.equal(sampleOf(81, 9), 754);
    assert.equal(sampleOf(73, 1), 0);
    assert.equal(sampleOf(1, 10), 0);
    assert.equal(packOf(9), 1);
    assert.equal(packOf(10), 2);
    assert.equal(packOf(745), 80);
    assert.equal(packOf(649), undefined);
    assert.equal(packOf(0), undefined);
});

test('a track is written with every channel filled with silence to the end', () => {
    const track = encodeTrack([ { track: 0, start: 3, sample: 1 } ], BARS);

    assert.equal(track, '1:0,3;1,1:2:0,4:3:0,4:4:0,4:');
    assert.deepEqual(decodeTrack(track, BARS), [ { track: 0, start: 3, sample: 1 } ]);
});

test('blocks come back as they were placed, silence between them kept', () => {
    const blocks = [ { track: 0, start: 0, sample: 3 }, { track: 0, start: 4, sample: 3 }, { track: 1, start: 1, sample: 2 }, { track: 3, start: 6, sample: 1 } ];
    const track = encodeTrack(blocks, BARS);

    assert.equal(track, '1:3,4;3,4:2:0,1;2,2;0,5:3:0,8:4:0,6;1,1;0,1:');
    assert.deepEqual(decodeTrack(track, BARS), blocks);
    assert.equal(lengthInCells(blocks, BARS), 8);
});

test('a repeated sample may be written as one longer item', () => {
    assert.deepEqual(decodeTrack('1:1,2:2:0,2:3:0,2:4:0,2:', BARS), [ { track: 0, start: 0, sample: 1 }, { track: 0, start: 1, sample: 1 } ]);
});

test('what no editor writes is refused', () => {
    for (const track of [ '', '1:', '1:0,3;5,1:', '1:3,3:', '1:1,x:', '1:1:', '5:1,1:', '1:1,1:1:1,1:', '1:1,-1:', '1:1,0:' ]) assert.equal(decodeTrack(track, BARS), undefined, track);
});

test('a song lasts its cells, rounded up to a second', () => {
    assert.equal(secondsOf(1), 2);
    assert.equal(secondsOf(150), 300);
    assert.equal(lengthInCells([], BARS), 0);
});
