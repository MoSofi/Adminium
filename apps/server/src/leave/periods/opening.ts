// SPDX-License-Identifier: AGPL-3.0-only
/**
 * OPENING BALANCES. What a company brings over from its previous records when
 * it starts: each person's annual leave left on the go-live day, and leave
 * already agreed from then on. Before go-live only: the run refuses once a
 * person's go-live day has passed where they are, and anybody whose leave is
 * already kept here. It needs HR, and no import grant.
 *
 * The year opens as a save would open it; what was taken before go-live comes
 * off its grants as an `opening` entry (or, with more left than the year gives,
 * the rest is a lot of its own from go-live), and public-holiday rows before
 * go-live are the old records' and give up their slots. Agreed leave comes in
 * as approved requests with their days, asking nobody and telling nobody.
 * Undo takes the person back to having nothing kept here.
 */
import { LEAVE_STATES, leaveCore as core } from '@adminium/manifest';

import type { Row } from '../../crud/mask.js';
import { AppError, ValidationFailedError } from '../../errors.js';
import { applyReplay, openYears, postEntry, postLot } from '../apply.js';
import { countFactsOf, lotsToOpen, virtualYear, type LeaveSetup, type LeaveTypeFacts } from '../facts.js';
import type { LotRow } from '../rows.js';
import { applyContextOf } from './context.js';
import type { PlannedLine, RunKind, RunPerson, RunRequest, StoredLine } from './types.js';

const MAX_ROWS = 5000;

interface OpeningInput {
  goLive: string;
  file: string | null;
  balances: { employeeId: string; left: number }[];
  agreed: { employeeId: string; type: string; first: string; last: string; firstPart: core.PartChoice; lastPart: core.PartChoice }[];
}

interface AgreedLine {
  typeId: string;
  code: string;
  first_day: string;
  last_day: string;
  first_part: core.PartChoice;
  last_part: core.PartChoice;
  units: number;
  days: { day: string; part: 'am' | 'pm'; units: number }[];
}

interface OpeningFigures {
  goLive: string;
  file: string | null;
  /** The annual leave brought over: what the year gives, what was left on go-live, and so what was taken before it. */
  balance: { typeId: string; year: number; gives: number; left: number; taken: number } | null;
  agreed: AgreedLine[];
  /** What the person's year reads now, and once this is applied. */
  before: number | null;
  after: number | null;
}

const text = (value: unknown, field: string, max = 64): string => {
  if ((typeof value !== 'string' && typeof value !== 'number') || String(value).length === 0 || String(value).length > max) throw new ValidationFailedError('That is not filled in right.', { fields: { [field]: { code: 'invalid' } } });
  return String(value);
};
const day = (value: unknown, field: string): string => {
  if (typeof value !== 'string' || !core.isCivilDay(value)) throw new ValidationFailedError('That is not a day, written YYYY-MM-DD.', { fields: { [field]: { code: 'invalid' } } });
  return value;
};
const part = (value: unknown, field: string): core.PartChoice => {
  if (value === undefined || value === null) return 'full';
  if (value !== 'full' && value !== 'am' && value !== 'pm') throw new ValidationFailedError('A part of a day is full, am or pm.', { fields: { [field]: { code: 'invalid' } } });
  return value;
};

function inputOf(request: RunRequest): OpeningInput {
  const input = request.input ?? {};
  const goLive = day(input['go_live'], 'go_live');
  const file = input['file'] === undefined || input['file'] === null ? null : text(input['file'], 'file', 200);
  const list = (name: string): Record<string, unknown>[] => {
    const raw = input[name] ?? [];
    if (!Array.isArray(raw) || raw.length > MAX_ROWS || raw.some((one) => one === null || typeof one !== 'object')) throw new ValidationFailedError(`Give ${name} as a list of at most ${String(MAX_ROWS)}.`, { fields: { [name]: { code: 'invalid' } } });
    return raw as Record<string, unknown>[];
  };
  const balances = list('balances').map((one, index) => {
    const left = one['left'];
    if (typeof left !== 'number' || !Number.isInteger(left) || left < 0 || left > 1_000_000) throw new ValidationFailedError('Days left are whole thousandths of a day, not below nothing.', { fields: { [`balances.${String(index)}.left`]: { code: 'invalid' } } });
    return { employeeId: text(one['employee_id'], `balances.${String(index)}.employee_id`), left };
  });
  const agreed = list('agreed').map((one, index) => {
    const at = `agreed.${String(index)}`;
    const first = day(one['first_day'], `${at}.first_day`);
    const last = day(one['last_day'], `${at}.last_day`);
    if (last < first) throw new ValidationFailedError('The last day is before the first.', { fields: { [`${at}.last_day`]: { code: 'before-first' } } });
    return { employeeId: text(one['employee_id'], `${at}.employee_id`), type: one['type'] === undefined ? 'annual' : text(one['type'], `${at}.type`), first, last, firstPart: part(one['first_part'], `${at}.first_part`), lastPart: part(one['last_part'], `${at}.last_part`) };
  });
  if (new Set(balances.map((one) => one.employeeId)).size !== balances.length) throw new ValidationFailedError('One person has two balances.', { fields: { balances: { code: 'twice' } } });
  if (balances.length + agreed.length === 0) throw new ValidationFailedError('Bring over a balance or some leave.', { fields: { balances: { code: 'required' } } });
  return { goLive, file, balances, agreed };
}

const annualOf = (setup: LeaveSetup): LeaveTypeFacts | undefined => [...setup.types.values()].find((type) => type.code === 'annual' && type.isBalance);
const typeOf = (setup: LeaveSetup, key: string): LeaveTypeFacts | undefined => setup.types.get(key) ?? [...setup.types.values()].find((type) => type.code === key);

/** What was taken before go-live, off the year's grants in the order its days would use them. */
function takenFrom(lots: readonly LotRow[], year: number, units: number): { lotId: string; units: number }[] {
  const grants = lots.filter((lot) => lot.sourceYear === year && lot.postKey.startsWith('grant:')).sort((a, b) => (a.from === b.from ? core.compareIds(a.id, b.id) : a.from < b.from ? -1 : 1));
  let need = units;
  const out: { lotId: string; units: number }[] = [];
  for (const lot of grants) {
    if (need <= 0) break;
    const take = Math.min(need, lot.amount);
    if (take > 0) out.push({ lotId: lot.id, units: take });
    need -= take;
  }
  return out;
}

async function planFor(ctx: RunPerson): Promise<OpeningFigures> {
  const input = inputOf(ctx.request);
  const person = ctx.person;
  if (ctx.today > input.goLive) throw new AppError(409, 'LEAVE_PAST_GO_LIVE', `Opening balances come in before go-live, and ${input.goLive} has passed for ${person.name}.`, { go_live: input.goLive });
  // Brought over only to somebody with nothing kept here yet: anything else would count twice.
  const requests = await ctx.kept.requestsIn(ctx.target.table, person.id, LEAVE_STATES);
  const held = [...ctx.setup.types.values()].filter((type) => type.isBalance);
  const lotsOf = new Map<string, LotRow[]>();
  for (const type of held) lotsOf.set(type.id, await ctx.kept.lots(person.id, type.id));
  if (requests.length > 0 || [...lotsOf.values()].some((lots) => lots.length > 0) || (await ctx.kept.days(person.id)).some((row) => row.live)) {
    throw new AppError(409, 'LEAVE_ALREADY_LIVE', `${person.name}'s leave is already kept here, so there is nothing to bring over.`);
  }
  const year = core.yearOf(input.goLive);
  const annual = annualOf(ctx.setup);
  const asked = input.balances.find((one) => one.employeeId === person.id);
  let balance: OpeningFigures['balance'] = null;
  if (asked !== undefined) {
    if (annual === undefined) throw new AppError(422, 'LEAVE_NO_ANNUAL', 'This app keeps no annual leave to bring a balance into.');
    const gives = lotsToOpen(ctx.setup, person.id, annual, year).reduce((sum, lot) => sum + lot.amount, 0);
    balance = { typeId: annual.id, year, gives, left: asked.left, taken: gives - asked.left };
  }
  const facts = countFactsOf(ctx.setup, person.id);
  const agreed: AgreedLine[] = [];
  const slots = new Set<string>();
  for (const one of input.agreed.filter((row) => row.employeeId === person.id)) {
    const type = typeOf(ctx.setup, one.type);
    if (type === undefined || type.code === 'sick') throw new ValidationFailedError('Bring over time off of a type this app keeps; a sickness is reported, not agreed.', { fields: { type: { code: 'unknown' } } });
    if (one.first < input.goLive) throw new ValidationFailedError('Leave before go-live is in your previous records: bring it over in the balance.', { fields: { first_day: { code: 'before-go-live' } } });
    const count = core.countDays(facts, one.first, one.last, one.firstPart, one.lastPart);
    if (count.unconfirmed !== undefined) throw new AppError(422, 'LEAVE_CALENDAR_UNCONFIRMED', `The ${String(count.unconfirmed)} calendar for this location has not been confirmed yet.`, { year: count.unconfirmed });
    if (count.days.length === 0) throw new AppError(422, 'LEAVE_NOTHING_TO_BOOK', "There's nothing to book on those days.", { first_day: one.first });
    const days = count.days.flatMap((counted) => counted.parts.map((half) => ({ day: counted.day, part: half.part, units: half.units })));
    for (const half of days) {
      const key = `${half.day}\u0000${half.part}`;
      if (slots.has(key)) throw new AppError(409, 'LEAVE_OVERLAP', 'Two pieces of leave brought over fall on the same day.', { day: half.day, part: half.part });
      slots.add(key);
    }
    agreed.push({ typeId: type.id, code: type.code, first_day: one.first, last_day: one.last, first_part: one.firstPart, last_part: one.lastPart, units: count.units, days });
  }
  // Before and after, as the person's year will read on go-live.
  let before: number | null = null;
  let after: number | null = null;
  if (annual !== undefined) {
    const virtual = virtualYear(ctx.setup, person.id, annual);
    const readLeft = (lots: core.StateLot[], days: core.ReplayDay[]): number => core.leaveState({ lots, days, today: input.goLive, openYear: virtual, alsoYears: [year] }).years.find((one) => one.year === year)?.left ?? 0;
    before = readLeft([], []);
    const taken = balance?.taken ?? 0;
    const opened = virtual(year).map((lot) => ({ ...lot, virtual: undefined }));
    let need = Math.max(0, taken);
    const lots: core.StateLot[] = opened.map((lot) => {
      const take = Math.min(need, lot.amount);
      need -= take;
      return take > 0 ? { ...lot, restored: take } : lot;
    });
    if (taken < 0) lots.push({ id: 'opening', kind: 'grant', year, tier: null, from: input.goLive, date: core.yearEnd(year), state: 'open', amount: -taken, earn: null });
    const days = agreed.filter((one) => one.typeId === annual.id).flatMap((one, index) => one.days.map((half, at) => ({ id: `agreed:${String(index)}:${String(at)}`, day: half.day, part: half.part, units: half.units, live: true, state: 'approved', returnedAt: null })));
    after = readLeft(lots, days);
  }
  return { goLive: input.goLive, file: input.file, balance, agreed, before, after };
}

interface Applied {
  requests: string[];
  holidays: string[];
}

export const openingRun: RunKind = {
  check(request) {
    inputOf(request);
  },
  // The year of the go-live day.
  runYear: (request) => core.yearOf(inputOf(request).goLive),
  people(request, setup) {
    const input = inputOf(request);
    const ids = [...new Set([...input.balances.map((one) => one.employeeId), ...input.agreed.map((one) => one.employeeId)])];
    const unknown = ids.find((id) => !setup.people.has(id));
    if (unknown !== undefined) throw new ValidationFailedError(`Nobody here has the id ${unknown}.`, { fields: { employee_id: { code: 'unknown' } } });
    return ids;
  },
  async plan(ctx) {
    const figures = await planFor(ctx);
    return [
      {
        personId: ctx.person.id,
        typeId: null,
        hash: { kind: 'opening', person: ctx.person.id, type: null, year: core.yearOf(figures.goLive), policyVersion: null, termVersion: (ctx.setup.terms.get(ctx.person.id) ?? []).map((term) => `${term.from}/${term.to ?? ''}/${String(term.share)}`).join(','), noticeId: null, carry: 0, lapse: 0, held: 0, sources: [], extra: [figures.goLive, JSON.stringify(figures.balance), JSON.stringify(figures.agreed.map((one) => [one.typeId, one.first_day, one.last_day, one.units]))] },
        figures: { ...figures },
      } satisfies PlannedLine,
    ];
  },
  async post(ctx, planned, lineId) {
    const figures = planned.figures as unknown as OpeningFigures;
    const applied: Applied = { requests: [], holidays: [] };
    const types = new Set<string>([...(figures.balance === null ? [] : [figures.balance.typeId]), ...figures.agreed.map((one) => one.typeId)]);
    const why = figures.file === null ? 'Brought over from your previous records' : `Brought over from your previous records (${figures.file})`;
    for (const typeId of types) {
      const apply = applyContextOf(ctx, typeId);
      const years = [...new Set([core.yearOf(figures.goLive), ...figures.agreed.filter((one) => one.typeId === typeId).flatMap((one) => one.days.map((half) => core.yearOf(half.day)))])].sort((a, b) => a - b);
      await openYears(apply, years);
    }
    // The old records hold the public holidays before go-live.
    for (const row of await ctx.kept.days(ctx.person.id)) {
      if (row.live && row.kind === 'holiday' && row.day < figures.goLive) {
        await ctx.kept.update('leaveDays', row.id, { live: null, state: 'opening' });
        applied.holidays.push(row.id);
      }
    }
    const touched: string[] = [];
    const balance = figures.balance;
    if (balance !== null) {
      const apply = applyContextOf(ctx, balance.typeId);
      if (balance.taken > 0) {
        const lots = await ctx.kept.lots(ctx.person.id, balance.typeId);
        for (const one of takenFrom(lots, balance.year, balance.taken)) {
          await postEntry(apply, { lotId: one.lotId, kind: 'opening', inUnits: 0, outUnits: one.units, reason: `${why}: taken before ${figures.goLive}`, postKey: `opening:${String(balance.year)}:${lineId}:${one.lotId}`, runLineId: lineId });
          touched.push(one.lotId);
        }
      } else if (balance.taken < 0) {
        touched.push(await postLot(apply, { postKey: `opening:${String(balance.year)}:${lineId}`, tier: null, year: balance.year, from: figures.goLive, date: core.yearEnd(balance.year), amount: -balance.taken, reason: `${why}: left on ${figures.goLive}`, runLineId: lineId }));
      }
    }
    const live = ctx.kept.table('leaveDays').columns.get('live')?.logicalType === 'boolean' ? true : 1;
    for (const one of figures.agreed) {
      const row: Row = await ctx.kept.insertRequest(ctx.target.table, { employee_id: ctx.person.id, person_user_id: ctx.person.userId, leave_type_id: one.typeId, first_day: one.first_day, last_day: one.last_day, first_part: one.first_part, last_part: one.last_part, status: 'approved', step: null, units: one.units, units_frozen: one.units, asked_at: ctx.at, updated_at: ctx.at });
      const id = String(row['id']);
      applied.requests.push(id);
      for (const half of one.days) await ctx.kept.insert('leaveDays', { request_id: id, employee_id: ctx.person.id, person_user_id: ctx.person.userId, leave_type_id: one.typeId, day: half.day, part: half.part, units: half.units, live, state: 'approved', returned_at: null, kind: 'leave' });
      await ctx.kept.insert('events', { request_id: id, person_user_id: ctx.person.userId, kind: 'brought-over', by_user_id: ctx.by, as_role: 'hr', from_state: null, to_state: 'approved', data: { file: figures.file, line: lineId }, at: ctx.at });
    }
    for (const typeId of types) if (ctx.setup.types.get(typeId)?.isBalance === true) await applyReplay(applyContextOf(ctx, typeId), { mode: 'absorb', touched });
    await ctx.kept.update('runLines', lineId, { figures: { ...planned.figures, request: { ...(ctx.request.scope === undefined ? {} : { scope: ctx.request.scope }), ...(ctx.request.input === undefined ? {} : { input: ctx.request.input }) }, applied } });
    // Nobody is asked again and nobody is told.
    return [];
  },
  async undo(ctx, stored) {
    return undoOpening(ctx, stored);
  },
};

/** The person back to having nothing kept here; refused once anything else has been kept for them since. */
async function undoOpening(ctx: RunPerson, stored: StoredLine): Promise<(() => void)[]> {
  const applied = stored.figures['applied'] as Applied | undefined;
  if (applied === undefined) throw new AppError(409, 'LEAVE_RUN_NOT_APPLIED', 'This line is not applied.');
  const ours = new Set(applied.requests);
  const requests = await ctx.kept.requestsIn(ctx.target.table, ctx.person.id, LEAVE_STATES);
  const days = await ctx.kept.days(ctx.person.id);
  // Only what an opening and the year it opened write: grants, its own lot and entries, holiday rows, an overdraft the agreed leave needed.
  const kinds = ['grant:', 'opening:', 'overdraft:'];
  let others = requests.some((row) => !ours.has(String(row['id']))) || days.some((row) => (row.requestId === null ? row.kind !== 'holiday' : !ours.has(row.requestId)));
  for (const type of ctx.setup.types.values()) {
    const lots = await ctx.kept.lots(ctx.person.id, type.id);
    if (lots.some((lot) => !kinds.some((kind) => lot.postKey.startsWith(kind)))) others = true;
    for (const entry of await ctx.kept.entries(lots.map((lot) => lot.id))) if (!entry.postKey.startsWith(`opening:`) && !kinds.some((kind) => entry.postKey.startsWith(`in:${kind}`))) others = true;
  }
  if (others) {
    throw new AppError(409, 'LEAVE_RUN_MOVED_SINCE', 'Leave has been kept for this person since. Post a correction instead.');
  }
  const lotIds: string[] = [];
  const balanceIds: string[] = [];
  for (const type of ctx.setup.types.values()) {
    const lots = await ctx.kept.lots(ctx.person.id, type.id);
    lotIds.push(...lots.map((lot) => lot.id));
    for (const year of new Set(lots.map((lot) => lot.sourceYear))) {
      const row = await ctx.kept.balance(ctx.person.id, type.id, year);
      if (row !== null) balanceIds.push(String(row['id']));
    }
  }
  const entryIds: string[] = [];
  for (const type of ctx.setup.types.values()) {
    const lots = await ctx.kept.lots(ctx.person.id, type.id);
    for (const entry of await ctx.kept.entries(lots.map((lot) => lot.id))) {
      const row = await ctx.kept.byPostKey('entries', entry.postKey);
      if (row !== null) entryIds.push(String(row['id']));
    }
  }
  const eventIds: string[] = [];
  for (const id of applied.requests) for (const event of await ctx.kept.eventsOf(id)) eventIds.push(String(event['id']));
  await ctx.kept.remove('charges', (await ctx.kept.charges(days.map((row) => row.id))).map((charge) => charge.id));
  await ctx.kept.remove('leaveDays', days.map((row) => row.id));
  await ctx.kept.remove('events', eventIds);
  await ctx.kept.remove('entries', entryIds);
  await ctx.kept.remove('lots', lotIds);
  await ctx.kept.remove('balances', balanceIds);
  await ctx.kept.removeRequests(ctx.target.table, applied.requests);
  return [];
}
