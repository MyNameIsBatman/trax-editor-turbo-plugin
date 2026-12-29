import type { TimelineShape } from './timeline.ts';

/** Where the classic window's parts are, in pixels: read by the client, the art (scripts/draw-art.mjs) and the template (scripts/build-window.mjs). */
export const WINDOW = { width: 585, height: 329 };

/** Goes to the modern window. */
export const SWITCH = { x: 8, y: 5, width: 92, height: 16 };

export const LIST = { x: 15, y: 29, width: 137, height: 125, rows: 3, rowHeight: 37, rowX: 25, rowY: 38 };
export const PAGER = { x: 48, y: 153, width: 73, height: 23 };

export const SLOT = { x: 167, y: 29, width: 96, height: 113, pitch: 102.5, head: 22, tileX: 14, tileY: 32, tilePitch: 24 };
export const slotX = (slot: number): number => SLOT.x + Math.floor(slot * SLOT.pitch);

/** The slots in view; the pager under them is for a song with more. */
export const SLOTS_SHOWN = 4;
export const SLOT_PAGER = { x: 506, y: 143, width: 64, height: 17 };

export const TILE = 21;

export const CELLS = 24;
export const GRID = { x: 37, y: 193, cell: 22, row: 27, rows: 4 };
export const NEEDLE = { x: GRID.x - 3, y: 189, width: 27, height: 119, handle: 9 };

/** Cells with a time written under them. */
export const RULER = { cells: [ 5, 10, 15, 20 ], y: 299, width: 60, height: 14 };

export const BUTTONS = {
    play: { x: 228, width: 55 },
    stop: { x: 288, width: 55 },
    save: { x: 349, width: 55 },
    open: { x: 409, width: 55 },
    trash: { x: 470, width: 35 },
    left: { x: 511, width: 18 },
    right: { x: 531, width: 18 },
} as const;
export const BUTTON = { y: 162, height: 22 };
export type ButtonName = keyof typeof BUTTONS;

/** The part of the timeline that takes presses: the cells, and the strip under them with the needle's handle. */
export const TIMELINE = { x: 31, y: NEEDLE.y, width: 537, height: NEEDLE.height };

/** The same, for finding what a press is on. */
export const CLASSIC_TIMELINE: TimelineShape = { cells: CELLS, rows: GRID.rows, cell: GRID.cell, row: GRID.row, x: GRID.x - TIMELINE.x, y: GRID.y - TIMELINE.y, needle: 'under' };

export const MESSAGE = { x: 126, y: 160, width: 98, height: 24 };

/** The panels over the window; the buttons on them are art of their own. */
export const DIALOG = { x: 162, y: 108, width: 260, height: 100, buttonY: 70 };
export const CHOICE = { width: 96, height: 20 };
export const NAME_FIELD = { x: 16, y: 32, width: 228, height: 20 };
export const SONGS = { x: 82, y: 40, width: 420, height: 224, rows: 6, rowY: 32, rowHeight: 25, footerY: 194 };
export const SMALL = { width: 58, height: 18 };
