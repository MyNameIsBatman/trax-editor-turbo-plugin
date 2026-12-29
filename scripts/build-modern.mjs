// Writes the modern look's windows into wwwroot/src/windows from client/src/modernLayout.ts: node scripts/build-modern.mjs
import { DIALOG, FRAME, GRID, HEADER, LISTS, MACHINE_PANEL, NEEDLE, PACKS_PANEL, RULER, SCROLL, SCROLLBAR, SONGS_PANEL, SOUNDS, TIMELINE_PANEL } from '../client/src/modernLayout.ts';
import { area, element, picture, sign, times, write } from './elements.mjs';

const HEIGHT = FRAME.height - FRAME.top - FRAME.bottom;
/** The client's own styles: the groups window has the same. */
const ROUNDED = '109';
const FIELD = '105';
const SCROLLBAR_STYLE = '100';

const STRETCH = { scale: [ 'stretch', 'fixed' ] };
const MOVE = { scale: [ 'move', 'fixed' ] };

const fill = (name, x, y, width, height, color, children = []) => element('container', name, x, y, width, height, {}, { style: '3', background: true, color, children });
const group = (name, x, y, width, height, children, more = {}) => element('container', name, x, y, width, height, {}, { style: '3', children, ...more });
const border = (name, x, y, width, height, color, { style = ROUNDED, children = [], params } = {}) => element('border', name, x, y, width, height, {}, { style, color, children, params });
const label = (name, x, y, width, height, color, { align = 'none', bold = false, size, params } = {}) =>
    element('text', name, x, y, width, height, { text_color: color, auto_size: align, ...(bold && { bold }), ...(size && { font_size: size }) }, { style: '3', params });
const icon = (name, asset, x, y, width, height, more = {}) => element('static_bitmap', name, x, y, width, height, { asset_uri: asset, stretched_x: false, stretched_y: false }, more);
const press = (name, x, y, width, height, params) => ({ ...area(name, x, y, width, height), params: { events: [ 'input' ], ...params } });
const button = (name, x, y, width, height, { color, params } = {}) =>
    element('button', name, x, y, width, height, { text_style: color ? 'button_shiny_regular_white' : 'button_shiny_regular' }, { style: '3', ...(color && { color }), limits: [ width, width, null, null ], params: { events: [ 'input' ], ...params } });
const panel = (name, { x, y, width, height }, color, children) => border(name, x, y, width, height, color, { children });
/** A picture as long as its element: its ends stay as they are. */
const stretched = (name, width, height, end) => [
    picture(`${name}_left`, `modern_${name}_left`, 0, 0, end, height),
    { ...picture(`${name}_middle`, `modern_${name}_middle`, end, 0, width - (end * 2), height), params: STRETCH },
    { ...picture(`${name}_right`, `modern_${name}_right`, width - end, 0, end, height), params: MOVE },
];
const list = (name, { x, y, width, height, spacing }) => element('scrollable_itemlist_vertical', name, x, y, width, height, { spacing }, { style: SCROLLBAR_STYLE });

const GREEN = 0xff478c27;
const RED = 0xffd94036;
const DARK = 0x24251f;
const QUIET = 0x696a60;
const HEADING = 0x55564c;
const SIDE = 0xffe3e4dd;
const WELL = 0xffd6d7ce;
const WHITE = 0xffffffff;

const header = fill('header', HEADER.x, HEADER.y, HEADER.width, HEADER.height, 0xff486f81, [
    fill('header_back', 2, 2, HEADER.width - 4, HEADER.height - 4, 0xff235061, [ picture('pattern', 'modern_pattern', 0, 0, HEADER.width - 4, HEADER.height - 4) ]),
    label('heading', 16, 9, 322, 24, 0xffffff, { bold: true, size: 17 }),
    label('hint', 16, 34, 424, 18, 0xeaf4f5),
    button('switch', 344, 17, 112, 27),
    button('songs_open', 464, 17, 126, 27),
    button('save', 598, 17, 92, 27, { color: GREEN }),
    button('songs_close', 450, 17, 126, 27),
    button('new', 584, 17, 106, 27, { color: GREEN }),
]);

const ROW = LISTS.packs.width - SCROLLBAR;
const DECK = LISTS.machine.width - SCROLLBAR;
const SONG = LISTS.songs.width - SCROLLBAR;

/** What the lists and the timeline are filled with: one of each, copied. */
const parts = group('parts', 0, 0, FRAME.width, HEIGHT, [
    element('region', 'pack', 0, 0, ROW, LISTS.packs.rowHeight, {}, {
        style: '3',
        params: { events: [ 'input' ] },
        children: [
            border('pack_back', 0, 0, ROW, LISTS.packs.rowHeight, 0xfff6f6f0, { params: STRETCH }),
            icon('pack_icon', '', 4, 2, 29, 29),
            label('pack_name', 40, 8, ROW - 64, 18, 0x45463e, { params: STRETCH }),
            icon('pack_add', 'habbo-window-manager-com-wired_add', ROW - 21, 8, 15, 16, { params: MOVE }),
            icon('pack_in', 'art/modern_check.png', ROW - 19, 12, 11, 9, { params: MOVE }),
        ],
    }),
    border('cartridge', 0, 0, DECK, LISTS.machine.rowHeight, WHITE, {
        children: [
            icon('cartridge_icon', '', 5, 2, 29, 29),
            label('cartridge_name', 42, 8, SOUNDS.x - 48, 18, DARK, { bold: true }),
            press('cartridge_label', 5, 2, SOUNDS.x - 12, 29),
            ...times(9, (index) => {
                const x = SOUNDS.x + (index * SOUNDS.pitch);

                return [ picture(`ring_${index + 1}`, 'modern_ring', x - 4, SOUNDS.y - 4, 29, 29), picture(`sound_${index + 1}`, 'tile', x, SOUNDS.y, 21, 21), sign(`sign_${index + 1}`, x, SOUNDS.y), press(`pick_${index + 1}`, x - 2, SOUNDS.y - 2, 25, 25) ];
            }),
            icon('bin', 'habbo-window-manager-com-common_trashcan_small', DECK - 20, 11, 9, 10, { color: 0xff6b6c62, params: MOVE }),
            press('take_out', DECK - 28, 4, 25, 25, MOVE),
        ],
    }),
    border('song', 0, 0, SONG, LISTS.songs.rowHeight, WHITE, {
        children: [
            border('song_tile', 7, 6, 48, 48, 0xffefefe7, { style: '102', children: [ icon('song_icon', 'habbo-room-ui-com-icon_cd_small', 5, 5, 37, 37) ] }),
            label('song_name', 67, 12, 190, 18, DARK, { bold: true }),
            label('song_detail', 67, 31, 190, 18, QUIET),
            border('song_open', SONG - 388, 19, 74, 21, 0xfffff2cc, { params: MOVE, children: [ label('song_open_text', 4, 2, 66, 17, 0x46565b, { align: 'center' }) ] }),
            button('open', SONG - 302, 17, 68, 27, { params: MOVE }),
            button('burn', SONG - 228, 17, 136, 27, { params: MOVE }),
            button('delete', SONG - 86, 17, 74, 27, { params: MOVE }),
        ],
    }),
    label('time', 0, 0, 40, 14, 0x64665a, { size: 10 }),
    picture('needle', 'modern_needle', 0, 0, NEEDLE.width, NEEDLE.height),
    group('block', 0, 0, 42, 21, [
        ...stretched('block', 42, 21, 5),
        sign('block_sign', 0, 0),
    ]),
    element('region', 'lift', 0, 0, 40, SCROLL.height, {}, {
        style: '3',
        params: { events: [ 'input', 'dragTarget', 'dragTrigger' ] },
        children: stretched('lift', 40, SCROLL.height, 4),
    }),
], { hidden: true });

const gridWidth = GRID.cells * GRID.cell;
const gridHeight = GRID.rows * GRID.row;

const compose = group('compose', 0, 0, FRAME.width, HEIGHT, [
    panel('packs_panel', PACKS_PANEL, SIDE, [
        label('packs_heading', 10, 7, 166, 18, HEADING, { bold: true }),
        list('packs', LISTS.packs),
        element('text', 'packs_empty', 12, 90, 162, 40, { text_color: 0x64665a, auto_size: 'center', word_wrap: true, multiline: true }, { style: '3' }),
    ]),
    panel('machine_panel', MACHINE_PANEL, WELL, [
        label('machine_heading', 10, 7, 200, 18, HEADING, { bold: true }),
        label('machine_count', 275, 7, 200, 18, 0x646557, { align: 'right' }),
        list('machine', LISTS.machine),
        label('machine_empty', 20, 100, 445, 18, 0x64665a, { align: 'center' }),
    ]),
    panel('timeline_panel', TIMELINE_PANEL, SIDE, [
        button('play', 9, 7, 92, 27, { color: GREEN }),
        button('stop', 9, 7, 92, 27),
        icon('play_icon', 'art/modern_play.png', 22, 16, 7, 8),
        icon('stop_icon', 'art/modern_stop.png', 21, 16, 8, 8),
        label('now', 113, 12, 34, 18, DARK, { bold: true }),
        label('length', 147, 12, 66, 18, QUIET),
        label('status', 216, 12, 336, 18, 0x51524a, { align: 'center' }),
        button('trash', 567, 7, 104, 27),
        picture('ruler', 'modern_ruler', GRID.x, RULER.y, gridWidth, RULER.height),
        group('times', GRID.x, RULER.y - 3, gridWidth, RULER.height, []),
        picture('grid_edge', 'modern_edge', GRID.x - 1, GRID.y - 1, gridWidth + 2, gridHeight + 2),
        picture('grid', 'modern_grid', GRID.x, GRID.y, gridWidth, gridHeight),
        group('needles', GRID.x, NEEDLE.y, gridWidth, NEEDLE.height, []),
        group('blocks', GRID.x, GRID.y, gridWidth, gridHeight, []),
        press('timeline', GRID.x, RULER.y, gridWidth, RULER.height + gridHeight),
        picture('track_art', 'modern_track', SCROLL.x, SCROLL.y, SCROLL.width, SCROLL.height),
        press('track', SCROLL.x, SCROLL.y, SCROLL.width, SCROLL.height),
        group('lifts', SCROLL.x, SCROLL.y, SCROLL.width, SCROLL.height, []),
    ]),
]);

const songs = group('songs', 0, 0, FRAME.width, HEIGHT, [
    panel('songs_panel', SONGS_PANEL, WELL, [ list('songs_list', LISTS.songs), label('songs_empty', 20, 190, 640, 18, 0x64665a, { align: 'center' }) ]),
], { hidden: true });

// The scrollbar beside a list, as the client's own layouts of this style have it.
const scrolled = { events: [ 'input' ], parentGraphics: true };
const skins = {
    [`scrollable_itemlist_vertical:${SCROLLBAR_STYLE}`]: {
        name: 'habbo_window_layout_scrollable_itemlist',
        width: 40,
        height: 40,
        elements: [
            { ...element('itemlist_vertical', '_ITEMLIST', 0, 0, 31, 40), style: SCROLLBAR_STYLE, params: { ...scrolled, scale: [ 'stretch', 'stretch' ] }, tags: [ '_ITEMLIST', '_EXCLUDE', '_INTERNAL' ] },
            { ...element('scrollbar_vertical', '_SCROLLBAR', 31, 0, 9, 40), style: SCROLLBAR_STYLE, params: { ...scrolled, scale: [ 'move', 'stretch' ] }, tags: [ '_SCROLLBAR', '_EXCLUDE', '_INTERNAL' ] },
        ],
    },
};

write('modern', FRAME.width, HEIGHT, [ header, compose, songs, parts ], { skins });

const half = (DIALOG.width - 36) / 2;
const buttonY = DIALOG.height - 41;

write('modern_dialog', FRAME.width, HEIGHT, [
    { ...press('cover', 0, 0, FRAME.width, HEIGHT), children: [ fill('veil', 0, 0, FRAME.width, HEIGHT, 0x59000000) ] },
    element('frame', 'dialog', DIALOG.x, DIALOG.y, DIALOG.width, DIALOG.height, {}, {
        style: '3',
        color: 0xff418db0,
        margins: [ 0, 0, 0, 0 ],
        dropShadow: { distance: 4, angle: 45, color: 0, alpha: 0.35, blur: 4 },
        children: [
            press('dismiss', DIALOG.width - 32, 5, 24, 24),
            element('text', 'question', 18, 46, DIALOG.width - 36, 62, { text_color: DARK, auto_size: 'center', word_wrap: true, multiline: true }, { style: '3' }),
            group('field', 14, 44, DIALOG.width - 28, 52, [
                label('field_label', 1, 0, 280, 18, DARK),
                border('field_back', 0, 21, DIALOG.width - 28, 29, WHITE, { style: FIELD, children: [ element('input', 'name', 8, 5, DIALOG.width - 44, 20, { text_color: DARK, max_chars: 100 }, { style: '3', params: { events: [ 'input' ] } }) ] }),
            ]),
            button('yes_green', 14, buttonY, half, 27, { color: GREEN }),
            button('yes_red', 14, buttonY, half, 27, { color: RED }),
            button('no', DIALOG.width - 14 - half, buttonY, half, 27),
            button('ok', (DIALOG.width - half) / 2, buttonY, half, 27),
        ],
    }),
]);
