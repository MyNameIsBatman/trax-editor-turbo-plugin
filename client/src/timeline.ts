/** Cells an arrow scrolls by: ten seconds, so the times beside the timeline stay in place. */
const STEP = 5;

/** The part of a timeline that takes presses: the cells of the tracks, and the needle's strip under or over them. */
export interface TimelineShape {
    /** Columns in view. */
    cells: number;
    rows: number;
    /** A cell's width and a track's height, in pixels. */
    cell: number;
    row: number;
    /** Where the first cell is in it. */
    x: number;
    y: number;
    needle: 'under' | 'over';
    /** Whether a press on an empty cell, with no sound held, takes the needle there. */
    isSeekable?: boolean;
}

const clamp = (value: number, max: number): number => Math.max(0, Math.min(max, value));

/** The cell of the song at `x` of the timeline, the view starting at cell `first`. */
export const cellUnder = (shape: TimelineShape, x: number, first: number, maxCells: number): number => clamp(first + Math.floor((x - shape.x) / shape.cell), maxCells - 1);

/** What a press on the timeline is on. */
export const pressOn = (shape: TimelineShape, point: { x: number; y: number }, first: number): { track: number; cell: number } | 'needle' | undefined => {
    const column = Math.floor((point.x - shape.x) / shape.cell);
    const track = Math.floor((point.y - shape.y) / shape.row);

    if ((column < 0) || (column >= shape.cells)) return undefined;

    if ((shape.needle === 'under') ? (track >= shape.rows) : (track < 0)) return 'needle';

    return { track: clamp(track, shape.rows - 1), cell: first + column };
};

export const scrolled = (first: number, direction: 1 | -1, cells: number, maxCells: number): number => clamp(first + (direction * STEP), maxCells - cells);

/** The column of the view a cell is in. */
export const columnOf = (cell: number, first: number, cells: number): number | undefined => (((cell >= first) && (cell < first + cells)) ? cell - first : undefined);

/** The view that shows `cell`: the same one while the cell is in it. */
export const viewFor = (cell: number, first: number, cells: number, maxCells: number): number => ((columnOf(cell, first, cells) !== undefined) ? first : clamp(cell, maxCells - cells));
