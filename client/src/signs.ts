export type Binding = Record<string, unknown>;

export const HIDDEN: Binding = { visible: false };

/** How strongly the held sample is drawn where a press would put it. */
export const GHOST_ALPHA = 0.5;

const SIGN = 19;

/**
 * A sample's sign, cut from the client's sheet. The client redraws an element when a value it compares
 * changes, and the cut is not one: `maxChars`, which a bitmap does not use, is.
 */
export const signOf = (position: number): Binding => ({ visible: true, frame: { x: (position - 1) * SIGN, y: 0, width: SIGN, height: SIGN }, maxChars: position });
