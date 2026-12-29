import { useApi } from '@nitrodevco/client-module-sdk';
import { useEffect, useReducer, useState } from 'react';

import { BARS, preview } from './audio.ts';
import { blockAt, type Composition, insertPack, place, removeAt, removePack, usesPack } from './composition.ts';
import { compositionOf, type EditorState, editorReducer, hasUnsavedWork, NEW_SONG } from './editor.ts';
import { BURN, BURNED, type Burned, DELETE, type Opened, PROJECTS, type Project, type Projects, REFUSED, type Refused, REPRICED, type Repriced, SAVE } from './messages.ts';
import { packOf } from './packs.ts';
import { type Copy, createRecovery } from './recovery.ts';
import { priceText, refusalText, text } from './texts.ts';
import { cellUnder, pressOn, type TimelineShape, viewFor } from './timeline.ts';
import { type Block, encodeTrack, lengthInCells } from './track.ts';
import { followVolume } from './volume.ts';

/** The part of Pixi's pointer event used here; the SDK leaves the event untyped. */
export interface PointerPress {
    buttons: number;
    currentTarget: unknown;
    getLocalPosition: (target: unknown) => { x: number; y: number };
}

/** What a question is about: a view may head it and word its yes accordingly. */
export type Subject = 'close' | 'discard' | 'trash' | 'slot' | 'burn' | 'delete';

export interface Asked {
    message: string;
    /** What yes does; without it the message only says something. */
    onYes?: () => void;
    about?: Subject;
}

const REFRESH_MS = 80;

const localOf = (event: PointerPress) => event.getLocalPosition(event.currentTarget);

/** The composition as the server and the unsaved copy take it. */
const written = ({ slots, blocks }: Composition) => ({ slots: slots.map(pack => pack ?? 0), track: encodeTrack(blocks, BARS) });

const startingFrom = ({ projects, copy }: { projects: readonly Project[]; copy: Copy | undefined }): EditorState => {
    const composition = copy && compositionOf(copy.slots, copy.track, BARS);

    if (!copy || !composition) return { ...NEW_SONG, projects };

    return { ...NEW_SONG, projects, composition, isChanged: true, song: { id: projects.some(project => project.id === copy.id) ? copy.id : 0, name: copy.name } };
};

/** The editor whatever it looks like: its song, its sound and what the player does, on a timeline of the given shape. */
export const useTraxEditor = (opened: Opened, close: () => void, shape: TimelineShape) => {
    const { itemId, maxCells, volume } = opened;
    const api = useApi();
    const [ recovery ] = useState(() => createRecovery(() => localStorage, api.state.get().user.id));
    const [ state, dispatch ] = useReducer(editorReducer, { projects: opened.projects, copy: recovery.read() }, startingFrom);
    const { composition, song, projects, isWaiting } = state;
    const isUnsaved = hasUnsavedWork(state);
    const packs = opened.packs.filter(pack => pack.owned);
    const [ price, setPrice ] = useState(opened.price);
    const [ held, setHeld ] = useState<number>();
    const [ wantedFirst, setFirst ] = useState(0);
    // Another view shows more cells, and so ends its scroll sooner.
    const first = Math.max(0, Math.min(wantedFirst, maxCells - shape.cells));
    const [ start, setStart ] = useState(0);
    const [ isPlaying, setPlaying ] = useState(false);
    const [ cell, setCell ] = useState<number>();
    const [ isDragging, setDragging ] = useState(false);
    /** The cell in view under the pointer. */
    const [ hovered, setHovered ] = useState<{ track: number; cell: number }>();
    const [ message, setMessage ] = useState(() => (isUnsaved ? text('message.recovered') : (packs.length ? '' : text('message.nopacks'))));
    const [ panel, setPanel ] = useState<'name' | 'songs'>();
    const [ dialog, setDialog ] = useState<Asked>();

    useEffect(() => () => preview.stop(), []);
    useEffect(() => followVolume(api.libs.stores.user, volume / 100, preview.setVolume), [ api, volume ]);

    useEffect(() => {
        if (isUnsaved) recovery.keep({ ...song, ...written(composition) });
        else recovery.forget();
    }, [ recovery, isUnsaved, song, composition ]);

    useEffect(() => {
        const stops = [
            api.messages.on(PROJECTS, (data) => {
                const answer = data as unknown as Projects;

                dispatch({ type: 'projects', ...answer });

                if (answer.savedId) setMessage(text('message.saved'));
            }),
            api.messages.on(BURNED, (data) => {
                dispatch({ type: 'answered' });
                setDialog({ message: text('message.burned', { name: (data as unknown as Burned).name }) });
            }),
            api.messages.on(REPRICED, (data) => {
                const next = (data as unknown as Repriced).price;

                dispatch({ type: 'answered' });
                setPrice(next);
                setDialog({ message: next.length ? text('message.repriced', { price: priceText(next) }) : text('message.repriced.free') });
            }),
            api.messages.on(REFUSED, (data) => {
                dispatch({ type: 'answered' });
                setDialog({ message: refusalText(data as unknown as Refused) });
            }),
        ];

        return () => stops.forEach(stop => stop());
    }, [ api ]);

    useEffect(() => {
        if (!isPlaying) return undefined;

        const timer = setInterval(() => {
            const now = preview.cell();

            setCell(now);

            if (now === undefined) setPlaying(false);
            else setFirst(old => viewFor(now, old, shape.cells, maxCells));
        }, REFRESH_MS);

        return () => clearInterval(timer);
    }, [ isPlaying, maxCells, shape ]);

    const setComposition = (next: Composition) => dispatch({ type: 'changed', composition: next });

    const ask = (about: Subject, message: string, onYes: () => void) => setDialog({ about, message, onYes });

    const stop = () => {
        preview.stop();
        setPlaying(false);
        setCell(undefined);
    };

    const play = async () => {
        setMessage('');
        setHeld(undefined);

        const { missing } = await preview.play(composition.blocks, (start < lengthInCells(composition.blocks, BARS)) ? start : 0);

        // Stopped, or the window closed, while the sounds loaded.
        if (preview.cell() === undefined) return;

        setPlaying(true);

        if (missing.length) setMessage(text('message.missing'));
    };

    const requestClose = () => {
        if (!isUnsaved) {
            close();

            return;
        }

        ask('close', text('confirm.close'), () => {
            recovery.forget();
            close();
        });
    };

    /** Puts another song on the timeline, once the player lets go of an unsaved one. */
    const replace = (put: () => void) => {
        const run = () => {
            stop();
            setStart(0);
            setFirst(0);
            setHeld(undefined);
            setMessage('');
            setPanel(undefined);
            put();
        };

        if (isUnsaved) ask('discard', text('confirm.discard'), run);
        else run();
    };

    const openSong = (project: Project) => {
        const saved = compositionOf(project.slots, project.track, BARS);

        if (saved) replace(() => dispatch({ type: 'opened', project, composition: saved }));
        else setDialog({ message: text('message.unreadable') });
    };

    const save = (name: string) => {
        dispatch({ type: 'sent', saving: true });
        api.messages.send(SAVE, { itemId, projectId: song.id, name, ...written(composition) });
    };

    const burn = ({ id, name }: Project) => {
        const question = price.length ? text('confirm.burn', { name, price: priceText(price) }) : text('confirm.burn.free', { name });

        ask('burn', ((id === song.id) && isUnsaved) ? `${question} ${text('confirm.burn.unsaved')}` : question, () => {
            dispatch({ type: 'sent' });
            api.messages.send(BURN, { itemId, projectId: id, price });
        });
    };

    const deleteSong = ({ id, name }: Project) => ask('delete', text('confirm.delete', { name }), () => {
        dispatch({ type: 'sent' });
        api.messages.send(DELETE, { itemId, projectId: id });
    });

    const pick = (sample: number) => {
        setMessage('');
        setHeld((sample === held) ? undefined : sample);
    };

    const insert = (pack: number) => {
        setMessage('');
        setComposition(insertPack(composition, pack));
    };

    const remove = (slot: number) => {
        if ((held !== undefined) && (packOf(held) === composition.slots[slot])) setHeld(undefined);

        if (usesPack(composition, slot)) stop();
        else preview.stopSample();

        setMessage('');
        setComposition(removePack(composition, slot));
    };

    const takeOut = (slot: number) => (usesPack(composition, slot) ? ask('slot', text('confirm.slot'), () => remove(slot)) : remove(slot));

    const clear = () => ask('trash', text('confirm.trash'), () => {
        stop();
        setComposition({ ...composition, blocks: [] });
    });

    const seek = (event: PointerPress) => {
        stop();
        setStart(cellUnder(shape, localOf(event).x, first, maxCells));
    };

    const hover = (event: PointerPress) => {
        const target = pressOn(shape, localOf(event), 0);
        const next = (target === 'needle') ? undefined : target;

        setHovered(old => (((old?.track === next?.track) && (old?.cell === next?.cell)) ? old : next));
    };

    const press = (event: PointerPress) => {
        const target = pressOn(shape, localOf(event), first);

        if (target === 'needle') {
            setDragging(true);
            setHovered(undefined);
            seek(event);

            return;
        }

        if (!target) return;

        if (held === undefined) {
            if (blockAt(composition, target.track, target.cell, BARS)) setComposition(removeAt(composition, target.track, target.cell, BARS));
            else if (shape.isSeekable) seek(event);

            return;
        }

        const next = place(composition, { track: target.track, start: target.cell, sample: held }, BARS, maxCells);

        setMessage((next === composition) ? text('message.nofit') : '');
        setComposition(next);
    };

    const nameOf = (id: number) => opened.packs.find(pack => pack.id === id)?.name || text('pack', { number: String(id) });

    // The held sample where a press would put it; where it does not fit, `place` changes nothing.
    const ghost: Block | undefined = ((held !== undefined) && hovered) ? { track: hovered.track, start: first + hovered.cell, sample: held } : undefined;

    return {
        maxCells,
        packs,
        nameOf,
        composition,
        song,
        projects,
        isWaiting,
        held,
        pick,
        insert,
        takeOut,
        clear,
        first,
        setFirst,
        /** The needle's cell, playing or not. */
        needle: cell ?? start,
        isPlaying,
        play: () => void play(),
        stop,
        message,
        panel,
        setPanel,
        dialog,
        closeDialog: () => setDialog(undefined),
        save,
        burn,
        openSong,
        deleteSong,
        newSong: () => replace(() => dispatch({ type: 'new' })),
        requestClose,
        ghost,
        /** The blocks to draw, the held sample's among them. */
        drawn: ghost ? place(composition, ghost, BARS, maxCells) : composition,
        timeline: {
            onPointerDown: press,
            onPointerMove: (event: PointerPress) => {
                if (!isDragging) {
                    hover(event);

                    return;
                }

                if (event.buttons) seek(event);
                else setDragging(false);
            },
            onPointerUp: () => setDragging(false),
            onPointerOut: () => setHovered(undefined),
        },
    };
};

export type TraxEditor = ReturnType<typeof useTraxEditor>;
