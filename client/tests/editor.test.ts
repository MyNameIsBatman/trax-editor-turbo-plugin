import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type Composition, EMPTY } from '../src/composition.ts';
import { compositionOf, type EditorState, editorReducer, hasUnsavedWork, NEW_SONG } from '../src/editor.ts';
import type { Project } from '../src/messages.ts';

const BARS = { 1: 1, 4: 4, 10: 2 };
const SONG: Composition = { slots: [ 1, null, null, null ], blocks: [ { track: 0, start: 0, sample: 4 } ] };
const LONGER: Composition = { ...SONG, blocks: [ ...SONG.blocks, { track: 0, start: 4, sample: 1 } ] };
const project = (id: number, more: Partial<Project> = {}): Project => ({ id, name: `Song ${id}`, slots: [ 1, 0, 0, 0 ], track: '1:4,4:2:0,4:3:0,4:4:0,4:', lengthSeconds: 8, blocked: false, ...more });
const composing = (composition: Composition): EditorState => editorReducer(NEW_SONG, { type: 'changed', composition });

test('a change is unsaved until the server has the same song', () => {
    const changed = composing(SONG);

    assert.equal(hasUnsavedWork(NEW_SONG), false);
    assert.equal(hasUnsavedWork(changed), true);

    const saving = editorReducer(changed, { type: 'sent', saving: true });

    assert.equal(saving.isWaiting, true);
    assert.equal(hasUnsavedWork(saving), true);

    const saved = editorReducer(saving, { type: 'projects', savedId: 5, projects: [ project(5) ] });

    assert.equal(hasUnsavedWork(saved), false);
    assert.equal(saved.isWaiting, false);
    assert.deepEqual(saved.song, { id: 5, name: 'Song 5' });
});

test('a change made while the song is being saved stays unsaved', () => {
    const saving = editorReducer(composing(SONG), { type: 'sent', saving: true });
    const changed = editorReducer(saving, { type: 'changed', composition: LONGER });
    const saved = editorReducer(changed, { type: 'projects', savedId: 5, projects: [ project(5) ] });

    assert.equal(hasUnsavedWork(saved), true);
    assert.equal(saved.song.id, 5);
    assert.equal(saved.composition, LONGER);
});

test('a refusal keeps the song, unsaved', () => {
    const refused = editorReducer(editorReducer(composing(SONG), { type: 'sent', saving: true }), { type: 'answered' });

    assert.equal(refused.composition, SONG);
    assert.equal(refused.isWaiting, false);
    assert.equal(hasUnsavedWork(refused), true);
});

test('changing nothing, or only putting a cartridge in a new song, leaves nothing to lose', () => {
    assert.equal(editorReducer(NEW_SONG, { type: 'changed', composition: EMPTY }), NEW_SONG);
    assert.equal(hasUnsavedWork(composing({ ...EMPTY, slots: [ 1, null, null, null ] })), false);
});

test('clearing a saved song is a change to save', () => {
    const opened = editorReducer(NEW_SONG, { type: 'opened', project: project(5), composition: SONG });

    assert.equal(hasUnsavedWork(opened), false);
    assert.equal(hasUnsavedWork(editorReducer(opened, { type: 'changed', composition: { ...SONG, blocks: [] } })), true);
});

test('deleting the open song leaves it on the timeline as a new one', () => {
    const opened = editorReducer(NEW_SONG, { type: 'opened', project: project(5), composition: SONG });
    const deleted = editorReducer(opened, { type: 'projects', savedId: 0, projects: [] });

    assert.deepEqual(deleted.song, { id: 0, name: 'Song 5' });
    assert.equal(deleted.composition, SONG);
    assert.equal(hasUnsavedWork(deleted), true);
});

test('deleting another song changes only the list', () => {
    const opened = editorReducer(NEW_SONG, { type: 'opened', project: project(5), composition: SONG });
    const deleted = editorReducer(opened, { type: 'projects', savedId: 0, projects: [ project(5) ] });

    assert.equal(deleted.song.id, 5);
    assert.equal(hasUnsavedWork(deleted), false);
});

test('a song reads back as it was saved, and one that does not fit its cartridges does not', () => {
    assert.deepEqual(compositionOf([ 1, 0, 0, 0 ], '1:4,4:2:0,4:3:0,4:4:0,4:', BARS), SONG);
    assert.equal(compositionOf([ 2, 0, 0, 0 ], '1:4,4:2:0,4:3:0,4:4:0,4:', BARS), undefined);
    assert.equal(compositionOf([ 1, 1, 0, 0 ], '1:4,4:', BARS), undefined);
    assert.equal(compositionOf([ 1, 0, 0 ], '1:4,4:', BARS), undefined);
    assert.deepEqual(compositionOf([ 2, 3, 5, 6, 0, 1 ], '1:4,4:', BARS)?.slots, [ 2, 3, 5, 6, null, 1 ]);
    assert.equal(compositionOf([ 999, 0, 0, 0 ], '1:0,1:', BARS), undefined);
    assert.equal(compositionOf([ 1, 0, 0, 0 ], 'nonsense', BARS), undefined);
});

test('a song saved after another took its place stays its own', () => {
    const saving = editorReducer(composing(SONG), { type: 'sent', saving: true });
    const opened = editorReducer(saving, { type: 'opened', project: project(5), composition: LONGER });
    const saved = editorReducer(opened, { type: 'projects', savedId: 6, projects: [ project(5), project(6) ] });

    assert.deepEqual(saved.song, { id: 5, name: 'Song 5' });
    assert.equal(saved.composition, LONGER);
    assert.equal(hasUnsavedWork(saved), false);

    const fresh = editorReducer(saving, { type: 'new' });

    assert.equal(fresh.isWaiting, true);
    assert.equal(editorReducer(fresh, { type: 'projects', savedId: 6, projects: [ project(6) ] }).song.id, 0);
});
