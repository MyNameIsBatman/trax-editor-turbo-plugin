/** What the editor and the server say to each other, by name: the fields are server/TraxMessages.cs's. */
export const OPEN = 'trax.open';
export const SAVE = 'trax.save';
export const DELETE = 'trax.delete';
export const BURN = 'trax.burn';
export const EDITING = 'trax.editing';

export const USED = 'trax.used';
export const OPENED = 'trax.opened';
export const PROJECTS = 'trax.projects';
export const BURNED = 'trax.burned';
export const REPRICED = 'trax.repriced';
export const REFUSED = 'trax.refused';

/** The refusal of a player short of a currency: its detail is the currency's name. */
export const NOT_ENOUGH = 'not_enough';

/** A part of a price: a disk takes them all, and is free with none. */
export interface Cost {
    currency: string;
    amount: number;
}

export interface Pack {
    id: number;
    name: string;
    owned: boolean;
}

export interface Project {
    id: number;
    name: string;
    /** 0 for an empty one. */
    slots: number[];
    track: string;
    lengthSeconds: number;
    /** Staff silenced a song burned from it: it makes no disks meanwhile. */
    blocked: boolean;
}

export interface Used {
    itemId: number;
}

export interface Opened {
    itemId: number;
    packs: Pack[];
    /** 0 to 100. */
    volume: number;
    maxCells: number;
    price: Cost[];
    projects: Project[];
}

export interface Projects {
    /** 0 after a delete. */
    savedId: number;
    projects: Project[];
}

export interface Burned {
    projectId: number;
    name: string;
}

/** No disk was burned: the price is no longer the one confirmed, but this. */
export interface Repriced {
    price: Cost[];
}

export interface Refused {
    reason: string;
    detail: string;
}
