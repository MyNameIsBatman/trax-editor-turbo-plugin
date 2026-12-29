/** Cartridges 1 to 72 are numbered one after another; the two later ones have numbers of their own. */
const CONSECUTIVE = 72;
const LATER: Readonly<Record<number, number>> = { 80: 737, 81: 746 };

export const SAMPLES_PER_PACK = 9;

/** The cartridges that have samples: the furni `sound_set_<n>`. */
export const PACKS: readonly number[] = [ ...Array.from({ length: CONSECUTIVE }, (_, index) => index + 1), ...Object.keys(LATER).map(Number) ];

const firstOf = (pack: number): number | undefined => (((pack >= 1) && (pack <= CONSECUTIVE)) ? ((pack - 1) * SAMPLES_PER_PACK) + 1 : LATER[pack]);

/** The sample at `position` (1 to 9) of a cartridge; 0 when there is none. */
export const sampleOf = (pack: number, position: number): number => {
    const first = firstOf(pack);

    return (first && (position >= 1) && (position <= SAMPLES_PER_PACK)) ? first + position - 1 : 0;
};

export const packOf = (sample: number): number | undefined => PACKS.find((pack) => {
    const first = firstOf(pack)!;

    return (sample >= first) && (sample < first + SAMPLES_PER_PACK);
});

/** 1 to 9. */
export const positionOf = (sample: number): number => sample - firstOf(packOf(sample)!)! + 1;
