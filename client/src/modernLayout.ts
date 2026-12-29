import type { TimelineShape } from './timeline.ts';

/** Where the modern window's parts are, in pixels of its content: read by the client, the art and the template (scripts/build-modern.mjs). */
export const FRAME = { width: 706, height: 528, top: 33, bottom: 3 };

export const HEADER = { x: 1, y: 0, width: 704, height: 62 };
export const PACKS_PANEL = { x: 13, y: 73, width: 186, height: 216 };
export const MACHINE_PANEL = { x: 208, y: 73, width: 485, height: 216 };
export const TIMELINE_PANEL = { x: 13, y: 298, width: 680, height: 185 };
export const SONGS_PANEL = { x: 13, y: 73, width: 680, height: 409 };

/** A panel's list: its rows are as wide as it is when they need no scrollbar. */
export const LISTS = {
    packs: { x: 7, y: 29, width: 170, height: 177, rowHeight: 33, spacing: 3 },
    machine: { x: 7, y: 29, width: 469, height: 177, rowHeight: 33, spacing: 3 },
    songs: { x: 7, y: 7, width: 664, height: 395, rowHeight: 60, spacing: 7 },
} as const;
export const SCROLLBAR = 12;

/** The nine sounds of a cartridge in the machine. */
export const SOUNDS = { x: 142, y: 6, pitch: 31 };

export const GRID = { x: 9, y: 57, cells: 30, cell: 22, rows: 4, row: 27 };
/** The strip with the times, over the grid: the needle is dragged in it. */
export const RULER = { y: 41, height: 16 };
/** Its cells look alike every so many. */
export const BAND = 5;
export const NEEDLE = { y: 51, width: 23, height: 114, handle: 6 };
export const SCROLL = { x: 9, y: 171, width: 660, height: 9, minLift: 30 };

export const MODERN_TIMELINE: TimelineShape = { cells: GRID.cells, rows: GRID.rows, cell: GRID.cell, row: GRID.row, x: 0, y: GRID.y - RULER.y, needle: 'over', isSeekable: true };

export const DIALOG = { x: 195, y: 120, width: 316, height: 154 };
