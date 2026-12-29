import { type Bars, type Block, CELL_SECONDS, endOf, lengthInCells } from './track.ts';

/** A sample's times in seconds from the start of the preview; one sounding already started before 0. */
export interface Note {
    sample: number;
    at: number;
    until: number;
}

/** What a song plays from `fromCell` on: each sample is cut where the next of its channel starts. */
export const scheduleOf = (blocks: readonly Block[], bars: Bars, fromCell: number): Note[] => {
    const end = lengthInCells(blocks, bars);
    const secondsAt = (cell: number) => (cell - fromCell) * CELL_SECONDS;

    return blocks.filter(block => endOf(block, bars) > fromCell).map((block) => {
        const following = blocks.filter(other => (other.track === block.track) && (other.start > block.start)).map(other => other.start);

        return { sample: block.sample, at: secondsAt(block.start), until: secondsAt(Math.min(end, ...following)) };
    });
};
