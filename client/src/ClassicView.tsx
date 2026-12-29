import { Box, Frame, TemplateWindow } from '@nitrodevco/client-module-sdk/theme';
import { useState } from 'react';

import { BARS, preview } from './audio.ts';
import { colorOf, tintOf } from './colors.ts';
import { blockAt, insertPack } from './composition.ts';
import { Dialog } from './Dialog.tsx';
import { type ButtonName, BUTTONS, CELLS, GRID, LIST, NEEDLE, RULER, SLOTS_SHOWN, TIMELINE, WINDOW } from './layout.ts';
import { NamePanel } from './NamePanel.tsx';
import { packOf, positionOf, sampleOf, SAMPLES_PER_PACK } from './packs.ts';
import { ProjectsPanel } from './ProjectsPanel.tsx';
import { type Binding, GHOST_ALPHA, HIDDEN, signOf } from './signs.ts';
import { clock, text } from './texts.ts';
import { columnOf, scrolled } from './timeline.ts';
import { TRACKS } from './track.ts';
import type { TraxEditor } from './useTraxEditor.ts';

export interface ClassicViewProps {
    editor: TraxEditor;
    switchView: () => void;
}

const OVER = { position: 'absolute', left: 0, top: 0, width: WINDOW.width, height: WINDOW.height } as const;

/** Habbo's own Trax machine. */
export const ClassicView = ({ editor, switchView }: ClassicViewProps) => {
    const { composition, packs, nameOf, held, first, maxCells, isPlaying, drawn, ghost, panel, dialog } = editor;
    const [ page, setPage ] = useState(0);
    const [ wantedSlots, setSlotPage ] = useState(0);
    const [ pressed, setPressed ] = useState<string>();
    const slotPages = Math.ceil(composition.slots.length / SLOTS_SHOWN);
    // A cartridge taken out can take the last page away.
    const slotPage = Math.min(wantedSlots, slotPages - 1);

    const insert = (pack: number) => {
        editor.insert(pack);
        setSlotPage(Math.floor(insertPack(composition, pack).slots.indexOf(pack) / SLOTS_SHOWN));
    };

    const actions: Record<ButtonName, { isOn: boolean; run: () => void }> = {
        play: { isOn: !isPlaying && (composition.blocks.length > 0), run: editor.play },
        stop: { isOn: isPlaying, run: editor.stop },
        save: { isOn: !editor.isWaiting && (composition.blocks.length > 0), run: () => editor.setPanel('name') },
        open: { isOn: true, run: () => editor.setPanel('songs') },
        trash: { isOn: composition.blocks.length > 0, run: editor.clear },
        left: { isOn: first > 0, run: () => editor.setFirst(scrolled(first, -1, CELLS, maxCells)) },
        right: { isOn: first < maxCells - CELLS, run: () => editor.setFirst(scrolled(first, 1, CELLS, maxCells)) },
    };

    const pressable = (name: string, run: () => void): Binding => ({
        onPointerDown: () => setPressed(name),
        onPointerUp: () => setPressed(undefined),
        onPointerOut: () => setPressed(undefined),
        onPointerTap: run,
    });

    const bindings: Record<string, Binding> = {
        title: { caption: text('title') },
        close_on: { visible: pressed !== 'close' },
        close_down: { visible: pressed === 'close' },
        close: pressable('close', editor.requestClose),
        message: { caption: editor.message },
        switch_text: { caption: text('view.modern') },
        switch: { onPointerTap: switchView },
    };

    const pages = Math.max(1, Math.ceil(packs.length / LIST.rows));

    const pager = (name: string, at: number, count: number, turn: (page: number) => void) => {
        bindings[name] = { caption: `${at + 1}/${count}` };

        for (const [ side, next ] of [ [ 'left', at - 1 ], [ 'right', at + 1 ] ] as const) {
            const isOn = (next >= 0) && (next < count);

            bindings[`${name}_${side}_on`] = { visible: isOn };
            bindings[`${name}_${side}_off`] = { visible: !isOn };
            bindings[`${name}_${side}`] = isOn ? { onPointerTap: () => turn(next) } : {};
        }
    };

    pager('page', page, pages, setPage);
    pager('slots', slotPage, slotPages, setSlotPage);
    bindings.slots_pager = { visible: slotPages > 1 };

    for (let row = 0; row < LIST.rows; row++) {
        const pack = packs[(page * LIST.rows) + row];

        bindings[`cartridge_${row}`] = { visible: !!pack };
        bindings[`label_${row}`] = pack ? { visible: true, color: tintOf(colorOf(pack.id)) } : HIDDEN;
        bindings[`name_${row}`] = { caption: pack ? nameOf(pack.id) : '' };
        bindings[`row_${row}`] = pack ? { onPointerTap: () => insert(pack.id) } : HIDDEN;
    }

    for (let shown = 0; shown < SLOTS_SHOWN; shown++) {
        const slot = (slotPage * SLOTS_SHOWN) + shown;
        const pack = composition.slots[slot] ?? null;

        bindings[`title_${shown}`] = (pack === null) ? { caption: '' } : { caption: nameOf(pack), color: colorOf(pack) };
        bindings[`slot_${shown}`] = (pack === null) ? HIDDEN : {
            tooltip: text('slot.remove'),
            onPointerTap: () => editor.takeOut(slot),
        };

        for (let position = 1; position <= SAMPLES_PER_PACK; position++) {
            const id = `${shown}_${position}`;
            const sample = (pack === null) ? 0 : sampleOf(pack, position);

            bindings[`sound_${id}`] = (pack === null) ? HIDDEN : { visible: true, color: tintOf(colorOf(pack)) };
            bindings[`sign_${id}`] = (pack === null) ? HIDDEN : signOf(position);
            bindings[`held_${id}`] = { visible: !!sample && (sample === held) };
            bindings[`pick_${id}`] = (pack === null) ? HIDDEN : {
                onPointerTap: () => editor.pick(sample),
                onPointerOver: () => void preview.playSample(sample),
                onPointerOut: preview.stopSample,
            };
        }
    }

    for (const name of Object.keys(BUTTONS) as ButtonName[]) {
        const { isOn, run } = actions[name];

        bindings[`${name}_on`] = { visible: isOn && (pressed !== name) };
        bindings[`${name}_down`] = { visible: isOn && (pressed === name) };
        bindings[`${name}_off`] = { visible: !isOn };
        bindings[name] = isOn ? { tooltip: text(name), ...pressable(name, run) } : { tooltip: text(name), onPointerDown: () => undefined };
    }

    for (let track = 0; track < TRACKS; track++) {
        for (let column = 0; column < CELLS; column++) {
            const id = `${track}_${column}`;
            const block = blockAt(drawn, track, first + column, BARS);
            const alpha = (block && (block === ghost)) ? GHOST_ALPHA : 1;
            const pack = block && packOf(block.sample);
            const color = tintOf((pack === undefined) ? 0 : colorOf(pack));

            bindings[`tile_${id}`] = block ? { visible: true, color, alpha } : HIDDEN;
            bindings[`mark_${id}`] = block ? { ...signOf(positionOf(block.sample)), alpha } : HIDDEN;

            if (column < CELLS - 1) bindings[`join_${id}`] = (block && (blockAt(drawn, track, first + column + 1, BARS) === block)) ? { visible: true, color, alpha } : HIDDEN;
        }
    }

    RULER.cells.forEach((column, index) => {
        const seconds = (first + column) * 2;

        bindings[`time_${index}`] = { caption: text('time', { time: clock(seconds) }) };
    });

    const needle = columnOf(editor.needle, first, CELLS);

    return (
        <Frame
            id="trax-editor"
            variant="none"
            centered
            rememberPosition
            resizeDirection="none"
            onClose={editor.requestClose}
            layout={{ width: WINDOW.width, height: WINDOW.height }}
        >
            {/* The art lets the pointer through: this takes the presses that drag the window. */}
            <Box layout={OVER} />
            <TemplateWindow id="trax/windows/editor" bindings={bindings} />
            {(needle !== undefined) && (
                <Box layout={{ position: 'absolute', left: NEEDLE.x + (needle * GRID.cell), top: NEEDLE.y, width: NEEDLE.width, height: NEEDLE.height }}>
                    <TemplateWindow id="trax/windows/needle" />
                </Box>
            )}
            {/* Over the needle: a box takes every press on it, even with no handler. */}
            <Box layout={{ position: 'absolute', left: TIMELINE.x, top: TIMELINE.y, width: TIMELINE.width, height: TIMELINE.height }}>
                <TemplateWindow id="trax/windows/timeline" bindings={{ timeline: editor.timeline }} />
            </Box>
            {(panel === 'songs') && (
                <Box layout={OVER}>
                    <ProjectsPanel
                        projects={editor.projects}
                        isWaiting={editor.isWaiting}
                        onOpen={editor.openSong}
                        onBurn={editor.burn}
                        onDelete={editor.deleteSong}
                        onNew={editor.newSong}
                        close={() => editor.setPanel(undefined)}
                    />
                </Box>
            )}
            {(panel === 'name') && <Box layout={OVER}><NamePanel name={editor.song.name} onSave={editor.save} close={() => editor.setPanel(undefined)} /></Box>}
            {dialog && <Box layout={OVER}><Dialog message={dialog.message} onYes={dialog.onYes} close={editor.closeDialog} /></Box>}
        </Frame>
    );
};
