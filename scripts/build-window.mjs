// Writes the classic look's windows into wwwroot/src/windows from client/src/layout.ts: node scripts/build-window.mjs
import { BUTTON, BUTTONS, CELLS, CHOICE, DIALOG, GRID, LIST, MESSAGE, NAME_FIELD, NEEDLE, PAGER, RULER, SLOT, SLOT_PAGER, SLOTS_SHOWN, slotX, SMALL, SONGS, SWITCH, TILE, TIMELINE, WINDOW } from '../client/src/layout.ts';
import { area, element, picture, sign, text, times, write } from './elements.mjs';

const list = times(LIST.rows, (row) => {
    const y = LIST.rowY + (row * LIST.rowHeight);

    return [
        picture(`cartridge_${row}`, 'cartridge', LIST.rowX, y, 29, 31),
        picture(`label_${row}`, 'label', LIST.rowX + 5, y + 3, 19, 17),
        text(`name_${row}`, LIST.rowX + 32, y - 1, 90, 34, 'regular', 0xffffff, { wrap: true }),
        area(`row_${row}`, LIST.x + 4, y - 3, LIST.width - 9, LIST.rowHeight - 1),
    ];
});

const pager = (name, { x: left, y: top, width }) => [
    ...[ 'left', 'right' ].flatMap((side, index) => {
        const x = left + (index ? width - 15 : 9);

        return [ ...[ 'on', 'off' ].map(state => picture(`${name}_${side}_${state}`, `page_${side}_${state}`, x, top + 6, 6, 10)), area(`${name}_${side}`, x - 6, top + 1, 18, 20) ];
    }),
    text(name, left + 16, top + 4, width - 32, 14, 'regular', 0xa1c4ca, { align: 'center' }),
];

const slots = times(SLOTS_SHOWN, (slot) => {
    const left = slotX(slot);

    return [
        text(`title_${slot}`, left + 5, SLOT.y + 4, SLOT.width - 10, 14, 'bold', 0, { align: 'center', etching: 0xff3c3c3c }),
        area(`slot_${slot}`, left, SLOT.y, SLOT.width, SLOT.head),
        ...times(9, (index) => {
            const x = left + SLOT.tileX + ((index % 3) * SLOT.tilePitch);
            const y = SLOT.y + SLOT.tileY + (Math.floor(index / 3) * SLOT.tilePitch);
            const id = `${slot}_${index + 1}`;

            return [ picture(`sound_${id}`, 'tile', x, y, TILE, TILE), sign(`sign_${id}`, x, y), picture(`held_${id}`, 'held', x - 1, y - 1, TILE + 2, TILE + 2), area(`pick_${id}`, x - 1, y - 1, TILE + 2, TILE + 2) ];
        }),
    ];
});

const buttons = Object.entries(BUTTONS).flatMap(([ name, { x, width } ]) => [
    ...[ 'on', 'down', 'off' ].map(state => picture(`${name}_${state}`, `${name}_${state}`, x, BUTTON.y, width, BUTTON.height)),
    area(name, x, BUTTON.y, width, BUTTON.height),
]);

const cells = times(GRID.rows, track => times(CELLS, (cell) => {
    const x = GRID.x + (cell * GRID.cell);
    const y = GRID.y + (track * GRID.row);

    return [ picture(`tile_${track}_${cell}`, 'tile', x, y, TILE, TILE), sign(`mark_${track}_${cell}`, x, y) ];
}));

// After every tile: each lies over the edges of the two it joins.
const joins = times(GRID.rows, track => times(CELLS - 1, cell => picture(`join_${track}_${cell}`, 'join', GRID.x + (cell * GRID.cell) + TILE - 3, GRID.y + (track * GRID.row) + 5, 7, 11)));

const ruler = RULER.cells.map((cell, index) => text(`time_${index}`, GRID.x + (cell * GRID.cell) - (RULER.width / 2), RULER.y, RULER.width, RULER.height, 'regular', 0xa1c4ca, { align: 'center' }));

/** Over the whole window, so nothing under a panel takes a press. */
const panel = (art, { x, y, width, height }) => [ area('cover', 0, 0, WINDOW.width, WINDOW.height), picture('panel', art, x, y, width, height) ];

const choice = (name, x, y) => element('container', name, x, y, CHOICE.width, CHOICE.height, {}, {
    children: [ picture(`${name}_art`, 'choice', 0, 0, CHOICE.width, CHOICE.height), text(`${name}_text`, 2, 3, CHOICE.width - 4, 14, 'bold', 0x16262b, { align: 'center' }), area(`${name}_press`, 0, 0, CHOICE.width, CHOICE.height) ],
});

const middle = DIALOG.x + (DIALOG.width / 2);
const choiceY = DIALOG.y + DIALOG.buttonY;
const choices = [ choice('yes', middle - CHOICE.width - 8, choiceY), choice('no', middle + 8, choiceY) ];

const small = (name, x, y) => [
    ...[ 'on', 'off' ].map(state => picture(`${name}_${state}`, `small_${state}`, x, y, SMALL.width, SMALL.height)),
    text(`${name}_text`, x + 2, y + 2, SMALL.width - 4, 14, 'regular', 0x16262b, { align: 'center' }),
    area(name, x, y, SMALL.width, SMALL.height),
];

const songs = times(SONGS.rows, (row) => {
    const y = SONGS.y + SONGS.rowY + (row * SONGS.rowHeight);
    const right = SONGS.x + SONGS.width - 12;

    return [
        text(`song_${row}`, SONGS.x + 14, y + 5, 164, 14, 'regular', 0xffffff),
        text(`length_${row}`, SONGS.x + 182, y + 5, 36, 14, 'regular', 0xa1c4ca),
        ...[ 'open', 'burn', 'delete' ].flatMap((name, index) => small(`${name}_${row}`, right - ((3 - index) * (SMALL.width + 4)) + 4, y + 2)),
    ];
});
const footerY = SONGS.y + SONGS.footerY;

write('editor', WINDOW.width, WINDOW.height, [
    picture('art', 'window', 0, 0, WINDOW.width, WINDOW.height),
    text('title', 230, 5, 125, 14, 'bold', 0xffffff, { align: 'center' }),
    picture('close_on', 'close', 566, 6, 13, 13),
    picture('close_down', 'close_down', 566, 6, 13, 13),
    area('close', 563, 3, 19, 19),
    picture('switch_art', 'switch', SWITCH.x, SWITCH.y, SWITCH.width, SWITCH.height),
    text('switch_text', SWITCH.x + 2, SWITCH.y + 1, SWITCH.width - 4, 14, 'regular', 0x16262b, { align: 'center' }),
    area('switch', SWITCH.x, SWITCH.y, SWITCH.width, SWITCH.height),
    ...list,
    ...pager('page', PAGER),
    element('container', 'slots_pager', SLOT_PAGER.x, SLOT_PAGER.y, SLOT_PAGER.width, SLOT_PAGER.height, {}, { children: pager('slots', { ...SLOT_PAGER, x: 0, y: -3 }) }),
    text('message', MESSAGE.x, MESSAGE.y, MESSAGE.width, MESSAGE.height, 'regular', 0xffe9a0, { wrap: true }),
    ...slots,
    ...buttons,
    ...cells,
    ...joins,
    ...ruler,
]);
write('needle', NEEDLE.width, NEEDLE.height, [ picture('needle', 'needle', 0, 0, NEEDLE.width, NEEDLE.height) ]);
write('timeline', TIMELINE.width, TIMELINE.height, [ area('timeline', 0, 0, TIMELINE.width, TIMELINE.height) ]);
write('dialog', WINDOW.width, WINDOW.height, [
    ...panel('dialog', DIALOG),
    text('question', DIALOG.x + 12, DIALOG.y + 12, DIALOG.width - 24, 56, 'regular', 0xffffff, { align: 'center', wrap: true }),
    ...choices,
    choice('ok', middle - (CHOICE.width / 2), choiceY),
]);
write('name', WINDOW.width, WINDOW.height, [
    ...panel('name', DIALOG),
    text('question', DIALOG.x + 12, DIALOG.y + 11, DIALOG.width - 24, 14, 'regular', 0xffffff, { align: 'center' }),
    element('input', 'name', DIALOG.x + NAME_FIELD.x + 3, DIALOG.y + NAME_FIELD.y + 3, NAME_FIELD.width - 6, NAME_FIELD.height - 4, { text_style: 'regular', text_color: 0x16262b, max_chars: 100 }),
    ...choices,
]);
write('songs', WINDOW.width, WINDOW.height, [
    ...panel('songs', SONGS),
    text('title', SONGS.x + 12, SONGS.y + 10, SONGS.width - 24, 14, 'bold', 0xffffff, { align: 'center' }),
    text('empty', SONGS.x + 12, SONGS.y + 100, SONGS.width - 24, 14, 'regular', 0xffffff, { align: 'center' }),
    ...songs,
    choice('new', SONGS.x + 12, footerY),
    ...small('previous', SONGS.x + 128, footerY + 1),
    text('page', SONGS.x + 190, footerY + 3, 40, 14, 'regular', 0xa1c4ca, { align: 'center' }),
    ...small('next', SONGS.x + 234, footerY + 1),
    choice('close', SONGS.x + SONGS.width - CHOICE.width - 12, footerY),
]);
