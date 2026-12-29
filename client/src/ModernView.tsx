import { useApi } from '@nitrodevco/client-module-sdk';
import { Box, Frame, TemplateWindow } from '@nitrodevco/client-module-sdk/theme';
import { useState } from 'react';

import { BARS, preview } from './audio.ts';
import { colorOf, tintOf } from './colors.ts';
import type { Project } from './messages.ts';
import { ModernDialog } from './ModernDialog.tsx';
import { BAND, FRAME, GRID, LISTS, RULER, SCROLL, SCROLLBAR } from './modernLayout.ts';
import { packOf, positionOf, sampleOf, SAMPLES_PER_PACK } from './packs.ts';
import { type Binding, GHOST_ALPHA, HIDDEN, signOf } from './signs.ts';
import { clock, text } from './texts.ts';
import { columnOf } from './timeline.ts';
import { type Block, endOf, lengthInCells } from './track.ts';
import type { PointerPress, TraxEditor } from './useTraxEditor.ts';

export interface ModernViewProps {
    editor: TraxEditor;
    switchView: () => void;
}

/** What code sizes and moves of a copied element. */
interface Copied {
    root: () => { setX: (x: number) => void; setY: (y: number) => void; setWidth: (width: number) => void } | undefined;
}

/** A copy of one of the template's `parts`. */
interface Item {
    key: string;
    from: string;
    bindings: Record<string, Binding>;
    arrange: (copied: Copied) => void;
}

const OVER = { position: 'absolute', left: 0, top: 0, width: FRAME.width, height: FRAME.height - FRAME.top - FRAME.bottom } as const;

/** Every side by name: the frame's variant sets them one by one. */
const CONTENT = { ...OVER, top: FRAME.top, paddingLeft: 0, paddingTop: 0, paddingRight: 0, paddingBottom: 0, marginLeft: 0, marginTop: 0, marginRight: 0, marginBottom: 0 } as const;

const RESTING = 0xfff6f6f0;
const HOVERED = 0xffdce9ed;
const INSERTED = 0xffe3eddb;

const at = (x: number, y = 0, width?: number) => ({ root }: Copied) => {
    root()?.setX(x);
    root()?.setY(y);

    if (width !== undefined) root()?.setWidth(width);
};

/** A list's rows, as wide as they can be: the scrollbar only shows when they do not fit. */
const rowsOf = ({ width, height, rowHeight, spacing }: (typeof LISTS)[keyof typeof LISTS], rows: readonly Omit<Item, 'arrange'>[]): Item[] => {
    const isScrolled = (rows.length * (rowHeight + spacing)) - spacing > height;

    return rows.map(row => ({ ...row, arrange: ({ root }) => root()?.setWidth(isScrolled ? width - SCROLLBAR : width) }));
};

const countOf = (count: number): string => ((count === 1) ? text('compose.count.one') : text('compose.count', { count: String(count) }));

/** The editor as a window like the client's newer ones, with room for a song of many cartridges. */
export const ModernView = ({ editor, switchView }: ModernViewProps) => {
    const api = useApi();
    const { composition, packs, nameOf, held, first, maxCells, isPlaying, isWaiting, drawn, ghost, panel, projects, song } = editor;
    const [ hovered, setHovered ] = useState<number>();

    const isEmpty = !composition.blocks.length;
    const isListing = panel === 'songs';
    // Every cartridge's furniture is named "Trax: ...", and a row has no room for that.
    const shortNameOf = (pack: number): string => nameOf(pack).replace(/^trax:\s*/i, '');
    const iconUrl = api.config.get('asset.urls.icons.furni') as string | undefined;
    const iconOf = (pack: number): Binding => ({ asset: iconUrl?.replace('%libname%', `sound_set_${pack}`).replace('%param%', '') });

    const packRow = ({ id }: { id: number }): Omit<Item, 'arrange'> => {
        const isIn = composition.slots.includes(id);

        return {
            key: String(id),
            from: 'parts/pack',
            bindings: {
                '': {
                    tooltip: `${nameOf(id)}: ${text(isIn ? 'compose.inserted' : 'compose.insert')}`,
                    onPointerTap: () => editor.insert(id),
                    onPointerOver: () => setHovered(id),
                    onPointerOut: () => setHovered(old => ((old === id) ? undefined : old)),
                },
                'pack_back': { color: isIn ? INSERTED : ((hovered === id) ? HOVERED : RESTING) },
                'pack_icon': iconOf(id),
                'pack_name': { caption: shortNameOf(id), crop: true },
                'pack_add': { visible: !isIn },
                'pack_in': { visible: isIn },
            },
        };
    };

    const cartridgeRow = (pack: number, slot: number): Omit<Item, 'arrange'> => {
        const bindings: Record<string, Binding> = {
            cartridge_icon: iconOf(pack),
            cartridge_name: { caption: shortNameOf(pack), crop: true },
            cartridge_label: { tooltip: nameOf(pack) },
            take_out: { tooltip: text('slot.remove'), onPointerTap: () => editor.takeOut(slot) },
        };

        for (let position = 1; position <= SAMPLES_PER_PACK; position++) {
            const sample = sampleOf(pack, position);

            bindings[`ring_${position}`] = { visible: sample === held };
            bindings[`sound_${position}`] = { color: tintOf(colorOf(pack)) };
            bindings[`sign_${position}`] = signOf(position);
            bindings[`pick_${position}`] = {
                onPointerTap: () => editor.pick(sample),
                onPointerOver: () => void preview.playSample(sample),
                onPointerOut: preview.stopSample,
            };
        }

        return { key: String(pack), from: 'parts/cartridge', bindings };
    };

    const songRow = (project: Project): Omit<Item, 'arrange'> => ({
        key: String(project.id),
        from: 'parts/song',
        bindings: {
            song_name: { caption: project.name, crop: true },
            song_detail: { caption: text('songs.detail', { length: clock(project.lengthSeconds), packs: countOf(project.slots.filter(pack => pack).length) }) },
            song_open: { visible: project.id === song.id },
            song_open_text: { caption: text('songs.current') },
            open: { caption: text('songs.open'), onPointerTap: () => editor.openSong(project) },
            burn: { caption: text('songs.disk'), disabled: isWaiting || project.blocked, tooltip: project.blocked ? text('refused.blocked') : undefined, onPointerTap: () => editor.burn(project) },
            delete: { caption: text('songs.delete'), disabled: isWaiting, onPointerTap: () => editor.deleteSong(project) },
        },
    });

    /** The part of a block in view. */
    const blockItems = (block: Block): Item[] => {
        const from = Math.max(block.start, first);
        const to = Math.min(endOf(block, BARS), first + GRID.cells);

        if (to <= from) return [];

        const color = tintOf(colorOf(packOf(block.sample)!));

        return [ {
            key: (block === ghost) ? 'ghost' : `${block.track}:${block.start}`,
            from: 'parts/block',
            bindings: {
                '': { alpha: (block === ghost) ? GHOST_ALPHA : 1 },
                'block_left': { color },
                'block_middle': { color },
                'block_right': { color },
                'block_sign': signOf(positionOf(block.sample)),
            },
            arrange: at(((from - first) * GRID.cell) + 1, (block.track * GRID.row) + 3, ((to - from) * GRID.cell) - 1),
        } ];
    };

    const needle = columnOf(editor.needle, first, GRID.cells);
    // The grid and the ruler look alike every two bands. `maxChars`: see `signOf`.
    const offset = first % (BAND * 2);
    const scrolledArt = (height: number): Binding => ({ frame: { x: offset * GRID.cell, y: 0, width: GRID.cells * GRID.cell, height }, maxChars: offset + 1 });

    const times = Array.from({ length: GRID.cells }, (_, column) => column).filter(column => (first + column) % BAND === 0);

    const lastFirst = Math.max(1, maxCells - GRID.cells);
    const lift = Math.max(SCROLL.minLift, Math.min(SCROLL.width, Math.round(SCROLL.width * GRID.cells / maxCells)));
    const scrollTo = (x: number) => editor.setFirst(Math.max(0, Math.min(lastFirst, Math.round(x / Math.max(1, SCROLL.width - lift) * lastFirst))));

    const status = editor.message || text(isPlaying ? 'status.playing' : ((held === undefined) ? 'status.pick' : 'status.place'));
    const inMachine = composition.slots.flatMap((pack, slot) => ((pack === null) ? [] : [ cartridgeRow(pack, slot) ]));

    const bindings: Record<string, Binding> = {
        heading: { caption: isListing ? text('songs') : (song.name || text('compose.new')), crop: true },
        hint: { caption: text(isListing ? 'songs.hint' : 'compose.hint') },
        switch: { visible: !isListing, caption: text('view.classic'), onPointerTap: switchView },
        songs_open: {
            visible: !isListing,
            caption: text('songs'),
            onPointerTap: () => {
                editor.stop();
                editor.setPanel('songs');
            },
        },
        save: { visible: !isListing, caption: text('save'), disabled: isWaiting || isEmpty, onPointerTap: () => editor.setPanel('name') },
        songs_close: { visible: isListing, caption: text('compose.back'), onPointerTap: () => editor.setPanel(undefined) },
        new: { visible: isListing, caption: text('songs.new'), onPointerTap: editor.newSong },
        compose: { visible: !isListing },
        songs: { visible: isListing },
        packs_heading: { caption: text('compose.packs') },
        packs: { items: rowsOf(LISTS.packs, packs.map(packRow)) },
        packs_empty: { visible: !packs.length, caption: text('message.nopacks') },
        machine_heading: { caption: text('compose.machine') },
        machine_count: { caption: countOf(inMachine.length) },
        machine: { items: rowsOf(LISTS.machine, inMachine) },
        machine_empty: { visible: !inMachine.length, caption: text('compose.empty') },
        play: { visible: !isPlaying, caption: text('play'), disabled: isEmpty, onPointerTap: editor.play },
        play_icon: { visible: !isPlaying },
        stop: { visible: isPlaying, caption: text('stop'), onPointerTap: editor.stop },
        stop_icon: { visible: isPlaying },
        now: { caption: clock(editor.needle * 2) },
        length: { caption: text('compose.length', { time: clock(lengthInCells(composition.blocks, BARS) * 2) }) },
        status: { caption: status, crop: true },
        trash: { caption: text('trash'), disabled: isEmpty, onPointerTap: editor.clear },
        ruler: scrolledArt(RULER.height),
        grid: scrolledArt(GRID.rows * GRID.row),
        times: { added: times.map(column => ({ key: String(first + column), from: 'parts/time', bindings: { '': { caption: clock((first + column) * 2) } }, arrange: at((column * GRID.cell) + 4) })) },
        needles: (needle === undefined) ? HIDDEN : { visible: true, added: [ { key: 'needle', from: 'parts/needle', bindings: {}, arrange: at(needle * GRID.cell) } ] },
        blocks: { added: drawn.blocks.flatMap(blockItems) },
        timeline: editor.timeline,
        track: { onPointerDown: (event: PointerPress) => scrollTo(event.getLocalPosition(event.currentTarget).x - (lift / 2)) },
        lifts: {
            added: [ {
                key: 'lift',
                from: 'parts/lift',
                bindings: { '': { moved: { x: Math.round(first / lastFirst * (SCROLL.width - lift)), y: 0 }, onMoved: ({ x }: { x: number }) => scrollTo(x) } },
                arrange: at(0, 0, lift),
            } ],
        },
        songs_list: { items: rowsOf(LISTS.songs, [ ...projects ].reverse().map(songRow)) },
        songs_empty: { visible: !projects.length, caption: text('songs.empty') },
    };

    return (
        <Frame
            id="trax-editor-modern"
            variant="3"
            tintColor="#418db0"
            caption={text('title')}
            centered
            rememberPosition
            resizeDirection="none"
            onClose={editor.requestClose}
            layout={{ width: FRAME.width, height: FRAME.height }}
            contentLayout={CONTENT}
        >
            <TemplateWindow id="trax/windows/modern" bindings={bindings} />
            {(panel === 'name') && <Box layout={OVER}><ModernDialog name={song.name} onSave={editor.save} close={() => editor.setPanel(undefined)} /></Box>}
            {editor.dialog && <Box layout={OVER}><ModernDialog {...editor.dialog} close={editor.closeDialog} /></Box>}
        </Frame>
    );
};
