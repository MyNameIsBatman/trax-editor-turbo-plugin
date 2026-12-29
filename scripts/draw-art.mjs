// Draws the window's pictures into wwwroot/src/art: node scripts/draw-art.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { BUTTON, BUTTONS, CELLS, CHOICE, DIALOG, GRID, LIST, NAME_FIELD, NEEDLE, PAGER, SLOT, SMALL, SONGS, TILE, WINDOW, slotX } from '../client/src/layout.ts';
import { Picture } from './png.mjs';

const folder = path.resolve(import.meta.dirname, '../wwwroot/src/art');
const save = (name, picture) => writeFileSync(path.join(folder, `${name}.png`), picture.png());

const BLACK = '#05141a';
const BODY = '#597480';
const PANEL = '#5f7c88';
const LIGHT = '#86a5ae';
const DARK = '#435c66';

/** A panel drawn as a light line with a dark one inside it. */
const panel = (p, x, y, width, height, radius, fill = PANEL) => {
    p.round(x, y, width, height, radius, LIGHT);
    p.round(x + 1, y + 1, width - 2, height - 2, [ radius ].flat().map(r => Math.max(0, r - 1)), DARK);
    p.round(x + 2, y + 2, width - 3, height - 3, [ radius ].flat().map(r => Math.max(0, r - 1)), fill);
};

const DIGITS = [
    [ '.##.', '###.', '.##.', '.##.', '.##.', '.##.', '.##.' ],
    [ '####.', '...##', '...##', '.###.', '##...', '##...', '#####' ],
    [ '####.', '...##', '...##', '.###.', '...##', '...##', '####.' ],
    [ '...##.', '..###.', '.#.##.', '#..##.', '######', '...##.', '...##.' ],
];

const window = () => {
    const p = new Picture(WINDOW.width, WINDOW.height);
    const { width, height } = WINDOW;

    p.round(0, 0, width, height, [ 7, 2 ], '#2b3f47');
    p.round(0, 0, width - 1, height - 1, [ 7, 2 ], '#8fadb5');
    p.round(1, 1, width - 2, height - 2, [ 6, 1 ], BODY);

    for (let y = 4; y < 22; y++) {
        for (let x = 4; x < width - 4; x++) {
            const isTitle = (x > 248) && (x < 337);
            const isClose = x > width - 21;

            if (!isTitle && !isClose && ((x % 2 === 0) || (y % 2 === 0))) p.set(x, y, ((x % 2) || (y % 2)) ? '#4d6972' : '#405a63');
        }
    }

    const list = LIST;

    p.round(list.x, list.y, list.width, list.height, 9, LIGHT);
    p.round(list.x, list.y, list.width - 1, list.height - 1, 9, '#0c1114');
    p.round(list.x + 2, list.y + 2, list.width - 5, list.height - 5, 7, (x, y) => {
        const shade = Math.min(x - list.x - 2, list.x + list.width - 4 - x, 3) < 2;

        return (y % 4 < 2) ? (shade ? '#474747' : '#626262') : (shade ? '#3e3e3e' : '#545454');
    });

    panel(p, PAGER.x, PAGER.y, PAGER.width, PAGER.height, [ 0, 6 ]);
    p.rect(PAGER.x, PAGER.y, PAGER.width, 1, '#0c1114');

    for (let slot = 0; slot < 4; slot++) {
        const x = slotX(slot);

        if (slot) {
            p.rect(slotX(slot - 1) + SLOT.width, 89, x - slotX(slot - 1) - SLOT.width, 1, LIGHT);
            p.rect(slotX(slot - 1) + SLOT.width, 90, x - slotX(slot - 1) - SLOT.width, 1, DARK);
        }

        panel(p, x, SLOT.y + 6, SLOT.width, SLOT.height - 6, [ 0, 7 ]);

        p.round(x, SLOT.y, SLOT.width, SLOT.head, 2, BLACK);
        p.round(x, SLOT.y, SLOT.width, SLOT.head - 1, 2, '#f0f0f0');
        p.rect(x + 2, SLOT.y + 2, SLOT.width - 2, SLOT.head - 3, '#8d908f');
        p.rect(x + 2, SLOT.y + 2, SLOT.width - 4, SLOT.head - 5, '#b7b8b8');
        p.rect(x + 4, SLOT.y + 4, SLOT.width - 8, 1, '#9a9c9b');
        p.rect(x + 4, SLOT.y + 4, 1, SLOT.head - 9, '#9a9c9b');
        p.rect(x + 4, SLOT.y + SLOT.head - 6, SLOT.width - 8, 1, '#dcdcdc');
        p.rect(x + SLOT.width - 5, SLOT.y + 4, 1, SLOT.head - 9, '#dcdcdc');

        for (let i = 0; i < 9; i++) {
            const tileX = x + SLOT.tileX + ((i % 3) * SLOT.tilePitch);
            const tileY = SLOT.y + SLOT.tileY + (Math.floor(i / 3) * SLOT.tilePitch);

            p.round(tileX - 2, tileY - 2, TILE + 4, TILE + 4, 7, BLACK);
        }

        for (let i = 0; i < 9; i++) {
            const tileX = x + SLOT.tileX + ((i % 3) * SLOT.tilePitch);
            const tileY = SLOT.y + SLOT.tileY + (Math.floor(i / 3) * SLOT.tilePitch);

            p.round(tileX - 1, tileY - 1, TILE + 2, TILE + 2, 6, '#7c9ca7');
            p.round(tileX, tileY, TILE, TILE, 5, '#46626d');
            p.round(tileX + 1, tileY + 1, TILE - 1, TILE - 1, 5, '#526f7a');
        }
    }

    panel(p, 17, 184, 551, 132, 7);

    for (let row = 0; row < GRID.rows; row++) {
        const y = GRID.y + (row * GRID.row);

        p.glyph(25, y + 7, DIGITS[row], { '#': '#22343b' });
        p.glyph(24, y + 6, DIGITS[row], { '#': '#dfe8d6' });
        p.round(GRID.x - 2, y - 2, (CELLS * GRID.cell) + 3, TILE + 4, 5, BLACK);
        p.round(GRID.x - 1, y - 1, (CELLS * GRID.cell) + 1, TILE + 2, 4, '#7796a1');

        for (let cell = 0; cell < CELLS; cell++) {
            const x = GRID.x + (cell * GRID.cell);

            p.round(x, y, TILE, TILE, 5, '#2b4550');
            p.round(x + 1, y + 1, TILE - 1, TILE - 1, 5, '#365563');
            p.round(x + 1, y + 1, TILE - 2, TILE - 2, 4, '#3f616f');
        }
    }

    return p;
};

/** Drawn in greys, for the client to multiply by the cartridge's colour. */
const tile = () => {
    const p = new Picture(TILE, TILE);

    p.round(0, 0, TILE, TILE, 5, BLACK);
    p.round(1, 1, TILE - 2, TILE - 2, 4, '#c4c4c4');
    p.round(1, 1, TILE - 3, TILE - 3, 4, '#ffffff');
    p.round(2, 2, TILE - 4, TILE - 4, 3, '#eeeeee');

    return p;
};

/** Between two cells of one block. */
const join = () => {
    const p = new Picture(7, 11);

    p.rect(0, 0, 7, 11, '#eeeeee');
    p.rect(0, 0, 7, 1, BLACK);
    p.rect(0, 9, 7, 1, '#c4c4c4');
    p.rect(0, 10, 7, 1, BLACK);

    return p;
};

const held = () => {
    const p = new Picture(TILE + 2, TILE + 2);

    p.round(0, 0, TILE + 2, TILE + 2, 6, '#ffffff');
    p.round(2, 2, TILE - 2, TILE - 2, 4, '#00000000');

    return p;
};

const cartridge = () => {
    const p = new Picture(29, 31);

    p.round(0, 0, 29, 27, 1, BLACK);
    p.rect(1, 1, 27, 25, '#a9a9a9');
    p.rect(1, 1, 26, 24, '#ececec');
    p.rect(2, 2, 25, 23, '#d3d3d3');
    p.rect(4, 2, 21, 19, BLACK);
    p.rect(2, 26, 25, 5, BLACK);
    p.rect(3, 26, 23, 3, '#6d6420');

    for (let x = 4; x < 25; x += 2) p.rect(x, 26, 1, 3, '#e6d23c');

    return p;
};

const STAR = [
    '.........#.........',
    '.........#.........',
    '........###........',
    '........###........',
    '.......#####.......',
    '.......#####.......',
    '..###############..',
    '...#############...',
    '.....#########.....',
    '......#######......',
    '......#######......',
    '.....#########.....',
    '.....####.####.....',
    '....###.....###....',
    '....#.........#....',
];

const label = () => {
    const p = new Picture(19, 17);

    p.rect(0, 0, 19, 17, '#7d7d7d');
    p.round(1, 0, 17, 17, 8, '#b2b2b2');
    p.glyph(0, 1, STAR, { '#': '#ffffff' });

    return p;
};

const needle = () => {
    const p = new Picture(NEEDLE.width, NEEDLE.height);
    const { width, height, handle } = NEEDLE;

    p.round(0, 0, width, height, 4, BLACK);
    p.round(1, 1, width - 2, height - 2, 3, '#a9cdd3');
    p.round(2, 2, width - 4, height - 4, 2, BLACK);
    p.rect(3, 3, width - 6, height - handle - 5, '#00000000');
    p.rect(3, height - handle - 2, width - 6, 1, '#a9cdd3');
    p.rect(3, height - handle - 1, width - 6, handle - 2, '#7f9ca9');

    for (const x of [ 10, 13, 16 ]) p.rect(x, height - handle, 1, handle - 4, '#dcebed');

    return p;
};

const ARROW = [ '##....', '#o#...', '#oo#..', '#ooo#.', '#oooo#', '#ooos#', '#oos#.', '#os#..', '#s#...', '##....' ];
const ICONS = {
    play: { on: { '#': '#0d3a10', o: '#4be04e', s: '#23a52c' }, off: { '#': '#53686a', o: '#6f8f86', s: '#64827a' }, rows: ARROW },
    stop: { on: { '#': '#4a130c', o: '#e2523a' }, off: { '#': '#8a6f68', o: '#9d7f77' }, rows: [ '###########', ...Array(9).fill('#ooooooooo#'), '###########' ] },
    save: {
        on: { '#': '#1c2b30', o: '#dfeaec', s: '#7d969c' },
        off: { '#': '#5b7376', o: '#93aeb1', s: '#7b9699' },
        rows: [ '#############', '#s#ooooooo#s#', '#s#ooooooo#s#', '#s#ooooooo#s#', '#s#########s#', '#sssssssssss#', '#ss#######ss#', '#ss#oo#oo#ss#', '#ss#oo#oo#ss#', '.############' ],
    },
    open: {
        on: { '#': '#5e4308', o: '#fcf09a', s: '#e8c04a', g: '#2fae2c' },
        off: { '#': '#5b7376', o: '#93aeb1', s: '#7b9699', g: '#7b9699' },
        rows: [ '........ggg....', '.......g..gg...', '...........ggg.', '.####.....ggggg', '#ssss#.....ggg.', '#sssss#####.g..', '#sssssssss#....', '#ss############', '#s#ooooooooooo#', '#s#oooooooooo#.', '##oooooooooos#.', '##ooooooooos#..', '.############..' ],
    },
    trash: {
        on: { '#': '#16262b', o: '#9fb9bc' },
        off: { '#': '#6b8487', o: '#86a1a4' },
        rows: [ '....###....', '.#########.', '...........', '.#########.', '.#o#o#o#o#.', '.#o#o#o#o#.', '.#o#o#o#o#.', '.#o#o#o#o#.', '.#o#o#o#o#.', '..#######..' ],
    },
};
const ORANGE = { '#': '#4a2a02', o: '#ffa515', s: '#d87f04' };
const GREY = { '#': '#647a7c', o: '#919493', s: '#808685' };

ICONS.right = { on: ORANGE, off: GREY, rows: ARROW };
ICONS.left = { ...ICONS.right, rows: ARROW.map(row => [ ...row ].reverse().join('')) };

const button = (name, state) => {
    const { width } = BUTTONS[name];
    const p = new Picture(width, BUTTON.height);
    const icon = ICONS[name];
    const isDown = state === 'down';
    const x = Math.floor((width - icon.rows[0].length) / 2) + (isDown ? 1 : 0);
    const y = Math.floor((BUTTON.height - icon.rows.length) / 2) + (isDown ? 2 : 1);

    p.round(0, 0, width, BUTTON.height + 6, 4, BLACK);
    p.round(1, 1, width - 2, BUTTON.height + 5, 3, isDown ? '#5b7a80' : '#b9cfd1');
    p.round(2, 2, width - 3, BUTTON.height + 4, 3, isDown ? '#6f9095' : '#6c8b90');
    p.round(2, 2, width - 4, BUTTON.height + 4, 2, (state === 'off') ? '#7a989c' : (isDown ? '#78999d' : '#89a8ab'));
    p.glyph(x, y, icon.rows, (state === 'off') ? icon.off : icon.on);

    return p;
};

const arrow = (name, state) => {
    const p = new Picture(6, 10);

    p.glyph(0, 0, ICONS[name].rows, (state === 'off') ? ICONS[name].off : ICONS[name].on);

    return p;
};

const close = (isDown) => {
    const p = new Picture(13, 13);

    p.rect(0, 0, 13, 13, '#2f454d');
    p.rect(1, 1, 11, 11, isDown ? '#4a656e' : '#6d8993');

    for (let i = 0; i < 7; i++) {
        p.set(3 + i, 3 + i, '#22343b');
        p.set(9 - i, 3 + i, '#22343b');
    }

    return p;
};

const dialog = ({ width, height }) => {
    const p = new Picture(width, height);

    p.round(0, 0, width, height, 7, BLACK);
    panel(p, 1, 1, width - 2, height - 2, 6);

    return p;
};

const nameDialog = () => {
    const p = dialog(DIALOG);

    p.rect(NAME_FIELD.x - 1, NAME_FIELD.y - 1, NAME_FIELD.width + 2, NAME_FIELD.height + 2, BLACK);
    p.rect(NAME_FIELD.x, NAME_FIELD.y, NAME_FIELD.width, NAME_FIELD.height, '#f0f0f0');

    return p;
};

const songs = () => {
    const p = dialog(SONGS);

    for (let row = 0; row < SONGS.rows; row++) p.round(8, SONGS.rowY + (row * SONGS.rowHeight), SONGS.width - 16, SONGS.rowHeight - 2, 4, (row % 2) ? '#46626d' : '#4d6b76');

    return p;
};

const plate = ({ width, height }, isOn) => {
    const p = new Picture(width, height);

    p.round(0, 0, width, height, 4, isOn ? BLACK : '#4f6a6e');
    p.round(1, 1, width - 2, height - 2, 3, isOn ? '#b9cfd1' : '#86a1a4');
    p.round(2, 2, width - 3, height - 3, 3, isOn ? '#6c8b90' : '#6b8487');
    p.round(2, 2, width - 4, height - 4, 2, isOn ? '#89a8ab' : '#7a989c');

    return p;
};

mkdirSync(folder, { recursive: true });
save('window', window());
save('tile', tile());
save('join', join());
save('held', held());
save('cartridge', cartridge());
save('label', label());
save('needle', needle());
save('dialog', dialog(DIALOG));
save('name', nameDialog());
save('songs', songs());
save('choice', plate(CHOICE, true));
save('small_on', plate(SMALL, true));
save('small_off', plate(SMALL, false));
save('close', close(false));
save('close_down', close(true));

for (const name of Object.keys(BUTTONS)) {
    for (const state of [ 'on', 'down', 'off' ]) save(`${name}_${state}`, button(name, state));
}

for (const name of [ 'left', 'right' ]) {
    for (const state of [ 'on', 'off' ]) save(`page_${name}_${state}`, arrow(name, state));
}
