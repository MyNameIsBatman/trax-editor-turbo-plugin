import { type Composition, EMPTY, SLOTS } from './composition.ts';
import type { Project } from './messages.ts';
import { packOf, PACKS } from './packs.ts';
import { type Bars, decodeTrack } from './track.ts';

export interface EditorState {
    composition: Composition;
    /** The project the song is saved in; id 0 before the first save. */
    song: { id: number; name: string };
    isChanged: boolean;
    projects: readonly Project[];
    /** A request the server has not answered: it takes one at a time. */
    isWaiting: boolean;
    /** What was sent to be saved, while its song is the open one: a change made since is not in it. */
    saving?: Composition;
}

export type EditorAction
    = | { type: 'changed'; composition: Composition }
        | { type: 'opened'; project: Project; composition: Composition }
        | { type: 'new' }
        | { type: 'sent'; saving?: boolean }
        | { type: 'projects'; savedId: number; projects: readonly Project[] }
        | { type: 'answered' };

export const NEW_SONG: EditorState = { composition: EMPTY, song: { id: 0, name: '' }, isChanged: false, projects: [], isWaiting: false };

export const editorReducer = (state: EditorState, action: EditorAction): EditorState => {
    switch (action.type) {
        case 'changed':
            return (action.composition === state.composition) ? state : { ...state, composition: action.composition, isChanged: true };
        case 'opened':
            return { ...state, composition: action.composition, song: { id: action.project.id, name: action.project.name }, isChanged: false, saving: undefined };
        case 'new':
            return { ...NEW_SONG, projects: state.projects, isWaiting: state.isWaiting };
        case 'sent':
            return { ...state, isWaiting: true, saving: action.saving ? state.composition : undefined };
        case 'answered':
            return { ...state, isWaiting: false, saving: undefined };
        case 'projects': {
            const next = { ...state, projects: action.projects, isWaiting: false, saving: undefined };
            const saved = action.projects.find(project => project.id === action.savedId);

            if (saved && state.saving) return { ...next, song: { id: saved.id, name: saved.name }, isChanged: state.composition !== state.saving };

            const isGone = !!state.song.id && !action.projects.some(project => project.id === state.song.id);

            return isGone ? { ...next, song: { ...state.song, id: 0 }, isChanged: true } : next;
        }
    }
};

/** Whether leaving would lose something: a new song without a sound is nothing. */
export const hasUnsavedWork = ({ composition, song, isChanged }: EditorState): boolean => isChanged && (!!song.id || (composition.blocks.length > 0));

/** A saved song on the timeline; `undefined` for one this editor cannot have written. */
export const compositionOf = (slots: readonly number[], track: string, bars: Bars): Composition | undefined => {
    const packs = slots.filter(pack => pack !== 0);
    const blocks = decodeTrack(track, bars);

    if ((slots.length < SLOTS) || (new Set(packs).size !== packs.length) || !packs.every(pack => PACKS.includes(pack))) return undefined;

    return blocks?.every(block => packs.includes(packOf(block.sample)!)) ? { slots: slots.map(pack => pack || null), blocks } : undefined;
};
