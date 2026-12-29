// Writes how many timeline cells each trax sample lasts, for the client and for the server.
//   node scripts/measure-samples.mjs <folder with sound_machine_sample_<n>.mp3>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const folder = process.argv[2];
const root = path.resolve(import.meta.dirname, '..');

const PACKS = [ ...Array.from({ length: 72 }, (_, i) => [ i + 1, (i * 9) + 1 ]), [ 80, 737 ], [ 81, 746 ] ];
const MPEG1_KBPS = [ 0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320 ];
const MPEG2_KBPS = [ 0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160 ];
const RATES = [ 44100, 48000, 32000 ];
const RATE_DIVISOR = { 3: 1, 2: 2, 0: 4 };

/** Seconds of an MP3, by walking its layer III frames. */
const secondsOf = (bytes) => {
    let at = 0;
    let seconds = 0;

    if (bytes.toString('latin1', 0, 3) === 'ID3') at = 10 + ((bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]);

    while (at + 4 <= bytes.length) {
        const version = (bytes[at + 1] >> 3) & 3;
        const layer = (bytes[at + 1] >> 1) & 3;
        const bitrate = bytes[at + 2] >> 4;
        const rate = (bytes[at + 2] >> 2) & 3;
        const isFrame = (bytes[at] === 0xff) && ((bytes[at + 1] & 0xe0) === 0xe0) && (version !== 1) && (layer === 1) && (bitrate > 0) && (bitrate < 15) && (rate < 3);

        if (!isFrame) {
            at++;
            continue;
        }

        const hertz = RATES[rate] / RATE_DIVISOR[version];
        const samples = (version === 3) ? 1152 : 576;
        const kbps = ((version === 3) ? MPEG1_KBPS : MPEG2_KBPS)[bitrate];

        seconds += samples / hertz;
        at += Math.floor((samples / 8) * kbps * 1000 / hertz) + ((bytes[at + 2] >> 1) & 1);
    }

    return seconds;
};

const bars = {};

for (const [ , first ] of PACKS) {
    for (let sample = first; sample < first + 9; sample++) {
        const seconds = secondsOf(readFileSync(path.join(folder, `sound_machine_sample_${sample}.mp3`)));
        // The client's own rounding (nitro-next TraxSequencer.getSampleBars).
        const count = Math.floor((seconds * 44100 / 88200) + 0.875);

        if (count < 1) throw new Error(`Sample ${sample} lasts ${seconds} s`);

        bars[sample] = count;
    }
}

writeFileSync(path.join(root, 'client/src/samples.json'), `${JSON.stringify(bars)}\n`);
writeFileSync(path.join(root, 'server/SampleBars.cs'), `namespace Trax;

/// <summary>Cells each sample lasts, nine to a cartridge. Written by scripts/measure-samples.mjs.</summary>
internal static class SampleBars
{
    public static readonly (int Pack, int First, int[] Bars)[] Packs =
    [
${PACKS.map(([ pack, first ]) => `        (${pack}, ${first}, [${Array.from({ length: 9 }, (_, i) => bars[first + i]).join(', ')}]),`).join('\n')}
    ];
}
`);
console.log(`${Object.keys(bars).length} samples; longest ${Math.max(...Object.values(bars))} cells`);
