import { attempt } from './storage.ts';

/** How the editor looks: Habbo's own machine, or a window like the client's newer ones. */
export type View = 'classic' | 'modern';

export interface ViewChoice {
    read: () => View;
    keep: (view: View) => void;
}

/** The look a player chose, kept in the browser. */
export const createViewChoice = (storage: () => Pick<Storage, 'getItem' | 'setItem'>, playerId: number): ViewChoice => {
    const key = `trax.view.${playerId}`;

    return {
        read: () => ((attempt(() => storage().getItem(key)) === 'modern') ? 'modern' : 'classic'),
        keep: view => attempt(() => storage().setItem(key, view)),
    };
};
