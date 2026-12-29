interface UserStore {
    getState: () => { traxVolume?: number };
    subscribe: (listener: (state: { traxVolume?: number }) => void) => () => void;
}

/**
 * Hands `set` the player's music volume, 0 to 1, now and as they move its slider. Only the client's
 * own user store has it live, and the SDK promises nothing about that store: without it, `opened` stays.
 */
export const followVolume = (store: unknown, opened: number, set: (volume: number) => void): (() => void) | undefined => {
    const user = store as UserStore | undefined;
    const apply = (state?: { traxVolume?: number }) => set(state?.traxVolume ?? opened);

    apply(user?.getState());

    return user?.subscribe(apply);
};
