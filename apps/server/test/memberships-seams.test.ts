// SPDX-License-Identifier: MIT
/**
 * What the rest of the server asks of memberships and of people: whether a
 * person is a minor now, in three answers, and what it is told when a
 * membership stops giving what it gives.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { withdraw } from '../src/memberships/actions.js';
import { MEMBERSHIPS_CHANGED_JOB, createMembershipChanges, type MembershipChange } from '../src/memberships/changes.js';
import { cancelNow, pauseMembership, resumeMembership } from '../src/memberships/staff.js';
import { ageOn, buyerRefusal, minorNow } from '../src/public-api/minors.js';
import { createJobRegistry } from '../src/jobs/registry.js';
import { META_ENGINES } from './meta-dialects.js';
import { addInterval, makeWorld, type World } from './memberships-world.helpers.js';

const T0 = Date.UTC(2027, 0, 10, 9);
const AT_ONCE = { version: '1', acceptedAt: T0, earlyStart: true };

describe('a minor, now', () => {
  const spec = { born: 'born_on', age: 18 };
  const at = (iso: string, timezone = 'UTC') => ({ now: Date.parse(iso), timezone });
  it('counts whole years on the business’s own day', () => {
    expect(ageOn('2009-03-14', '2027-03-13')).toBe(17);
    expect(ageOn('2009-03-14', '2027-03-14')).toBe(18);
    // Born on 29 February: the birthday is 1 March in a year without one.
    expect(ageOn('2008-02-29', '2026-02-28')).toBe(17);
    expect(ageOn('2008-02-29', '2026-03-01')).toBe(18);
    expect(ageOn('2008-02-29', '2028-02-29')).toBe(20);
    expect(minorNow(spec, { born_on: '2009-03-14' }, at('2027-03-13T22:30:00Z'))).toBe('minor');
    // Half past eleven at night in UTC is their birthday already in Berlin.
    expect(minorNow(spec, { born_on: '2009-03-14' }, at('2027-03-13T23:30:00Z', 'Europe/Berlin'))).toBe('of-age');
    expect(minorNow(spec, { born_on: new Date('2009-03-14T00:00:00Z') }, at('2027-03-14T09:00:00Z'))).toBe('of-age');
  });
  it('never takes a date nobody gave for an adult’s, and says so apart from a minor', () => {
    for (const born_on of [null, undefined, '', 'soon', '2027-13-40', '2030-01-01']) expect(minorNow(spec, { born_on }, at('2027-03-14T09:00:00Z')), String(born_on)).toBe('unknown');
    expect(minorNow(spec, null, at('2027-03-14T09:00:00Z'))).toBe('unknown');
    expect(buyerRefusal('unknown')).toMatchObject({ reason: 'age-unknown' });
    expect(buyerRefusal('minor')).toMatchObject({ reason: 'minor' });
    expect(buyerRefusal('of-age')).toBeNull();
  });
  it('reads a yes or no as one of two', () => {
    for (const yes of [true, 1, '1', 't']) expect(minorNow('minor', { minor: yes }, at('2027-03-14T09:00:00Z'))).toBe('minor');
    for (const no of [false, 0, null, undefined]) expect(minorNow('minor', { minor: no }, at('2027-03-14T09:00:00Z'))).toBe('of-age');
    expect(minorNow('minor', null, at('2027-03-14T09:00:00Z'))).toBe('minor');
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`what is told of a membership [${engine.name}]`, () => {
    let w: World;
    afterEach(async () => {
      await w.close();
    });

    it('is its end, a withdrawal said apart, and a pause booked: each once, and never a failed charge', async () => {
      w = await makeWorld(engine, { at: T0 });
      const refund = async () => true;
      const first = await w.joined({ legal: AT_ONCE });
      await withdraw({ ...w.deps(), refund }, w.mapping, first);
      expect(w.told).toEqual([{ membershipId: first.id, connectionId: w.connectionId, appKey: 'studio', membersTable: 'memberships', memberKey: first.memberKey, personKey: '1', mode: 'test', what: 'ended', withdrawn: true, from: T0, until: null }]);
      const second = await w.joined({ legal: AT_ONCE });
      const through = addInterval(T0, 'month', 1);
      expect(await pauseMembership(w.deps(), w.mapping, second)).toEqual({ ok: true });
      expect(w.told.slice(1)).toEqual([expect.objectContaining({ membershipId: second.id, what: 'pause', from: through })]);
      // Taken back, then nothing more until it is ended by staff.
      expect(await resumeMembership(w.deps(), w.mapping, await w.get(second.id), w.plan())).toEqual({ ok: true });
      w.backend.setCard(second.subscriptionRef!, 'fails');
      w.clock.now = through + 60_000;
      const { settleMembership } = await import('../src/memberships/settle.js');
      await settleMembership(w.deps(), second.id);
      expect((await w.get(second.id)).status).toBe('past_due');
      await w.run();
      expect(w.told).toHaveLength(2);
      await cancelNow({ ...w.deps(), refund }, w.mapping, await w.get(second.id), null);
      await w.run();
      expect(w.told.slice(2)).toEqual([expect.objectContaining({ membershipId: second.id, what: 'ended', withdrawn: false, from: w.clock.now })]);
    });

    it('is told by the next hourly run when the server stopped before it could', async () => {
      w = await makeWorld(engine, { at: T0 });
      const one = await w.joined({ legal: AT_ONCE });
      await w.repo().move(one.id, one.version, { status: 'ended' }, T0);
      expect(w.told).toEqual([]);
      await w.run();
      await w.run();
      expect(w.told.map((change) => [change.what, change.withdrawn])).toEqual([['ended', false]]);
    });

    it('reaches every listener through its job, and queues nothing while nobody listens', async () => {
      w = await makeWorld(engine, { at: T0 });
      const queued: { kind: string; payload: Record<string, unknown> }[] = [];
      const registry = createJobRegistry();
      const changes = createMembershipChanges({ meta: w.meta, enqueue: async (input) => void queued.push(input), registry });
      const one = await w.joined({ legal: AT_ONCE });
      const ended = (await w.repo().move(one.id, one.version, { status: 'ended' }, T0))!;
      expect(await changes.tell(ended)).toBe(false);
      const heard: MembershipChange[] = [];
      changes.on(async (change) => void heard.push(change));
      expect(await changes.tell(ended)).toBe(true);
      expect(await changes.tell(ended)).toBe(false);
      expect(queued.map((job) => job.kind)).toEqual([MEMBERSHIPS_CHANGED_JOB]);
      expect(registry.has(MEMBERSHIPS_CHANGED_JOB)).toBe(true);
    });
  });
}
