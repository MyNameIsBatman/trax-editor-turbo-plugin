/**
 * A song as the client's own player reads it: `<channel>:<sample>,<cells>;...:` for each of the four
 * channels, sample 0 being silence.
 */
export const TRACKS = 4;
/** Frames between the starts of two cells, at 44.1 kHz. */
export const CELL_SECONDS = 88000 / 44100;

const SILENCE = 0;

/** A sample placed on the timeline, from cell `start` on. */
export interface Block {
    /** 0 to 3. */
    track: number;
    start: number;
    sample: number;
}

/** Cells each sample lasts. */
export type Bars = Readonly<Record<number, number>>;

export const endOf = (block: Block, bars: Bars): number => block.start + bars[block.sample];

export const lengthInCells = (blocks: readonly Block[], bars: Bars): number => Math.max(0, ...blocks.map(block => endOf(block, bars)));

export const secondsOf = (cells: number): number => Math.ceil(cells * CELL_SECONDS);

/** `blocks` in the order of their channels and starts, as `decodeTrack` gives them. */
export const encodeTrack = (blocks: readonly Block[], bars: Bars): string => {
    const length = lengthInCells(blocks, bars);

    return Array.from({ length: TRACKS }, (_, track) => {
        const items: string[] = [];
        let at = 0;

        for (const block of blocks.filter(x => x.track === track).sort((a, b) => a.start - b.start)) {
            if (block.start > at) items.push(`${SILENCE},${block.start - at}`);

            items.push(`${block.sample},${bars[block.sample]}`);
            at = endOf(block, bars);
        }

        if (at < length) items.push(`${SILENCE},${length - at}`);

        return `${track + 1}:${items.join(';')}:`;
    }).join('');
};

/** The blocks of a song this editor wrote; `undefined` for any other text. */
export const decodeTrack = (track: string, bars: Bars): Block[] | undefined => {
    const parts = track.split(':');

    if ((parts.length < 3) || (parts.pop() !== '') || (parts.length % 2)) return undefined;

    const blocks: Block[] = [];
    const seen = new Set<string>();

    for (let i = 0; i < parts.length; i += 2) {
        const channel = parts[i];

        if (!/^[1-4]$/.test(channel) || seen.has(channel)) return undefined;

        seen.add(channel);

        let at = 0;

        for (const item of parts[i + 1].split(';')) {
            const match = /^(\d{1,9}),([1-9]\d{0,8})$/.exec(item);

            if (!match) return undefined;

            const sample = Number(match[1]);
            const cells = Number(match[2]);

            if (sample !== SILENCE) {
                const each = bars[sample];

                if (!each || (cells % each)) return undefined;

                for (let start = at; start < at + cells; start += each) blocks.push({ track: Number(channel) - 1, start, sample });
            }

            at += cells;
        }
    }

    return blocks.sort((a, b) => (a.track - b.track) || (a.start - b.start));
};
