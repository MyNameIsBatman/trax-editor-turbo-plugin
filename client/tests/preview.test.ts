import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createPreview, type PreviewAudio } from '../src/preview.ts';
import { scheduleOf } from '../src/schedule.ts';
import { type Block, CELL_SECONDS, encodeTrack } from '../src/track.ts';

const BARS = { 1: 1, 2: 2, 4: 4 };
const at = (track: number, start: number, sample: number): Block => ({ track, start, sample });

/** The jukebox's rule (nitro-next TraxSequencer.prepareSequence): items one after another, 88000 frames a bar. */
const jukeboxStarts = (song: string) => {
    const parts = song.split(':');
    const starts: string[] = [];

    for (let i = 0; i + 1 < parts.length; i += 2) {
        let bars = 0;

        for (const item of parts[i + 1].split(';')) {
            const [ sample, length ] = item.split(',').map(Number);

            if (sample) starts.push(`${sample}@${(bars * 88000 / 44100).toFixed(6)}`);

            bars += length;
        }
    }

    return starts;
};

test('a preview starts every sample when the jukebox does', () => {
    const blocks = [ at(0, 3, 1), at(0, 4, 4), at(1, 0, 2), at(1, 9, 2), at(3, 140, 4) ];

    assert.deepEqual(scheduleOf(blocks, BARS, 0).map(x => `${x.sample}@${x.at.toFixed(6)}`), jukeboxStarts(encodeTrack(blocks, BARS)));
});

test('a sample is cut where the next of its channel starts, and at the end of the song', () => {
    const [ first, second ] = scheduleOf([ at(0, 0, 1), at(0, 3, 2) ], BARS, 0);

    assert.equal(first.until, 3 * CELL_SECONDS);
    assert.equal(second.until, 5 * CELL_SECONDS);
});

test('from the middle, what is over is left out and what is sounding has begun', () => {
    assert.deepEqual(scheduleOf([ at(0, 0, 1), at(0, 1, 4) ], BARS, 3), [ { sample: 4, at: -2 * CELL_SECONDS, until: 2 * CELL_SECONDS } ]);
});

const fakes = (missing: number[] = []) => {
    const started: { sample: number; when: number; offset: number; stop?: number }[] = [];
    const fetched: number[] = [];
    const waiting: (() => void)[] = [];
    let held = false;
    const audio = {
        currentTime: 10,
        destination: {},
        resume: async () => undefined,
        createGain: () => ({ gain: { value: 1 }, connect: () => undefined }),
        createBufferSource: () => {
            const entry = { sample: 0, when: 0, offset: 0 } as typeof started[number];

            return {
                set buffer(value: { sample: number }) {
                    entry.sample = value.sample;
                },
                connect: () => undefined,
                start: (when = 0, offset = 0) => started.push(Object.assign(entry, { when, offset })),
                stop: (when = 0) => {
                    entry.stop = when;
                },
            };
        },
        decodeAudioData: async (bytes: { sample: number }) => ({ sample: bytes.sample }),
    };
    const preview = createPreview({
        bars: BARS,
        audio: () => audio as unknown as PreviewAudio,
        urlOf: sample => `https://sounds/${sample}`,
        fetch: (async (url: string) => {
            const sample = Number(url.split('/').pop());

            fetched.push(sample);
            if (held) await new Promise<void>(resolve => waiting.push(resolve));

            return { ok: !missing.includes(sample), arrayBuffer: async () => ({ sample }) };
        }) as unknown as typeof fetch,
    });

    return { preview, audio, started, fetched, hold: () => { held = true; }, release: () => waiting.forEach(x => x()) };
};

test('a sound that does not load is named and the others play', async () => {
    const { preview, started } = fakes([ 1 ]);

    assert.deepEqual(await preview.play([ at(0, 0, 1), at(1, 2, 2) ], 0), { missing: [ 1 ] });
    assert.deepEqual(started.map(x => x.sample), [ 2 ]);
});

test('a sound is downloaded once, and again only after it failed', async () => {
    const { preview, fetched } = fakes([ 1 ]);

    await preview.play([ at(0, 0, 2), at(0, 2, 2), at(1, 0, 1) ], 0);
    await preview.play([ at(0, 0, 2), at(1, 0, 1) ], 0);

    assert.deepEqual(fetched, [ 2, 1, 1 ]);
});

test('stopped while it loads, nothing is heard', async () => {
    const { preview, started, hold, release } = fakes();

    hold();

    const playing = preview.play([ at(0, 0, 1) ], 0);

    preview.stop();
    release();
    await playing;

    assert.equal(started.length, 0);
    assert.equal(preview.cell(), undefined);
});

test('the needle steps from cell to cell and rests at the end of the song', async () => {
    const { preview, audio } = fakes();

    assert.equal(preview.cell(), undefined);
    await preview.play([ at(0, 0, 4) ], 1);
    assert.equal(preview.cell(), 1);
    audio.currentTime += 0.9 * CELL_SECONDS;
    assert.equal(preview.cell(), 1);
    audio.currentTime += 0.2 * CELL_SECONDS;
    assert.equal(preview.cell(), 2);
    audio.currentTime += 3 * CELL_SECONDS;
    assert.equal(preview.cell(), undefined);
});

test('only the last sample asked for is heard', async () => {
    const { preview, started, hold, release } = fakes();

    hold();

    const both = [ preview.playSample(1), preview.playSample(2) ];

    release();
    await Promise.all(both);

    assert.deepEqual(started.map(x => x.sample), [ 2 ]);
});

test('a sample asked for while a song loads does not take its place', async () => {
    const { preview, started, hold, release } = fakes();

    hold();

    const playing = preview.play([ at(0, 0, 1) ], 0);
    const sample = preview.playSample(2);

    release();
    await Promise.all([ playing, sample ]);

    assert.deepEqual(started.map(x => x.sample), [ 1 ]);
    assert.equal(preview.cell(), 0);

    preview.stop();
    await preview.playSample(1);
    assert.deepEqual(started.map(x => x.sample), [ 1, 1 ]);
});

test('a song silences the sample, and none is heard over it until it ends', async () => {
    const { preview, audio, started } = fakes();

    await preview.playSample(1);
    await preview.play([ at(0, 0, 4) ], 0);
    assert.equal(started[0].stop, 0);

    await preview.playSample(1);
    assert.deepEqual(started.map(x => x.sample), [ 1, 4 ]);
    assert.equal(preview.cell(), 0);

    audio.currentTime += 4 * CELL_SECONDS;
    await preview.playSample(1);
    assert.deepEqual(started.map(x => x.sample), [ 1, 4, 1 ]);
});

test('stopping the sample leaves a song alone, playing or loading', async () => {
    const { preview, started, hold, release } = fakes();

    await preview.playSample(1);
    preview.stopSample();
    assert.equal(started[0].stop, 0);

    await preview.play([ at(0, 0, 4) ], 0);
    preview.stopSample();
    assert.equal(preview.cell(), 0);

    hold();

    const playing = preview.play([ at(0, 0, 2) ], 0);

    preview.stopSample();
    release();
    await playing;
    assert.equal(preview.cell(), 0);

    preview.stop();

    const loading = preview.playSample(1);

    preview.stopSample();
    await loading;
    assert.deepEqual(started.map(x => x.sample), [ 1, 4, 2 ]);
});
