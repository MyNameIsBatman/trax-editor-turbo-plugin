// Draws the modern look's pictures into wwwroot/src/art: node scripts/draw-modern.mjs
import { writeFileSync } from 'node:fs';
import path from 'node:path';

import { SWITCH, TILE } from '../client/src/layout.ts';
import { BAND, GRID, HEADER, NEEDLE, RULER, SCROLL } from '../client/src/modernLayout.ts';
import { Picture } from './png.mjs';

const save = (name, picture) => writeFileSync(path.resolve(import.meta.dirname, `../wwwroot/src/art/${name}.png`), picture.png());
const CLEAR = '#00000000';
const EDGE = '#8d8e84';
const BLACK = '#05141a';

/** The header's drawings: outlines like the groups window's, of things that play music. */
const pattern = () => {
    const width = HEADER.width - 4;
    const height = HEADER.height - 4;
    const p = new Picture(width, height);
    // The title is written on the left: the drawings fade in after it.
    const ink = (x, strength = 1) => `#83aab5${Math.round(Math.max(0, Math.min(1, (x - 330) / 100)) * 102 * strength).toString(16).padStart(2, '0')}`;
    const dot = (x, y) => p.set(Math.round(x), Math.round(y), ink(x));
    const line = (x1, y1, x2, y2) => {
        const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);

        for (let i = 0; i <= steps; i++) dot(x1 + ((x2 - x1) * i / steps), y1 + ((y2 - y1) * i / steps));
    };
    const arc = (x, y, radius, isDrawn = () => true) => {
        for (let step = 0; step < 720; step++) {
            const across = Math.cos(step * Math.PI / 360);
            const down = Math.sin(step * Math.PI / 360);

            if (isDrawn(across, down)) dot(x + (radius * across), y + (radius * down));
        }
    };
    const box = (x, y, w, h) => {
        line(x + 1, y, x + w - 1, y);
        line(x + 1, y + h, x + w - 1, y + h);
        line(x, y + 1, x, y + h - 1);
        line(x + w, y + 1, x + w, y + h - 1);
    };
    const circles = (x, y, ...radii) => radii.forEach(radius => arc(x, y, radius));

    for (let y = 2; y < height; y += 6) {
        for (let x = (y % 12 < 6) ? 1 : 4; x < width; x += 6) p.set(x, y, ink(x, 0.25));
    }

    const phones = (x, y) => {
        for (const radius of [ 24, 20 ]) arc(x, y, radius, (_, down) => down < 0.05);
        for (const side of [ -28, 17 ]) box(x + side, y + 4, 11, 20);
    };
    const speaker = (x, y) => {
        p.rect(x - 20, y - 28, 40, 56, CLEAR);
        box(x - 20, y - 28, 40, 56);
        circles(x, y - 15, 7, 3);
        circles(x, y + 10, 14, 10, 4);
    };
    const vinyl = (x, y) => {
        p.round(x - 27, y - 27, 54, 54, 27, CLEAR);
        circles(x, y, 27, 23, 9, 2);
        for (const radius of [ 18, 14 ]) arc(x, y, radius, (across, down) => across * down < -0.12);
    };
    const note = (x, y) => {
        p.round(x - 27, y - 27, 54, 54, 27, CLEAR);
        circles(x, y, 27, 23);

        for (const side of [ 0, 1 ]) {
            line(x - 6 + side, y - 13, x - 6 + side, y + 9);
            line(x + 11 + side, y - 16, x + 11 + side, y + 6);
        }

        line(x - 6, y - 13, x + 12, y - 16);
        line(x - 6, y - 9, x + 12, y - 12);
        circles(x - 9, y + 10, 4);
        circles(x + 8, y + 7, 4);
    };
    const bars = (x, y) => {
        p.rect(x - 26, y - 26, 52, 52, CLEAR);
        box(x - 26, y - 26, 52, 52);
        [ 8, 20, 30, 14, 24, 10 ].forEach((tall, index) => box(x - 18 + (index * 6), y + 17 - tall, 4, tall));
    };
    const tape = (x, y) => {
        p.rect(x - 29, y - 20, 58, 40, CLEAR);
        box(x - 29, y - 20, 58, 40);
        box(x - 24, y - 15, 48, 22);
        for (const side of [ -13, 13 ]) circles(x + side, y - 4, 6, 2);
        line(x - 7, y - 9, x + 7, y - 9);
        line(x - 7, y + 1, x + 7, y + 1);
    };

    note(388, 18);
    speaker(454, 42);
    vinyl(524, 10);
    phones(596, 34);
    bars(668, 40);
    tape(332, 46);

    return p;
};

/** One band more than the view has, for it to start at any cell of one. */
const columns = GRID.cells + (BAND * 2);

const grid = () => {
    const p = new Picture(columns * GRID.cell, GRID.rows * GRID.row);

    for (let column = 0; column < columns; column++) {
        const isBandStart = column % BAND === 0;

        p.rect(column * GRID.cell, 0, GRID.cell, p.height, (Math.floor(column / BAND) % 2) ? '#f1f2ec' : '#fbfbf8');

        if (isBandStart) p.rect(column * GRID.cell, 0, 1, p.height, '#c3c5ba');
    }

    for (let row = 1; row < GRID.rows; row++) p.rect(0, (row * GRID.row) - 1, p.width, 1, '#dedfd7');

    return p;
};

const gridEdge = () => {
    const p = new Picture((GRID.cells * GRID.cell) + 2, (GRID.rows * GRID.row) + 2);

    p.rect(0, 0, p.width, p.height, EDGE);

    return p;
};

const ruler = () => {
    const p = new Picture(columns * GRID.cell, RULER.height);

    for (let column = 0; column < columns; column++) {
        const height = (column % BAND) ? 4 : RULER.height;

        p.rect(column * GRID.cell, RULER.height - height, 1, height, EDGE);
    }

    return p;
};

const needle = () => {
    const p = new Picture(NEEDLE.width, NEEDLE.height);

    p.rect(0, NEEDLE.handle, NEEDLE.width, NEEDLE.height - NEEDLE.handle, '#377f9938');

    for (const x of [ 0, NEEDLE.width - 2 ]) p.rect(x, NEEDLE.handle, 2, NEEDLE.height - NEEDLE.handle, '#377f99');

    p.round(0, 0, NEEDLE.width, NEEDLE.handle, [ 3, 0 ], '#235061');
    p.round(1, 1, NEEDLE.width - 2, NEEDLE.handle - 2, [ 2, 0 ], '#377f99');

    return p;
};

/** Around the held sound: white, then the client's blue. */
const ring = () => {
    const p = new Picture(TILE + 8, TILE + 8);

    p.round(0, 0, TILE + 8, TILE + 8, 8, '#267b91');
    p.round(2, 2, TILE + 4, TILE + 4, 6, '#ffffff');

    return p;
};

/** The classic look's tile in three, to be as long as its sound: `x` and `width` of the part in it. */
const block = (x, width) => {
    const p = new Picture(width, TILE);

    p.round(-x, 0, TILE, TILE, 5, BLACK);
    p.round(1 - x, 1, TILE - 2, TILE - 2, 4, '#c4c4c4');
    p.round(1 - x, 1, TILE - 3, TILE - 3, 4, '#ffffff');
    p.round(2 - x, 2, TILE - 4, TILE - 4, 3, '#eeeeee');

    return p;
};

/** The client's own scrollbar, which a template only draws beside a list. */
const track = () => {
    const p = new Picture(SCROLL.width, SCROLL.height);

    p.round(0, 0, p.width, p.height, 3, '#c9c5d2');
    p.round(1, 1, p.width - 2, p.height - 2, 2, '#ffffff');

    return p;
};

const lift = (x, width) => {
    const p = new Picture(width, SCROLL.height);

    p.round(2 - x, 2, 16, 5, 1.5, '#5e5151');
    p.round(3 - x, 2, 14, 5, 1, '#453b3b');

    return p;
};

const glyph = (rows, palette) => {
    const p = new Picture(rows[0].length, rows.length);

    p.glyph(0, 0, rows, palette);

    return p;
};

/** On the classic window's title bar. */
const switchButton = () => {
    const { width, height } = SWITCH;
    const p = new Picture(width, height);

    p.round(0, 0, width, height, 4, BLACK);
    p.round(1, 1, width - 2, height - 2, 3, '#b9cfd1');
    p.round(2, 2, width - 3, height - 3, 3, '#6c8b90');
    p.round(2, 2, width - 4, height - 4, 2, '#89a8ab');

    return p;
};

save('switch', switchButton());
save('modern_pattern', pattern());
save('modern_grid', grid());
save('modern_edge', gridEdge());
save('modern_ruler', ruler());
save('modern_needle', needle());
save('modern_ring', ring());
save('modern_block_left', block(0, 5));
save('modern_block_middle', block(10, 1));
save('modern_block_right', block(TILE - 5, 5));
save('modern_track', track());
save('modern_lift_left', lift(0, 4));
save('modern_lift_middle', lift(10, 1));
save('modern_lift_right', lift(16, 4));
save('modern_check', glyph(
    [ '.........kk', '........kgk', '.......kggk', 'kk....kggk.', 'kgk..kggk..', 'kggkkggk...', '.kggggk....', '..kggk.....', '...kk......' ],
    { k: '#24251f', g: '#5cbe3c' },
));
save('modern_play', glyph([ 'w......', 'www....', 'wwwww..', 'wwwwwww', 'wwwwwww', 'wwwww..', 'www....', 'w......' ], { w: '#ffffff' }));
save('modern_stop', glyph(Array(8).fill('kkkkkkkk'), { k: '#24251f' }));
