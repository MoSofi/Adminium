// SPDX-License-Identifier: MIT
/**
 * A PIN DOOR FOR STAFF: its tablets, the start codes, and the presses
 * somebody has to look at.
 *
 *   GET    /api/v1/pin-devices            the tablets of the places this person looks after
 *   POST   /api/v1/pin-devices            a pairing code for a new one, for ten minutes
 *   DELETE /api/v1/pin-devices/:id        ends one: it opens nothing from now on
 *   POST   /api/v1/pin-devices/:id/fine   "It is fine again": what it held is judged
 *   GET    /api/v1/pin-codes              who has a PIN, who is locked
 *   POST   /api/v1/pin-codes/:who/reset   a new start code for a person, for a day
 *   GET    /api/v1/pin-codes/mine         whether I have a PIN
 *   POST   /api/v1/pin-codes/mine         my own PIN
 *   GET    /api/v1/pin-noted              the presses that wait
 *   POST   /api/v1/pin-noted/:id/settle   counts one, or closes it
 *   POST   /api/v1/pin-noted/close        "None of these count": what a tablet handed in between two moments
 *
 * A place is looked after by the people the add-on names for it, and by
 * whoever may change that place's row. Nobody else, a lead of another place
 * included, sees or changes anything here, and what is not theirs answers as
 * if it were not there. Only somebody signed in: an API key names nobody who
 * could be told apart later.
 *
 * A pairing code and a start code are shown once, to whoever made them, and
 * stand in no log. Each is an audit entry, as is every press counted by hand.
 */
import { PIN_DOUBTS } from '@adminium/manifest';
import { usersRepo, type MetaDb, type PinDevice, type PinNoted } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited } from '../../audit/coverage.js';
import { rowLimitContextOf } from '../../crud/row-limit-context.js';
import { fetchVisible } from '../../crud/row-limit.js';
import { ConflictError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { pkOfRowKey } from '../../payments/payables.js';
import type { PinDoorService } from '../../pin/door.js';
import { pinDoorsNamed, type LivePinDoor, type PinDoorsDeps } from '../../pin/doors.js';
import { pinKeepers } from '../../pin/keepers.js';
import { actOf } from '../../pin/people.js';
import { offeredLanguages } from '../../i18n/public-words.js';

const doorQuery = z.object({ addOn: z.string().min(1).max(80), door: z.string().min(1).max(40), connection: z.string().min(1).max(64).optional() }).strict();
const placeQuery = doorQuery.extend({ place: z.string().min(1).max(200).optional() }).strict();
const idParams = z.object({ id: z.string().min(1).max(64) });
const whoParams = z.object({ who: z.string().min(1).max(200) });

const placeOut = z.object({ key: z.string(), name: z.string() });
const deviceOut = z.object({
  id: z.string(),
  label: z.string(),
  place: z.string(),
  language: z.string().nullable(),
  /** `waiting`: its pairing code was not typed yet. `alike`: it says no more whether a PIN was right. */
  state: z.enum(['waiting', 'on', 'alike']),
  pairedAt: z.string().nullable(),
  lastSeenAt: z.string().nullable(),
  alikeAt: z.string().nullable(),
});
const devicesReply = z.object({ data: z.object({ places: z.array(placeOut), devices: z.array(deviceOut) }) });
const newDeviceBody = doorQuery.extend({ label: z.string().trim().min(1).max(64), place: z.string().min(1).max(200), language: z.string().max(35).optional() }).strict();
const newDeviceReply = z.object({ data: z.object({ id: z.string(), code: z.string(), until: z.string() }) });
const endedReply = z.object({ data: z.object({ ended: z.boolean() }) });
const fineReply = z.object({ data: z.object({ counted: z.number(), left: z.number() }) });
const codeOut = z.object({
  /** The person's row at that place. */
  person: z.string(),
  name: z.string(),
  place: z.string(),
  state: z.enum(['none', 'code', 'set', 'locked', 'stopped']),
  setAt: z.string().nullable(),
  /** Until when the start code they were given can be used. */
  codeUntil: z.string().nullable(),
  lockedUntil: z.string().nullable(),
  /** The start code their PIN goes back to, as `writes.codeRound` counts them: which one, when it was made, and by whom. */
  lastCode: z.object({ round: z.number(), at: z.string(), by: z.string().nullable() }).nullable(),
});
const codesReply = z.object({ data: z.array(codeOut) });
const resetReply = z.object({ data: z.object({ code: z.string(), until: z.string(), /** Whether a mail told them; without, the tablet does for some days, after each right PIN. */ told: z.boolean() }) });
const mineReply = z.object({ data: z.object({ state: z.enum(['none', 'set']), digits: z.number() }) });
const mineBody = doorQuery.extend({ pin: z.string().max(6) }).strict();
const notedOut = z.object({
  id: z.string(),
  device: z.object({ id: z.string(), label: z.string() }),
  place: z.string(),
  /** Null for somebody who is not on the list. */
  person: z.object({ row: z.string(), name: z.string() }).nullable(),
  /** What was pressed; null when the tablet did not come to ask. */
  act: z.string().nullable(),
  saidAt: z.string(),
  receivedAt: z.string(),
  /** `inactive`: the PIN was right, and the person was taken off the list before they pressed. */
  why: z.enum(['wrong', 'locked', 'code', 'unknown', 'inactive', 'unchecked', 'date', 'refused', 'held']),
  doubt: z.enum(PIN_DOUBTS).nullable(),
  late: z.boolean(),
  /** Whether it fits what is planned for the person: within an hour of a beginning or an end. Null where the add-on plans no times, or nobody knows whose it was. */
  fits: z.boolean().nullable(),
});
/** The most presses in one list. */
const NOTED_MAX = 5_000;
const notedReply = z.object({ data: z.array(notedOut), /** Whether there are more than the list holds. */ more: z.boolean() });
const closeBody = doorQuery
  .extend({
    tablet: z.string().min(1).max(64),
    /** By when the server received them. */
    from: z.string().datetime({ offset: true }),
    to: z.string().datetime({ offset: true }),
    /** Closes those that fit somebody's planned time as well. */
    fitting: z.boolean().default(false),
  })
  .strict();
const closedReply = z.object({ data: z.object({ closed: z.number(), /** Those that fit a planned time and still wait. */ left: z.number() }) });
const settleBody = z.object({ count: z.boolean(), act: z.string().max(40).optional() }).strict();
const settledReply = z.object({ data: z.object({ outcome: z.enum(['written', 'closed']) }) });

const missing = () => new NotFoundError('There is nothing here for you to look after.');
const iso = (at: number | null): string | null => (at === null ? null : new Date(at).toISOString());

export interface PinStaffDeps extends PinDoorsDeps {
  meta: MetaDb;
  door: PinDoorService;
}

export function pinStaffRoutes(deps: PinStaffDeps): FastifyPluginAsyncZod {
  const { door, meta } = deps;
  const { pins, reads } = door;
  const keepers = pinKeepers(deps);

  return async (app) => {
    const me = (request: FastifyRequest): { id: string; name: string } => {
      const user = request.user as { id?: unknown; name?: unknown } | null;
      if (typeof user?.id !== 'string') throw missing();
      return { id: user.id, name: typeof user.name === 'string' ? user.name : user.id };
    };

    /** The door a call names. The same answer whether there is none or it is not this person's. */
    const doorNamed = async (query: z.infer<typeof doorQuery>): Promise<LivePinDoor> => {
      const doors = await pinDoorsNamed(deps, query.addOn, query.door, query.connection);
      if (doors.length > 1) throw new ConflictError('This add-on is installed on more than one database: name the connection.');
      if (doors[0] === undefined) throw missing();
      return doors[0];
    };

    /** The places of a door this person looks after. */
    const placesOf = async (request: FastifyRequest, live: LivePinDoor): Promise<{ key: string; name: string }[]> => {
      const { id } = me(request);
      const all = await reads.places(live);
      const mine = await keepers.placesOf(live, id);
      const table = live.table(live.door.places.table);
      const changes = await request.can(`table:${live.connectionId}:${table.id}:update`);
      const limits = changes ? await rowLimitContextOf(meta, await app.rbac.resolve(request), live.connectionId, (await deps.viewFor(live.connectionId))!.model) : null;
      const { db } = await deps.data(live.connectionId);
      const out: { key: string; name: string }[] = [];
      for (const place of all) {
        if (mine.has(place.key)) out.push(place);
        else if (changes) {
          // A role that is kept to some of the places looks after those.
          const pk = limits === null ? null : pkOfRowKey(table, place.key);
          if (limits === null || (pk !== null && (await fetchVisible(limits, db as never, table, pk, 'update')) !== undefined)) out.push(place);
        }
      }
      return out;
    };
    const mineOnly = async (request: FastifyRequest, query: z.infer<typeof doorQuery>) => {
      const live = await doorNamed(query);
      const places = await placesOf(request, live);
      if (places.length === 0) throw missing();
      return { live, places, holds: (key: string) => places.some((place) => place.key === key) };
    };

    /** A tablet of a place this person looks after. */
    const deviceFor = async (request: FastifyRequest, id: string): Promise<{ live: LivePinDoor; device: PinDevice }> => {
      const device = await pins.device(id);
      if (device === null || device.endedAt !== null) throw missing();
      const live = await doorOf(device);
      if (live === null || !(await placesOf(request, live)).some((place) => place.key === device.placeKey)) throw missing();
      return { live, device };
    };
    const doorOf = async (of: { installId: string; door: string }): Promise<LivePinDoor | null> => {
      const { manifestKey, connectionId } = (await meta.db.selectFrom('adminium_manifests').select(['manifestKey', 'connectionId']).where('id', '=', of.installId).executeTakeFirst()) ?? { manifestKey: null, connectionId: null };
      if (manifestKey === null || connectionId === null) return null;
      return (await pinDoorsNamed(deps, manifestKey, of.door, connectionId)).find((live) => live.installId === of.installId) ?? null;
    };

    const devicesAt = async (live: LivePinDoor, holds: (key: string) => boolean) => (await pins.devicesOf(live.key)).filter((device) => holds(device.placeKey));
    const guard = { preHandler: app.requireAuth };
    const changes = { ...guard, config: { audit: audited('rbac') } };
    const log = (request: FastifyRequest, action: string, live: LivePinDoor, after: Record<string, unknown>) => app.rbac.audit(request, { category: 'settings', action, connectionId: live.connectionId, changes: { after: { addOn: live.owner, door: live.door.id, ...after } } });

    // ─── Tablets ──────────────────────────────────────────────────────────

    app.get('/pin-devices', { ...guard, schema: { querystring: doorQuery, response: { 200: devicesReply } } }, async (request) => {
      const { live, places, holds } = await mineOnly(request, request.query);
      const at = door.now();
      const devices = (await devicesAt(live, holds)).filter((device) => device.tokenHash !== null || (device.pairUntil ?? 0) > at);
      return {
        data: {
          places,
          devices: devices.map((device) => ({ id: device.id, label: device.label, place: device.placeKey, language: device.language, state: device.tokenHash === null ? ('waiting' as const) : device.alikeAt === null ? ('on' as const) : ('alike' as const), pairedAt: iso(device.pairedAt), lastSeenAt: iso(device.lastSeenAt), alikeAt: iso(device.alikeAt) })),
        },
      };
    });

    app.post('/pin-devices', { ...changes, schema: { body: newDeviceBody, response: { 200: newDeviceReply } } }, async (request) => {
      const { live, holds } = await mineOnly(request, request.body);
      const { label, place, language } = request.body;
      if (!holds(place)) throw missing();
      if (language !== undefined && !(await offeredLanguages(meta)).includes(language)) throw new ValidationFailedError('This server does not speak that language.', { fields: { language: { code: 'unknown' } } });
      const { device, code } = await door.offer(live, { label, placeKey: place, language: language ?? null, by: me(request).id });
      await log(request, 'pin-tablet.offer', live, { tablet: device.id, label, place });
      return { data: { id: device.id, code, until: iso(device.pairUntil)! } };
    });

    app.delete('/pin-devices/:id', { ...changes, schema: { params: idParams, response: { 200: endedReply } } }, async (request) => {
      const { live, device } = await deviceFor(request, request.params.id);
      const ended = await door.end(live, device);
      await log(request, 'pin-tablet.end', live, { tablet: device.id, label: device.label, place: device.placeKey });
      return { data: { ended } };
    });

    app.post('/pin-devices/:id/fine', { ...changes, schema: { params: idParams, response: { 200: fineReply } } }, async (request) => {
      const { live, device } = await deviceFor(request, request.params.id);
      const { counted } = await door.fine(live, device);
      await log(request, 'pin-tablet.fine', live, { tablet: device.id, label: device.label, counted });
      return { data: { counted, left: (await pins.open({ ...live.key, deviceIds: [device.id] })).length } };
    });

    // ─── Start codes ──────────────────────────────────────────────────────

    app.get('/pin-codes', { ...guard, schema: { querystring: placeQuery, response: { 200: codesReply } } }, async (request) => {
      const { live, places, holds } = await mineOnly(request, { addOn: request.query.addOn, door: request.query.door, connection: request.query.connection });
      const { place } = request.query;
      if (place !== undefined && !holds(place)) throw missing();
      const at = door.now();
      const out: z.infer<typeof codeOut>[] = [];
      const makers = new Map<string, string | null>();
      const maker = async (id: string | null): Promise<string | null> => {
        if (id === null) return null;
        if (!makers.has(id)) makers.set(id, (await usersRepo(meta).findById(id))?.name ?? null);
        return makers.get(id)!;
      };
      for (const one of place === undefined ? places : places.filter((each) => each.key === place)) {
        const people = await reads.people(live, one.key);
        const codes = new Map((await pins.codesOf(live.key, people.map((person) => person.whoKey))).map((code) => [code.whoKey, code]));
        for (const person of people) {
          const code = codes.get(person.whoKey);
          const locked = code?.lockedUntil != null && code.lockedUntil > at;
          const waits = code?.setupHash != null && (code.setupUntil ?? 0) > at;
          const set = code?.hash != null && code.digits === live.settings.digits;
          out.push({ person: person.rowKey, name: person.name, place: one.key, state: code?.stoppedAt != null ? 'stopped' : locked ? 'locked' : set ? 'set' : waits ? 'code' : 'none', setAt: set ? iso(code.setAt) : null, codeUntil: waits ? iso(code.setupUntil) : null, lockedUntil: locked ? iso(code.lockedUntil) : null, lastCode: code?.resetAt == null ? null : { round: code.round, at: iso(code.resetAt)!, by: await maker(code.resetBy) } });
        }
      }
      return { data: out };
    });

    app.post('/pin-codes/:who/reset', { ...changes, schema: { params: whoParams, body: doorQuery, response: { 200: resetReply } } }, async (request) => {
      const { live, places } = await mineOnly(request, request.body);
      const row = await reads.rowBy(live, live.door.people.table, request.params.who);
      const place = row === null ? undefined : places.find((one) => one.key === String(row[live.door.people.place]));
      const person = place === undefined ? null : await reads.person(live, place.key, request.params.who, 'row');
      if (person === null) throw missing();
      const { code, until, told } = await door.reset(live, person, me(request));
      // Never the code: whoever reads the log would hold it.
      await log(request, 'pin-code.reset', live, { person: person.rowKey, place: place!.key, told });
      return { data: { code, until: iso(until)!, told } };
    });

    /** The signed-in person, as the door knows them. */
    const myself = async (request: FastifyRequest, query: z.infer<typeof doorQuery>) => {
      const live = await doorNamed(query);
      const { user, table: ref } = live.door.people;
      const { id } = me(request);
      if (user === undefined) throw missing();
      const { db } = await deps.data(live.connectionId);
      const rows = (await db.selectFrom(live.table(ref).id).selectAll().where(db.dynamic.ref(user), '=', id as never).limit(50).execute()) as Record<string, unknown>[];
      for (const row of rows) {
        const placeKey = String(row[live.door.people.place]);
        const person = await reads.person(live, placeKey, reads.personOf(live, row).rowKey, 'row');
        if (person !== null) return { live, person, zone: (await reads.place(live, placeKey))?.zone ?? 'UTC' };
      }
      throw missing();
    };

    app.get('/pin-codes/mine', { ...guard, schema: { querystring: doorQuery, response: { 200: mineReply } } }, async (request) => {
      const { live, person } = await myself(request, request.query);
      const code = await pins.code({ ...live.key, whoKey: person.whoKey });
      return { data: { state: code?.hash != null && code.digits === live.settings.digits ? ('set' as const) : ('none' as const), digits: live.settings.digits } };
    });

    app.post('/pin-codes/mine', { ...changes, schema: { body: mineBody, response: { 200: mineReply } } }, async (request) => {
      const { pin, ...query } = request.body;
      const { live, person, zone } = await myself(request, query);
      const why = await door.setMine(live, person, pin, zone);
      if (why !== null) {
        const said = { same: 'All digits are the same.', run: 'The digits are a run.', year: 'This is the year.', digits: `A PIN has ${String(live.settings.digits)} digits.` };
        throw new ValidationFailedError(`Take another PIN. ${said[why]}`, { fields: { pin: { code: why } } });
      }
      await log(request, 'pin-code.own', live, { person: person.rowKey });
      return { data: { state: 'set' as const, digits: live.settings.digits } };
    });

    // ─── Noted presses ────────────────────────────────────────────────────

    app.get('/pin-noted', { ...guard, schema: { querystring: placeQuery, response: { 200: notedReply } } }, async (request) => {
      const { live, holds } = await mineOnly(request, { addOn: request.query.addOn, door: request.query.door, connection: request.query.connection });
      const { place } = request.query;
      if (place !== undefined && !holds(place)) throw missing();
      const devices = new Map((await pins.devicesOfAll(live.key)).filter((device) => (place === undefined ? holds(device.placeKey) : device.placeKey === place)).map((device) => [device.id, device]));
      await door.settled(live, [...devices.values()]);
      const names = new Map<string, string>();
      const out: z.infer<typeof notedOut>[] = [];
      const open = await pins.open({ ...live.key, deviceIds: [...devices.keys()] }, NOTED_MAX + 1);
      const more = open.length > NOTED_MAX;
      const listed = open.slice(0, NOTED_MAX);
      const fits = await door.fitting(live, listed);
      for (const one of listed) {
        const device = devices.get(one.deviceId)!;
        if (one.rowKey !== null && !names.has(one.rowKey)) {
          const row = await reads.rowBy(live, live.door.people.table, one.rowKey);
          names.set(one.rowKey, row === null ? '' : reads.personOf(live, row).name);
        }
        out.push({ id: one.id, device: { id: device.id, label: device.label }, place: device.placeKey, person: one.rowKey === null ? null : { row: one.rowKey, name: names.get(one.rowKey)! }, act: one.act, saidAt: iso(one.saidAt)!, receivedAt: iso(one.receivedAt)!, why: whyOf(one), doubt: one.doubt as never, late: one.late, fits: fits.get(one.id) ?? null });
      }
      return { data: out, more };
    });

    app.post('/pin-noted/:id/settle', { ...changes, schema: { params: idParams, body: settleBody, response: { 200: settledReply } } }, async (request) => {
      const by = me(request);
      const one = await pins.noteById(request.params.id);
      const device = one === null ? null : await pins.device(one.deviceId);
      const live = one === null ? null : await doorOf(one);
      if (one === null || device === null || live === null || !(await placesOf(request, live)).some((place) => place.key === device.placeKey)) throw missing();
      if (one.settledAt !== null) throw new ConflictError('Somebody has looked at this already.', undefined, { reason: 'SETTLED' });
      if (!request.body.count) {
        if (!(await door.close(one, by.id))) throw new ConflictError('Somebody has looked at this already.', undefined, { reason: 'SETTLED' });
        await log(request, 'pin-noted.close', live, { person: one.rowKey, tablet: device.id });
        return { data: { outcome: 'closed' as const } };
      }
      const act = actOf(live.door, request.body.act ?? one.act);
      if (one.rowKey === null) throw new ConflictError('Nobody knows whose press this was, so it cannot be counted.', undefined, { reason: 'NOBODY' });
      if (act === null) throw new ValidationFailedError('Say what was pressed.', { fields: { act: { code: 'required' } } });
      const out = await door.count(live, one, act.id, by);
      if (out === 'gone') throw new ConflictError('Somebody has looked at this already.', undefined, { reason: 'SETTLED' });
      if (out === 'refused') throw new ConflictError('A rule of the add-on does not take this entry.', undefined, { reason: 'REFUSED' });
      await log(request, 'pin-noted.count', live, { person: one.rowKey, tablet: device.id, act: act.id, saidAt: iso(one.saidAt) });
      return { data: { outcome: 'written' as const } };
    });

    app.post('/pin-noted/close', { ...changes, schema: { body: closeBody, response: { 200: closedReply } } }, async (request) => {
      const { tablet, from, to, fitting, ...query } = request.body;
      const { live, holds } = await mineOnly(request, query);
      const device = await pins.device(tablet);
      // One that was ended as well: what it left is what this is for.
      if (device === null || device.installId !== live.key.installId || device.door !== live.key.door || !holds(device.placeKey)) throw missing();
      const out = await door.closeBetween(live, device, { from: Date.parse(from), to: Date.parse(to), fitting }, me(request).id);
      await log(request, 'pin-noted.close-many', live, { tablet: device.id, label: device.label, from, to, fitting, ...out });
      return { data: out };
    });
  };
}

/** What the lead reads of a press: one that is held of somebody nobody knows says so. */
function whyOf(one: PinNoted): z.infer<typeof notedOut>['why'] {
  return (one.why === 'held' && one.whoKey === null ? 'unknown' : one.why) as z.infer<typeof notedOut>['why'];
}
