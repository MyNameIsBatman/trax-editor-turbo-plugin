import { packOf } from './packs.ts';
import { type Bars, type Block, endOf } from './track.ts';

/** The slots of the machine: a song has these at least, and one for each cartridge past them. */
export const SLOTS = 4;

export interface Composition {
    slots: readonly (number | null)[];
    blocks: readonly Block[];
}

export const EMPTY: Composition = { slots: Array.from({ length: SLOTS }, () => null), blocks: [] };

const withSlot = (slots: Composition['slots'], slot: number, pack: number | null): Composition['slots'] => slots.map((old, index) => ((index === slot) ? pack : old));

/** Without the empty slots at the end, past the machine's own. */
const trimmed = (slots: Composition['slots']): Composition['slots'] => slots.filter((_, index) => (index < SLOTS) || slots.slice(index).some(pack => pack !== null));

export const blockAt = (composition: Composition, track: number, cell: number, bars: Bars): Block | undefined =>
    composition.blocks.find(block => (block.track === track) && (cell >= block.start) && (cell < endOf(block, bars)));

/** The same composition when the block does not fit: every change below that changes nothing does so. */
export const place = (composition: Composition, block: Block, bars: Bars, maxCells: number): Composition => {
    const end = endOf(block, bars);
    const isTaken = composition.blocks.some(other => (other.track === block.track) && (other.start < end) && (endOf(other, bars) > block.start));

    return ((end > maxCells) || isTaken) ? composition : { ...composition, blocks: [ ...composition.blocks, block ] };
};

export const removeAt = (composition: Composition, track: number, cell: number, bars: Bars): Composition => {
    const block = blockAt(composition, track, cell, bars);

    return block ? { ...composition, blocks: composition.blocks.filter(other => other !== block) } : composition;
};

/** Puts a cartridge in the first free slot, or in a new one. */
export const insertPack = (composition: Composition, pack: number): Composition => {
    const { slots } = composition;

    if (slots.includes(pack)) return composition;

    const free = slots.indexOf(null);

    return { ...composition, slots: (free < 0) ? [ ...slots, pack ] : withSlot(slots, free, pack) };
};

export const usesPack = (composition: Composition, slot: number): boolean => {
    const pack = composition.slots[slot];

    return (pack !== null) && composition.blocks.some(block => packOf(block.sample) === pack);
};

/** Takes a cartridge out, and with it every block of its samples. */
export const removePack = (composition: Composition, slot: number): Composition => {
    const pack = composition.slots[slot];

    return (pack === null) ? composition : {
        slots: trimmed(withSlot(composition.slots, slot, null)),
        blocks: composition.blocks.filter(block => packOf(block.sample) !== pack),
    };
};
