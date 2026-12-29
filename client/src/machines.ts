/** The furni whose editor this is, by class name; a colour follows as `*<n>`. */
const MACHINES = new Set([ 'sound_machine', 'sound_machine_pro', 'nouvelle_trax', 'ads_idol_trax', 'traxgold', 'traxsilver', 'traxbronze' ]);

export const isSoundMachine = (type: string): boolean => MACHINES.has(type.split('*')[0]);
