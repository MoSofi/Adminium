// SPDX-License-Identifier: MIT
/**
 * A PIN door: what an add-on may say of it, and what it is refused. The
 * tablet hangs on a wall, so each refusal here is one thing a stranger in
 * front of it does not get to see or do.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, PIN_DOORS_FLOOR, pinDoorTables, pinWritten, validateManifest, WORD_FLOORS } from '../src/index.js';
import { CLOCK_DOOR, rota, type Doc } from './pin-door-fixture.js';

const said = (doc: Doc): string => {
  const result = validateManifest(doc);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};
const changed = (change: (door: Doc, doc: Doc) => void): string => said(rota((doc) => change(doc['pinDoors'][0], doc)));
const column = (doc: Doc, table: string, ref: string): Doc => doc['requiredSchema'].tables.find((one: Doc) => one['ref'] === table).columns.find((one: Doc) => one['ref'] === ref);

describe('a PIN door', () => {
  it('is an add-on’s word, from its own release', () => {
    expect(said(rota())).toBe('');
    expect(installFloorWords(rota()).map((one) => one.word)).toContain('pinDoors');
    expect(WORD_FLOORS['pinDoors']).toBe(PIN_DOORS_FLOOR);
    expect(changed((_, doc) => (doc['compatibility'].minAdminiumVersion = '0.4.16'))).toContain(`"pinDoors" is read by Adminium ${PIN_DOORS_FLOOR} and later`);
    expect(pinDoorTables(CLOCK_DOOR as never)).toEqual(['members', 'places', 'taps', 'shifts']);
    expect(pinWritten(CLOCK_DOOR as never).find((one) => one.as === 'channel')).toEqual({ as: 'channel', column: 'via' });
  });

  it('has one or two doors, one to six acts and at most four lines about somebody', () => {
    expect(changed((_, doc) => doc['pinDoors'].push(structuredClone(CLOCK_DOOR)))).toContain('"clock" is declared twice');
    expect(changed((_, doc) => doc['pinDoors'].push({ ...structuredClone(CLOCK_DOOR), id: 'b' }, { ...structuredClone(CLOCK_DOOR), id: 'c' }))).not.toBe('');
    expect(changed((door) => (door['acts'] = []))).not.toBe('');
    expect(changed((door) => door['acts'].push({ ...door['acts'][0], id: 'six' }))).toBe('');
    expect(changed((door) => door['acts'].push({ ...door['acts'][0], id: 'six' }, { ...door['acts'][0], id: 'seven' }))).not.toBe('');
    expect(changed((door) => door['acts'].push(structuredClone(door['acts'][0])))).toContain('"in" is declared twice');
    expect(changed((door) => door['shows'].push(...structuredClone(door['shows'])))).not.toBe('');
  });

  it('never shows a secret, a code or personal data on the wall', () => {
    expect(changed((door) => (door['shows'][0].column = 'mail'))).toContain('"members.mail" is personal data, and a shared tablet never shows one');
    expect(changed((door, doc) => ((column(doc, 'members', 'mail')['rules'] = { secret: true }), (door['shows'][0].column = 'mail')))).toContain('"members.mail" is a secret');
    expect(changed((door) => (door['shows'][0].column = 'user_id'))).toContain('is a member of staff');
    expect(changed((door) => (door['shows'][0].column = 'person_id'))).toContain('is a link to another row');
    expect(changed((door) => (door['shows'][0].column = 'nowhere'))).toContain('"members.nowhere" is not a column');
    expect(changed((door) => (door['shows'][2].more[1].column = 'mail'))).toContain('"members.mail" is personal data, and a shared tablet never shows one');
    expect(changed((door) => (door['shows'][0].as = 'minutes'))).toContain('is not a whole number of minutes');
    expect(changed((door, doc) => ((column(doc, 'shifts', 'job')['rules'] = { personal: true }), door))).toContain('"shifts.job" is personal data');
    expect(changed((door, doc) => ((column(doc, 'members', 'short_name')['rules'] = { secret: true }), door))).toContain('is not a text a tablet may show');
  });

  it('reaches no table that is kept from others', () => {
    expect(changed((_, doc) => (doc['requiredSchema'].tables.find((one: Doc) => one['ref'] === 'shifts').readLog = { why: 'health' }))).not.toBe('');
    const table = (doc: Doc, ref: string): Doc => doc['requiredSchema'].tables.find((one: Doc) => one['ref'] === ref);
    for (const ref of ['members', 'places', 'shifts']) expect(changed((_, doc) => (table(doc, ref)['access'] = 'named'))).toContain(`"${ref}" is read only by a role that names it: a shared tablet never reaches it`);
    // It only makes rows of this one, and shows none.
    expect(changed((_, doc) => (table(doc, 'taps')['access'] = 'named'))).toBe('');
    expect(changed((door, doc) => ((table(doc, 'taps')['access'] = 'named'), (door['next'].table = 'taps')))).toContain('"taps" is read only by a role that names it');
    expect(changed((door) => (door['people'].table = 'staff'))).toContain('"staff" is not one of this add-on\'s tables');
  });

  it('makes one row, and never one of who may stand there', () => {
    expect(changed((door) => (door['acts'][0].create = { table: 'members', set: {} }))).toContain('"members" says who may stand at the tablet');
    expect(changed((door) => (door['acts'][0].create.set = { kind: 'nap' }))).toContain('"nap" is no value of "taps.kind"');
    expect(changed((door) => (door['acts'][0].create.set = {}))).toContain('nothing fills "taps.kind"');
    expect(changed((door) => (door['acts'][0].create.set.member_id = 7))).toContain('"taps.member_id" is not a yes or no');
    expect(changed((door) => (door['acts'][0].create.set.device = 'kitchen'))).toContain('"taps.device" is filled by "writes", and an act cannot say otherwise');
    expect(changed((door) => (door['acts'][0].update = { table: 'taps' }))).not.toBe('');
  });

  it('sorts its acts and always offers one', () => {
    expect(changed((door) => (door['acts'][0].first.in = ['asleep']))).toContain('"asleep" is not one of "members.clock_state"\'s values');
    expect(changed((door) => (door['acts'] = [door['acts'][4]]))).toContain('at least one act is offered at any time');
    expect(changed((door) => (door['acts'][4].only.column = 'active'))).toContain('is not a moment that may be empty');
    expect(changed((door) => (door['sortedUntil'] = 'changed_day'))).toContain('"members.changed_day" is not a moment');
  });

  it('writes who, when and where itself, and a press sent twice once', () => {
    expect(changed((_, doc) => delete column(doc, 'taps', 'client_key')['unique'])).toContain('"taps.client_key" is not unique');
    expect(changed((_, doc) => (column(doc, 'taps', 'client_key')['maxLength'] = 40))).toContain('is not a text of 64 characters');
    expect(changed((_, doc) => (column(doc, 'taps', 'doubt')['enum'] = ['ahead', 'clock']))).toContain('has no value "before-seen"');
    expect(changed((door) => (door['writes'].channel.is = 'fax'))).toContain('"fax" is not one of "taps.via"\'s values');
    expect(changed((door) => (door['writes'].saidOn = 'said_prev'))).toContain('each column of "writes" is one of its own');
    expect(changed((door) => (door['writes'].row = 'device'))).toContain('is not a link to "members"');
    expect(changed((door) => delete door['writes'].doubt)).not.toBe('');
  });

  it('is kept by somebody signed in, at a place of its own', () => {
    expect(changed((door) => (door['keepers'].user = 'short_name'))).toContain('a keeper is somebody signed in');
    expect(changed((door) => (door['keepers'].while = 'clock_state'))).toContain('"members.clock_state" is not a yes or no');
    expect(changed((door) => (door['people'].place = 'person_id'))).toContain('is not a link to "places"');
    expect(changed((door) => (door['people'].where = [{ column: 'active', eq: 'yes' }]))).toContain('"yes" is no value of "members.active"');
  });

  it('is turned by the owner’s settings', () => {
    expect(changed((_, doc) => delete doc['addOn'].settingsTable)).toContain('the add-on has no settings table');
    expect(changed((door) => delete door['people'].number)).toContain('without names everybody types their number');
    expect(changed((door) => delete door['people'].here)).toContain('say when somebody is there');
    expect(changed((door) => (door['settings'].on = 'digits'))).toContain('"settings.digits" is not a yes or no');
    expect(changed((door) => delete door['settings'])).toBe('');
  });
});
