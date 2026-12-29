import { attempt } from './storage.ts';

/** The unsaved song, as the editor would save it. */
export interface Copy {
    /** Its project, 0 for a new song. */
    id: number;
    name: string;
    slots: number[];
    track: string;
}

export interface Recovery {
    read: () => Copy | undefined;
    keep: (copy: Copy) => void;
    forget: () => void;
}

const isCopy = (value: unknown): value is Copy => {
    const copy = value as Partial<Copy> | null;

    return (typeof copy === 'object') && (typeof copy?.id === 'number') && (typeof copy.name === 'string') && (typeof copy.track === 'string')
        && Array.isArray(copy.slots) && copy.slots.every(slot => typeof slot === 'number');
};

/**
 * Keeps a player's unsaved song in the browser, for when the editor closes by itself: the player left
 * the room, or the page.
 */
export const createRecovery = (storage: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, playerId: number): Recovery => {
    const key = `trax.unsaved.${playerId}`;

    return {
        read: () => attempt(() => {
            const copy: unknown = JSON.parse(storage().getItem(key) ?? 'null');

            return isCopy(copy) ? copy : undefined;
        }),
        keep: copy => attempt(() => storage().setItem(key, JSON.stringify(copy))),
        forget: () => attempt(() => storage().removeItem(key)),
    };
};
