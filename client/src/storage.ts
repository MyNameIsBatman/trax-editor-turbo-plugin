/** A browser that refuses storage, even to name it, only keeps nothing. */
export const attempt = <T>(run: () => T): T | undefined => {
    try {
        return run();
    } catch {
        return undefined;
    }
};
