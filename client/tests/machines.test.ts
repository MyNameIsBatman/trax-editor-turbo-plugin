import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isSoundMachine } from '../src/machines.ts';

test('every sound machine opens the editor, and nothing else does', () => {
    for (const type of [ 'sound_machine', 'sound_machine*3', 'sound_machine_pro', 'nouvelle_trax', 'ads_idol_trax', 'traxgold', 'traxsilver', 'traxbronze' ]) assert.equal(isSoundMachine(type), true, type);
    for (const type of [ 'jukebox*1', 'sound_set_1', 'sound_machine_poster', 'song_disk', '' ]) assert.equal(isSoundMachine(type), false, type);
});
