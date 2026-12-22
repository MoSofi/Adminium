// SPDX-License-Identifier: MIT
/**
 * HEALTH ANSWERS, KEPT: given, agreed to by a second person where the age
 * asks for one, confirmed, withdrawn, and taken away when their time is up.
 *
 * One row a person and app in the forms add-on's special table, and one in
 * the app's `consents` beside it, made in the same transaction and taken away
 * together. The consents row is made only once everybody whose yes is needed
 * has given it: a staff member's reach goes through that row, so until it is
 * there nobody's reach arrives.
 *
 * WHO SPEAKS FOR A PERSON is worked out from their birth date at the moment
 * of asking (`age`), on the business's calendar:
 *   guardian   under `own`: their guardian alone
 *   both       from `own` to `alone`: the person and a guardian, in either order
 *   self       from `alone`: the person alone
 *   unknown    no birth date: nobody, until there is one
 * Withdrawing asks less: the person always may, whatever their age, and a
 * guardian while the person does not decide alone.
 *
 * Every removal takes the answers first and the consent after them, in one
 * transaction: an agreement landing at the same moment waits on the answers'
 * row and finds it gone, so no consent is left pointing at nothing.
 */
import type { Dialect } from '@adminium/engine';
import { checkAnswer, type Form } from '@adminium/add-on-contracts/forms';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { bindWriteValue } from '../crud/write-values.js';
import { monthsBefore } from '../forms/answers.js';
import { jsonOf } from '../forms/catalog.js';
import { ageOn, dayOf } from '../public-api/minors.js';
import { localDate } from '../payments/record.js';
import { insertSpecial, onSpecialRows, wipedForGood } from '../special/rows.js';
import type { HealthSetup } from './word.js';

type Db = Kysely<SourceDatabase>;

export const DAY_MS = 86_400_000;

/** Who asks: the person themself, or a guardian whose link reaches them now (by their own key). */
export type HealthActor = { is: 'self' } | { is: 'guardian'; key: string };
export type HealthBand = 'guardian' | 'both' | 'self' | 'unknown';

/** Why something was not done, as the page words it. */
export type HealthRefusal =
  /** No birth date is kept: it is asked for first. */
  | 'age-unknown'
  /** Their guardian answers for them. */
  | 'guardian-only'
  /** They decide alone. */
  | 'self-only'
  /** No health questions are asked now. */
  | 'not-asked'
  /** The box was not ticked. */
  | 'consent'
  /** The consent's words changed since they were shown. */
  | 'version'
  /** There is nothing given, or nothing waiting for this person's yes. */
  | 'nothing'
  /** Two people answer for them: the questions are answered again, so both say yes again. */
  | 'both';

export class HealthRefused extends Error {
  constructor(readonly reason: HealthRefusal) {
    super(`health: ${reason}`);
  }
}
/** An answer the questions do not take, by question id: never what was said. */
export class HealthAnswerRefused extends Error {
  constructor(readonly errors: Readonly<Record<string, string>>) {
    super('health: an answer was refused');
  }
}

export interface HealthClock {
  now: number;
  timezone: string;
}

/** Who speaks for a person now (see the header). */
export function bandOf(setup: Pick<HealthSetup, 'word'>, person: Row, own: number, clock: HealthClock): HealthBand {
  const born = dayOf(person[setup.word.age.born]);
  const today = localDate(clock.now, clock.timezone);
  if (born === null || born > today) return 'unknown';
  const age = ageOn(born, today);
  return age >= setup.word.age.alone ? 'self' : age >= own ? 'both' : 'guardian';
}

/** Whether this actor may answer, agree or confirm; throws the reason they may not. */
function mayDecide(band: HealthBand, actor: HealthActor): void {
  if (band === 'unknown') throw new HealthRefused('age-unknown');
  if (band === 'guardian' && actor.is === 'self') throw new HealthRefused('guardian-only');
  if (band === 'self' && actor.is === 'guardian') throw new HealthRefused('self-only');
}

/** Whether this actor sees the answers, and may withdraw them. */
export const maySee = (band: HealthBand, actor: HealthActor): boolean => actor.is === 'self' || band !== 'self';

/** The person's own row of answers, or null. */
export async function answerOf(db: Db, setup: HealthSetup, personKey: string): Promise<Row | null> {
  const rows = await onSpecialRows(setup.answers, () =>
    db
      .selectFrom(setup.answers.id as never)
      .selectAll()
      .where(sql.ref('app'), '=', setup.app)
      .where(sql.ref('person_table'), '=', setup.peopleRef)
      .where(sql.ref('person_key'), '=', personKey)
      .limit(1)
      .execute(),
  );
  return (rows[0] as Row | undefined) ?? null;
}

/** How many people's answers to one form are kept: the one figure told of them. */
export async function countAnswers(db: Db, answers: HealthSetup['answers'], formId: unknown): Promise<number> {
  const row = await onSpecialRows(answers, () => db.selectFrom(answers.id as never).select(sql<number>`count(*)`.as('n')).where(sql.ref('form_id'), '=', formId as never).executeTakeFirst());
  return Number((row as { n?: unknown } | undefined)?.n ?? 0);
}

const filled = (value: unknown): boolean => value !== null && value !== undefined && value !== '';
const msOf = (value: unknown): number | null => readInstant(value)?.getTime() ?? null;

/** Takes a person's answers, and their consent after them, out of both tables. True when there was anything. */
export async function dropAnswers(db: Db, setup: Pick<HealthSetup, 'answers' | 'consents' | 'word' | 'app' | 'peopleRef' | 'people'>, personKey: string): Promise<boolean> {
  const gone = await onSpecialRows(setup.answers, () =>
    db.deleteFrom(setup.answers.id as never).where(sql.ref('app'), '=', setup.app).where(sql.ref('person_table'), '=', setup.peopleRef).where(sql.ref('person_key'), '=', personKey).executeTakeFirst(),
  );
  const consent = await onSpecialRows(setup.consents, () => db.deleteFrom(setup.consents.id as never).where(sql.ref(setup.word.consents.person), '=', keyValue(setup, personKey) as never).executeTakeFirst());
  return Number(gone.numDeletedRows) > 0 || Number(consent.numDeletedRows) > 0;
}

/** A person's key as the consents' link column holds it: a number where the people are counted. */
function keyValue(setup: Pick<HealthSetup, 'people'>, personKey: string): unknown {
  const type = setup.people.columns.get(setup.people.primaryKey[0]!)?.logicalType;
  return type === 'integer' || type === 'bigint' ? (Number.isSafeInteger(Number(personKey)) ? Number(personKey) : personKey) : personKey;
}

/** The app's row beside agreed answers. */
async function putConsent(db: Db, dialect: Dialect, setup: HealthSetup, personKey: string, answer: Row, confirmedAt: number): Promise<void> {
  const { consents } = setup.word;
  const answerColumn = setup.consents.columns.get(consents.answer);
  const id = answer[setup.answers.primaryKey[0]!];
  await onSpecialRows(setup.consents, () => db.deleteFrom(setup.consents.id as never).where(sql.ref(consents.person), '=', keyValue(setup, personKey) as never).execute());
  await insertSpecial(db, dialect, setup.consents, {
    [consents.person]: keyValue(setup, personKey),
    [consents.answer]: answerColumn?.logicalType === 'text' || answerColumn?.logicalType === 'varchar' ? String(id) : id,
    [consents.version]: Number(answer['consent_version']),
    [consents.givenBy]: filled(answer['given_by']) ? keyValue(setup, String(answer['given_by'])) : null,
    [consents.confirmedAt]: new Date(confirmedAt).toISOString(),
  });
}

export interface HealthGiven {
  language: string;
  values: unknown;
  consent: unknown;
  version: unknown;
}

/** The words of the consent in a language of the form. */
const wordsIn = (words: Readonly<Partial<Record<string, string>>>, language: string, fallback: string): string => words[language] ?? words[fallback] ?? Object.values(words)[0] ?? '';

/**
 * Answers given, or given again: what was there goes in the same
 * transaction. `agreed` says whether they count now, or wait for the second
 * yes.
 */
export async function giveAnswers(at: { db: Db; dialect: Dialect; setup: HealthSetup; form: { id: string; form: Form } | null; person: Row; own: number; clock: HealthClock }, actor: HealthActor, given: HealthGiven): Promise<{ agreed: boolean; version: number }> {
  const { setup, form, clock } = at;
  const band = bandOf(setup, at.person, at.own, clock);
  mayDecide(band, actor);
  if (form === null) throw new HealthRefused('not-asked');
  const { definition } = form.form;
  const health = definition.health!;
  // Its own yes, given now, to the words as they stand now.
  if (given.consent !== true) throw new HealthRefused('consent');
  if (given.version !== health.version) throw new HealthRefused('version');
  const checked = checkAnswer(form.form, given.values, { language: given.language, today: localDate(clock.now, clock.timezone) });
  if (!checked.ok) throw new HealthAnswerRefused(checked.errors);
  const personKey = String(at.person[setup.people.primaryKey[0]!]);
  const agreed = band !== 'both';
  const now = new Date(clock.now).toISOString();
  await wipedForGood(at.db, () => at.db.transaction().execute(async (trx) => {
    const db = trx as unknown as Db;
    await dropAnswers(db, setup, personKey);
    await insertSpecial(db, at.dialect, setup.answers, {
      form_id: form.id,
      app: setup.app,
      person_table: setup.peopleRef,
      person_key: personKey,
      given_by: actor.is === 'guardian' ? actor.key : null,
      language: given.language,
      asked: definition.questions,
      values: checked.values,
      consent_wording: wordsIn(health.consent, given.language, definition.defaultLanguage),
      consent_version: health.version,
      given_at: now,
      agreed_at: agreed ? now : null,
      confirmed_at: agreed ? now : null,
    });
    if (!agreed) return;
    const stored = await answerOf(db, setup, personKey);
    if (stored === null) throw new HealthRefused('nothing');
    await putConsent(db, at.dialect, setup, personKey, stored, clock.now);
  }));
  return { agreed, version: health.version };
}

/** The second yes: by the guardian where the person answered, by the person where a guardian did. */
export async function agreeToAnswers(at: { db: Db; dialect: Dialect; setup: HealthSetup; person: Row; own: number; clock: HealthClock }, actor: HealthActor, given: Pick<HealthGiven, 'consent' | 'version'>): Promise<{ version: number }> {
  const { setup, clock } = at;
  const band = bandOf(setup, at.person, at.own, clock);
  mayDecide(band, actor);
  const personKey = String(at.person[setup.people.primaryKey[0]!]);
  const key = setup.answers.primaryKey[0]!;
  const now = new Date(clock.now).toISOString();
  return at.db.transaction().execute(async (trx) => {
    const db = trx as unknown as Db;
    const row = await answerOf(db, setup, personKey);
    // Nothing waits, or it waits for the other one.
    if (row === null || filled(row['agreed_at']) || filled(row['given_by']) === (actor.is === 'guardian')) throw new HealthRefused('nothing');
    if (given.consent !== true) throw new HealthRefused('consent');
    if (given.version !== Number(row['consent_version'])) throw new HealthRefused('version');
    const moved = await onSpecialRows(setup.answers, () =>
      db
        .updateTable(setup.answers.id as never)
        .set({ agreed_at: bindWriteValue(setup.answers.columns.get('agreed_at')!, now, at.dialect), confirmed_at: bindWriteValue(setup.answers.columns.get('confirmed_at')!, now, at.dialect) } as never)
        .where(sql.ref(key), '=', row[key] as never)
        .where(sql.ref('agreed_at'), 'is', null)
        .executeTakeFirst(),
    );
    if (Number(moved.numUpdatedRows) !== 1) throw new HealthRefused('nothing');
    await putConsent(db, at.dialect, setup, personKey, row, clock.now);
    return { version: Number(row['consent_version']) };
  });
}

/** "Still right": twelve months more, under the consent as it reads now. */
export async function confirmAnswers(at: { db: Db; dialect: Dialect; setup: HealthSetup; form: { id: string; form: Form } | null; person: Row; own: number; clock: HealthClock }, actor: HealthActor, given: Pick<HealthGiven, 'consent' | 'version'>): Promise<{ version: number }> {
  const { setup, clock } = at;
  const band = bandOf(setup, at.person, at.own, clock);
  mayDecide(band, actor);
  if (band === 'both') throw new HealthRefused('both');
  if (at.form === null) throw new HealthRefused('not-asked');
  const health = at.form.form.definition.health!;
  if (given.consent !== true) throw new HealthRefused('consent');
  if (given.version !== health.version) throw new HealthRefused('version');
  const personKey = String(at.person[setup.people.primaryKey[0]!]);
  const key = setup.answers.primaryKey[0]!;
  await at.db.transaction().execute(async (trx) => {
    const db = trx as unknown as Db;
    const row = await answerOf(db, setup, personKey);
    if (row === null || !filled(row['agreed_at'])) throw new HealthRefused('nothing');
    const language = typeof row['language'] === 'string' ? row['language'] : '';
    const next: Row = {
      consent_version: health.version,
      consent_wording: wordsIn(health.consent, language, at.form!.form.definition.defaultLanguage),
      given_by: actor.is === 'guardian' ? actor.key : null,
      confirmed_at: bindWriteValue(setup.answers.columns.get('confirmed_at')!, new Date(clock.now).toISOString(), at.dialect),
      reminded_at: null,
    };
    const moved = await onSpecialRows(setup.answers, () => db.updateTable(setup.answers.id as never).set(next as never).where(sql.ref(key), '=', row[key] as never).executeTakeFirst());
    // MySQL counts the rows it changed: a second press in the same second changes none, and is no refusal.
    if (Number(moved.numUpdatedRows) !== 1 && (await answerOf(db, setup, personKey)) === null) throw new HealthRefused('nothing');
    await putConsent(db, at.dialect, setup, personKey, { ...row, ...next }, clock.now);
  });
  return { version: health.version };
}

/** Withdrawn: gone at once, from both tables. True when there was anything to withdraw. */
export async function withdrawAnswers(at: { db: Db; setup: HealthSetup; person: Row; own: number; clock: HealthClock }, actor: HealthActor): Promise<boolean> {
  if (!maySee(bandOf(at.setup, at.person, at.own, at.clock), actor)) throw new HealthRefused('self-only');
  const personKey = String(at.person[at.setup.people.primaryKey[0]!]);
  return wipedForGood(at.db, () => at.db.transaction().execute((trx) => dropAnswers(trx as unknown as Db, at.setup, personKey)));
}

// ─── when their time is up ───────────────────────────────────────────────────

/** Why a person's answers go: nothing holds them any more, nobody confirmed them, the second yes never came. */
export type HealthDue = 'ended' | 'unconfirmed' | 'waited';

const dayAfter = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** A stored day, or the day of a stored moment on the business's calendar; null when empty. */
function dayIn(value: unknown, timezone: string, table: ResolvedTable, column: string): string | null {
  if (table.columns.get(column)?.logicalType === 'date') return dayOf(value);
  const at = msOf(value);
  return at === null ? null : localDate(at, timezone);
}

/** The day so many days on from a moment of the row, or of the row it links to; null while there is no such moment (an order not paid yet). */
async function countedDay(db: Db, setup: HealthSetup, table: ResolvedTable, rule: { via?: string | undefined; from: string; days: string | number }, row: Row, clock: HealthClock): Promise<string | null> {
  let from: string | null;
  if (rule.via === undefined) from = dayIn(row[rule.from], clock.timezone, table, rule.from);
  else {
    const target = setup.linked(table, rule.via);
    if (target === null || !target.columns.has(rule.from) || row[rule.via] === null || row[rule.via] === undefined) return null;
    const parent = (await db.selectFrom(target.id as never).select(sql.ref(rule.from).as('at') as never).where(sql.ref(target.primaryKey[0]!), '=', row[rule.via] as never).executeTakeFirst()) as { at?: unknown } | undefined;
    from = dayIn(parent?.at, clock.timezone, target, rule.from);
  }
  const days = typeof rule.days === 'number' ? rule.days : Number(row[rule.days]);
  return from === null || !Number.isInteger(days) || (typeof rule.days === 'string' && (row[rule.days] === null || row[rule.days] === undefined)) ? null : dayAfter(from, days);
}

/**
 * Whether something of the app still holds a person's answers, and if not,
 * the day the last of it ended (null: nothing ever held them).
 */
export async function heldUntil(db: Db, setup: HealthSetup, personKey: string, clock: HealthClock): Promise<{ held: true } | { held: false; ended: string | null }> {
  const today = localDate(clock.now, clock.timezone);
  let last: string | null = null;
  const seen = (day: string): void => {
    if (last === null || day > last) last = day;
  };
  for (const source of setup.word.kept.by) {
    const table = setup.table(source.table);
    // One that cannot be read as written (a column renamed since) is no reason to delete: the months still end it.
    if (table === null || !table.columns.has(source.person)) return { held: true };
    const counted = typeof source.until === 'object' ? source.until : undefined;
    const columns = [...new Set([source.open?.column, source.ended, typeof source.until === 'string' ? source.until : undefined, counted?.via ?? counted?.from, typeof counted?.days === 'string' ? counted.days : undefined])].filter((name): name is string => name !== undefined);
    if (columns.some((name) => !table.columns.has(name))) return { held: true };
    const rows = (await db
      .selectFrom(table.id as never)
      .select(columns.map((name) => sql.ref(name).as(name)) as never)
      .where(sql.ref(source.person), '=', keyValue(setup, personKey) as never)
      .execute()) as Row[];
    for (const row of rows) {
      if (source.until !== undefined) {
        // With `open`, a row in another state holds nothing: a class that was called off, a pack that was given back.
        if (source.open !== undefined && !source.open.in.includes(String(row[source.open.column]))) continue;
        const until = typeof source.until === 'string' ? dayIn(row[source.until], clock.timezone, table, source.until) : await countedDay(db, setup, table, source.until, row, clock);
        if (until === null) continue;
        if (until >= today) return { held: true };
        seen(until);
        continue;
      }
      if (source.open!.in.includes(String(row[source.open!.column]))) return { held: true };
      const ended = msOf(row[source.ended!]);
      if (ended !== null) seen(localDate(ended, clock.timezone));
    }
  }
  return { held: false, ended: last };
}

/** `months` calendar months after a moment, never sooner: when what was confirmed then is over. */
export function monthsAfter(at: number, months: number): number {
  const day = new Date(at);
  day.setUTCDate(1);
  day.setUTCMonth(day.getUTCMonth() + months);
  let end = day.getTime() + (new Date(at).getUTCDate() - 1) * DAY_MS;
  // The 31st of a month that has 30 days is the 1st of the next.
  while (monthsBefore(end - DAY_MS, months) >= at) end -= DAY_MS;
  return end;
}

/** How long before their end a person is asked whether the answers are still right. */
export const REMIND_DAYS = 30;

/**
 * The moment a row's answers go unless somebody says they are still right,
 * when now is the time to ask that; null when it is not, when it was asked
 * already, or when saying so would not keep them (nothing of the app holds
 * them any more, or a second yes is still waited for).
 */
export async function askedStillRight(db: Db, setup: HealthSetup, row: Row, clock: HealthClock): Promise<number | null> {
  if (filled(row['reminded_at']) || !filled(row['agreed_at'])) return null;
  const confirmed = msOf(row['confirmed_at']);
  if (confirmed === null) return null;
  const end = monthsAfter(confirmed, setup.word.kept.months);
  // Answers kept a month alone are asked about halfway, not the day they were given.
  if (clock.now >= end || clock.now < Math.max(end - REMIND_DAYS * DAY_MS, confirmed + (end - confirmed) / 2)) return null;
  return (await heldUntil(db, setup, String(row['person_key']), clock)).held ? end : null;
}

/** Writes down that they were asked, or that they were not after all. True for the one who wrote it: two passes at once ask once. */
export async function markAsked(db: Db, dialect: Dialect, setup: HealthSetup, key: unknown, at: number | null): Promise<boolean> {
  const { answers } = setup;
  const value = at === null ? null : bindWriteValue(answers.columns.get('reminded_at')!, new Date(at).toISOString(), dialect);
  const done = await onSpecialRows(answers, () => {
    const query = db.updateTable(answers.id as never).set({ reminded_at: value } as never).where(sql.ref(answers.primaryKey[0]!), '=', key as never);
    return (at === null ? query : query.where(sql.ref('reminded_at'), 'is', null)).executeTakeFirst();
  });
  return Number(done.numUpdatedRows) === 1;
}

/** Why this row of answers goes now, or null: it stays. */
export async function dueOf(db: Db, setup: HealthSetup, row: Row, clock: HealthClock): Promise<HealthDue | null> {
  const { days, months } = setup.word.kept;
  const given = msOf(row['given_at']) ?? 0;
  if (!filled(row['agreed_at'])) return clock.now >= given + days * DAY_MS ? 'waited' : null;
  const confirmed = msOf(row['confirmed_at']) ?? given;
  if (clock.now >= monthsAfter(confirmed, months)) return 'unconfirmed';
  const held = await heldUntil(db, setup, String(row['person_key']), clock);
  if (held.held) return null;
  // With nothing that ever held them, from the day they were given or last confirmed.
  const from = held.ended ?? localDate(confirmed, clock.timezone);
  return localDate(clock.now, clock.timezone) >= dayAfter(from, days) ? 'ended' : null;
}

/** What a person is shown of their own answers: the questions as they were asked, and what they said. */
export function answersShown(row: Row): { asked: unknown[]; values: Record<string, unknown> } {
  const asked = jsonOf(row['asked']);
  const values = jsonOf(row['values']);
  return { asked: Array.isArray(asked) ? asked : [], values: typeof values === 'object' && values !== null && !Array.isArray(values) ? (values as Record<string, unknown>) : {} };
}
