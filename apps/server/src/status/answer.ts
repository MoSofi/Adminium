// SPDX-License-Identifier: MIT
/**
 * AN ANSWER ON A STATUS PAGE, TAKEN: by whoever holds the link, or noted by
 * staff for somebody who said it at the counter, by phone or in a message.
 *
 * ─── One transaction ──────────────────────────────────────────────────────
 * The move of what is answered is the outer write, so it holds the row; then,
 * still inside it, everything the reader saw is read and drawn again and
 * compared with what they saw (`cards.ts`), the seal made as it was sent is
 * worked out again, the yeses are added up here, and the record with its lines
 * is written. Anything that does not agree undoes the move with it. Two
 * presses at once, an answer against a newer version, an answer against
 * staff taking it back: one of them holds the row, the other finds its state
 * moved on.
 *
 * ─── What comes after ─────────────────────────────────────────────────────
 * The save is told as every save is (mails, rules, rows an app makes from it,
 * live screens), once it has committed. Nothing that hangs from an answer runs
 * inside it: whoever holds the link is a stranger, and what an app makes of
 * the answer is Adminium's to write. A job queued before the save and taken
 * back after the telling tells it again should the server stop in between.
 */
import { createHash } from 'node:crypto';

import { ANSWER_QUESTION_MAX, type AnswerChannel } from '@adminium/manifest';
import { jobsRepo, statusLinksRepo, type MetaDb, type StatusLink } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { sql, type Kysely } from 'kysely';
import { z } from 'zod';

import type { SourceDatabase } from '../connections/manager.js';
import { afterRecordWrite, emitRecordEvent, heardOrigin, publishChildWrite } from '../crud/after-record-write.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { yesNoAsBoolean } from '../crud/yes-no.js';
import { fetchByPk, pkLabel } from '../crud/records.js';
import { fingerprintOf } from '../crud/seal.js';
import type { WriteActor, WriteContext, WriteTarget } from '../crud/write-context.js';
import type { RecordWriteService } from '../crud/write-service.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import type { JobRegistry } from '../jobs/registry.js';
import { tellPostings } from '../ledgers/announce.js';
import { pkOfRowKey, rowKeyOf, type PayableSources } from '../payments/payables.js';
import { maskAddress } from '../public-api/claim-code.js';
import { announceEffects } from '../states/effects.js';
import { agreedByLink, amountText, buttonOf, choosable, drawOpen, lineAmounts, linesOfAsked, micro, parentsOf, readCards, refOf, stillValid, stillWanted, type CardFacts, type CardRows, type CardScope } from './cards.js';
import { statusLinkState } from './links.js';
import type { LiveStatusPage } from './pages.js';

export const ANSWER_TOLD_JOB = 'status.answer-told';

/** How long after an answer the job looks whether it was told. */
const TOLD_AFTER_MS = 120_000;

/** Why an answer was not taken, as the page says it. */
export type AnswerRefusal =
  /** It was answered before. */
  | 'answered'
  /** Something on it is not what was seen. */
  | 'changed'
  /** Another one waits in its place. */
  | 'newer'
  /** Its day has passed. */
  | 'expired'
  /** It was taken back, or no answer is wanted any more. */
  | 'gone'
  /** So much is agreed in person. */
  | 'call';

export type AnswerOutcome = { ok: true } | { ok: false; why: AnswerRefusal };

/** Whose word it is, and how it came. */
export type AnswerBy =
  | { channel: 'link'; link: StatusLink }
  | { channel: Exclude<AnswerChannel, 'link'>; userId: string; userName: string; name: string | null; saidAt: Date };

export interface AnswerDeps {
  meta: MetaDb;
  sources: Pick<PayableSources, 'table' | 'readRow'>;
  writes: () => RecordWriteService;
  /** Absent in a proof that writes without a server: nothing is announced then. */
  app?: FastifyInstance | undefined;
  now?: (() => number) | undefined;
}

/** What a press sends, as the door read it. */
export interface AnswerInput {
  live: LiveStatusPage;
  /** The page's row. */
  row: Row;
  by: AnswerBy;
  scope: CardScope;
  key: Buffer;
  facts: CardFacts;
  zone: string;
  proof: string;
  /** Yes or no to each line that is asked, in their order. */
  choices: readonly boolean[];
  gross: string;
  /** The press's own key: sent again, it is the same answer. */
  press: string;
  request: FastifyRequest | null;
}

/** Thrown inside the save: takes the move back with it. */
class AnswerRefused extends Error {
  constructor(readonly why: AnswerRefusal) {
    super(`not answered: ${why}`);
  }
}

const NOBODY: WriteActor = { kind: 'public', id: null, label: 'Status page' };

/** How a listener and the audit log name whoever wrote: a stranger has no account, so Adminium's status page did. */
const heardActor = (actor: WriteActor) => ({ kind: actor.kind === 'public' ? ('system' as const) : actor.kind, id: actor.id, label: actor.label });

const onceOf = (scope: CardScope, press: string): string => createHash('sha256').update(JSON.stringify(['answer', scope, press]), 'utf8').digest('hex');

const pkOf = (table: ResolvedTable, row: Row): Row => Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));

/** Values for columns the table has, as a write spells them. */
function valuesFor(table: ResolvedTable, values: Row): Row {
  const out: Row = {};
  for (const [name, value] of Object.entries(values)) {
    const column = table.columns.get(name);
    if (column !== undefined) out[name] = value === null || value === undefined ? null : normalizeWriteValue(column, value);
  }
  return out;
}

/** The address the link was last sent to, most of it hidden; null when no message carried it. */
async function lastSentTo(db: Kysely<SourceDatabase>, live: LiveStatusPage, row: Row): Promise<string | null> {
  const box = live.messages;
  if (box === null) return null;
  const { ref } = db.dynamic;
  const found = (await db
    .selectFrom(box.table.id)
    .select([sql`${sql.ref(box.columns.to)}`.as('sent_to')] as never)
    .where(ref(box.columns.status), '=', 'sent' as never)
    .where((eb) => eb.or(box.kinds.map((one) => eb.and([eb(ref(one.row), '=', row[live.table.primaryKey[0]!] as never), eb(ref(box.columns.kind), '=', one.kind as never)]))))
    .orderBy(ref(box.table.primaryKey[0]!), 'desc')
    .limit(1)
    .executeTakeFirst()) as { sent_to?: unknown } | undefined;
  const to = typeof found?.sent_to === 'string' ? found.sent_to.trim() : '';
  if (to === '') return null;
  return to.includes('@') ? maskAddress(to) : `…${to.slice(-3)}`;
}

/** When it was said: what somebody said on the last day still counts when staff note it the day after. */
const saidWhen = (by: AnswerBy, now: number): number => (by.channel === 'link' ? now : by.saidAt.getTime());

/** What every record says of who gave it and how. */
async function howItCame(deps: AnswerDeps, db: Kysely<SourceDatabase>, live: LiveStatusPage, row: Row, by: AnswerBy, now: number): Promise<Row> {
  if (by.channel !== 'link') return { channel: by.channel, said_at: by.saidAt.toISOString(), noted_by: by.userId, name: by.name };
  // Whom of the staff the link was handed to last: they could have opened it too.
  const copied = (await statusLinksRepo(deps.meta).copies(by.link.tokenHash))[0];
  return { channel: 'link', said_at: new Date(now).toISOString(), sent_to: await lastSentTo(db, live, row), copied_at: copied === undefined ? null : new Date(copied.copiedAt).toISOString(), copied_by: copied?.userId ?? null };
}

interface Told {
  table: ResolvedTable;
  row: Row;
}

function contextOf(by: AnswerBy, request: FastifyRequest | null): WriteContext {
  const actor: WriteActor = by.channel === 'link' ? NOBODY : { kind: 'user', id: by.userId, label: by.userName };
  return { origin: by.channel === 'link' ? 'public' : 'dashboard', hops: 0, actor, request, answersDoor: true };
}

/** Tells everybody who hears of saves that a record and its lines are there, and that what they answer moved. */
async function tell(app: FastifyInstance, meta: MetaDb, connectionId: string, context: Pick<WriteContext, 'origin' | 'actor' | 'request'>, made: { record: Told; lines: readonly Told[] }): Promise<void> {
  const { origin, request } = context;
  const actor = context.actor ?? NOBODY;
  const entity = (one: Told) => ({ connectionId, table: one.table.id, pk: pkOf(one.table, one.row), label: pkLabel(one.table, pkOf(one.table, one.row)) });
  for (const line of made.lines) {
    publishChildWrite(app, { connectionId, table: line.table, action: 'create', pk: pkOf(line.table, line.row), row: line.row });
    await emitRecordEvent(app, { connectionId, table: line.table, action: 'create', entity: entity(line), before: null, after: line.row, origin: heardOrigin(origin) });
  }
  // The lines first: what hears of the record may read them.
  await afterRecordWrite(app, { request: actor.kind === 'user' ? request : null, actor: heardActor(actor), meta, connectionId, table: made.record.table, action: 'create', entity: entity(made.record), before: null, after: made.record.row, origin: heardOrigin(origin) });
}

/** The record a press made, when it made one. */
async function recordByPress(db: Kysely<SourceDatabase>, live: LiveStatusPage, once: string): Promise<Row | undefined> {
  return (await db.selectFrom(live.answers!.record.id).selectAll().where(db.dynamic.ref('once'), '=', once as never).executeTakeFirst()) as Row | undefined;
}

/** Whether a record is of this very press: the same thing answered, with the same choices. */
async function sameAnswer(db: Kysely<SourceDatabase>, input: AnswerInput, record: Row): Promise<boolean> {
  const answers = input.live.answers!;
  const { record: names } = answers.word;
  if (record['kind'] !== 'answered' || !input.proof.startsWith(`${refOf(input.key, input.scope, answers.table, { [answers.table.primaryKey[0]!]: record[names.of] })}.`)) return false;
  const { ref } = db.dynamic;
  const lines = (await db.selectFrom(answers.recordLines.id).selectAll().where(ref(names.lines.via), '=', record[answers.record.primaryKey[0]!] as never).orderBy(ref(answers.recordLines.primaryKey[0]!)).execute()) as Row[];
  return lines.length === input.choices.length && lines.every((line, i) => yesNoAsBoolean(line['chosen']) === input.choices[i]);
}

/** Why the thing a proof names is not there to be answered, as it stands now. */
async function whyNot(db: Kysely<SourceDatabase>, input: AnswerInput, now: number): Promise<AnswerRefusal> {
  const answers = input.live.answers!;
  const parents = await parentsOf(db, input.live, input.row);
  const cards = await readCards(db, input.live, parents);
  /** Whatever was asked under these rows, in any state, the latest first. */
  const anyAsked = async (from: Kysely<SourceDatabase>, live: LiveStatusPage): Promise<Row[]> => {
    const key = (answers.from === 'row' ? live.table : live.lines!).primaryKey[0]!;
    if (parents.length === 0) return [];
    return (await from.selectFrom(answers.table.id).selectAll().where(from.dynamic.ref(answers.word.via), 'in', parents.map((one) => one[key]) as never).orderBy(from.dynamic.ref(answers.table.primaryKey[0]!), 'desc').limit(200).execute()) as Row[];
  };
  const named = (rows: CardRows) => input.proof.startsWith(`${refOf(input.key, input.scope, answers.table, rows.asked)}.`);
  const open = cards.open.find(named);
  if (open === undefined) {
    // It left its open states: answered, or another one of the same row took its place, or it was taken back.
    const asked = (await anyAsked(db, input.live)).find((row) => named({ asked: row, parent: {}, lines: [] }));
    if (asked === undefined) return 'gone';
    if (String(asked[answers.word.state.column]) === answers.word.state.to) return 'answered';
    const inItsPlace = cards.open.some((rows) => String(rows.asked[answers.word.via]) === String(asked[answers.word.via]) && stillWanted(answers, rows.parent) && stillValid(answers, rows.asked, now, input.zone));
    return inItsPlace ? 'newer' : 'gone';
  }
  if (!stillWanted(answers, open.parent)) return 'gone';
  return stillValid(answers, open.asked, saidWhen(input.by, now), input.zone) ? 'changed' : 'expired';
}

/** Leaves word that a record is about to be made, for a server that stops before it has told anybody; hands back how to take it away. */
async function toldLater(deps: AnswerDeps, live: LiveStatusPage, by: AnswerBy, once: string, moved: { row: string; from: string } | null): Promise<() => Promise<unknown>> {
  const { table, record, recordLines, word } = live.answers!;
  const payload = { connectionId: live.connectionId, installId: live.installId, page: live.page.id, table: table.id, moved, record: record.id, recordLines: recordLines.id, via: word.record.lines.via, state: word.state.column, once, staff: by.channel !== 'link' };
  const add = () => jobsRepo(deps.meta).enqueue({ kind: ANSWER_TOLD_JOB, payload, dedupeKey: `${ANSWER_TOLD_JOB}:${once}`, maxAttempts: 10, runAt: Date.now() + TOLD_AFTER_MS });
  // The same press sent twice at once: the second finds the first one's.
  const job = await add().catch(add);
  return () => jobsRepo(deps.meta).cancel(job.id);
}

/** Takes one answer, or says why not. Everything the reader saw is judged again under the row's lock. */
export async function takeAnswer(deps: AnswerDeps, input: AnswerInput): Promise<AnswerOutcome> {
  const { live, by, key, scope, facts } = input;
  const answers = live.answers;
  if (answers === null) return { ok: false, why: 'gone' };
  const { word } = answers;
  const now = (deps.now ?? Date.now)();
  const found = await deps.sources.table(live.connectionId, answers.table.id);
  if (found === null) return { ok: false, why: 'gone' };
  const { target } = found;
  const db = target.db;
  const once = onceOf(scope, input.press);
  // The same press again: its answer stands, and the page shows it. Its key brought along for anything else is no answer.
  const again = await recordByPress(db, live, once);
  if (again !== undefined) return (await sameAnswer(db, input, again)) ? { ok: true } : { ok: false, why: await whyNot(db, input, now) };

  const draw = (rows: CardRows) => drawOpen(live, rows, facts, { key, scope, picture: () => '' });
  const named = (await readCards(db, live, await parentsOf(db, live, input.row))).open.find((rows) => draw(rows)?.proof === input.proof);
  if (named === undefined) return { ok: false, why: await whyNot(db, input, now) };
  const from = String(named.asked[word.state.column]);
  const seal = answers.table.table.columns.find((column) => column.name === word.seal)?.stamp?.set;
  const context = contextOf(by, input.request);
  const pk = pkOf(answers.table, named.asked);
  const made: { record: Told | null; lines: Told[] } = { record: null, lines: [] };
  /** What follows the record's own saves, for when the answer is committed: nobody hears of one that is taken back. */
  const follows: (() => Promise<void>)[] = [];
  const afterCommit = { db, add: (run: () => Promise<void>) => void follows.push(run) };
  const how = await howItCame(deps, db, live, input.row, by, now);

  /** The record and its lines, written as Adminium inside the answer's own transaction. */
  const write = async (within: Kysely<SourceDatabase>, asked: Row): Promise<void> => {
    // An attempt that is made again starts with nothing made.
    made.record = null;
    made.lines = [];
    follows.length = 0;
    const page = await fetchByPk(within, live.table, pkOf(live.table, input.row));
    // The link as it is now: staff may have ended it since it was opened.
    const link = by.channel === 'link' ? await statusLinksRepo(deps.meta).byHash(by.link.tokenHash) : null;
    if (page === undefined || (by.channel === 'link' && (link === null || statusLinkState(live, page, link, now) !== 'open'))) throw new AnswerRefused('gone');
    const parent = (await parentsOf(within, live, page)).find((one) => String(one[(answers.from === 'row' ? live.table : live.lines!).primaryKey[0]!]) === String(asked[word.via]));
    if (parent === undefined || !stillWanted(answers, parent)) throw new AnswerRefused('gone');
    if (!stillValid(answers, asked, saidWhen(by, now), input.zone)) throw new AnswerRefused('expired');
    const parents = answers.from === 'row' ? live.table : live.lines!;
    const parentKey = parent[parents.primaryKey[0]!];
    // Two of them answered at once under one row are counted one after the other where a limit is on their sum.
    if (answers.upTo !== null && target.dialect !== 'sqlite') await within.selectFrom(parents.id).select(within.dynamic.ref(parents.primaryKey[0]!)).where(within.dynamic.ref(parents.primaryKey[0]!), '=', parentKey as never).forUpdate().execute();
    const byLink = (await agreedByLink(within, answers, [parentKey])).get(String(parentKey)) ?? 0n;
    const rows: CardRows = { asked, parent, lines: await linesOfAsked(within, answers, asked, target.dialect !== 'sqlite'), byLink };
    // The card as it was seen, drawn again from the rows as they are held.
    const card = draw(rows);
    if (card === null || card.proof !== input.proof) throw new AnswerRefused('changed');
    if (typeof seal !== 'object' || !('hashOf' in seal) || (await fingerprintOf(within, live.view, answers.table, asked, seal.hashOf, facts.currency)) !== String(asked[word.seal] ?? '')) throw new AnswerRefused('changed');

    const asks = rows.lines.filter((line) => choosable(answers, line));
    if (asks.length !== input.choices.length) throw new AnswerRefused('changed');
    const total = { net: 0n, tax: 0n, gross: 0n };
    const judged = asks.map((line, i) => {
      const adds = lineAmounts(answers, line)!;
      if (input.choices[i] === true) for (const part of ['net', 'tax', 'gross'] as const) total[part] += adds[part];
      return { line, adds, chosen: input.choices[i] === true };
    });
    // Added up here from the stored rows: what the page showed must come to the same.
    if (total.gross !== micro(input.gross)) throw new AnswerRefused('changed');
    // Less than nothing is a page that lets a deduction be chosen by itself: settled in person.
    if (total.gross < 0n) throw new AnswerRefused('call');
    if (by.channel === 'link') {
      if (facts.upTo !== null && total.gross > 0n && total.gross + byLink > facts.upTo) throw new AnswerRefused('call');
      // Nor does the holder of a link take what is taken off and leave a part of what it was taken off for.
      if (judged.some((one) => one.chosen && one.adds.gross < 0n) && judged.some((one) => !one.chosen)) throw new AnswerRefused('call');
    }

    const yes = judged.filter((one) => one.chosen).length;
    const recordTarget: WriteTarget = { ...target, table: answers.record, db: within };
    const record = await deps.writes().create({
      target: recordTarget,
      context,
      announce: () => Promise.resolve(),
      afterCommit,
      values: valuesFor(answers.record, {
        ...how,
        kind: 'answered',
        [word.record.row]: asked[word.via],
        [word.record.of]: asked[answers.table.primaryKey[0]!],
        version: asked[word.version],
        seal: asked[word.seal],
        net: word.lines.net === undefined ? null : amountText(total.net),
        tax: word.lines.tax === undefined ? null : amountText(total.tax),
        gross: amountText(total.gross),
        currency: card.currency,
        lines_yes: yes,
        lines_no: judged.length - yes,
        // The very words that were pressed. Saying no to everything makes no contract, and staff press no such button.
        button: by.channel === 'link' && yes > 0 ? buttonOf(answers, facts.language, total.gross === 0n) : null,
        language: by.channel === 'link' ? facts.language : null,
        once,
      }),
    });
    made.record = { table: answers.record, row: record };
    for (const { line, adds, chosen } of judged) {
      const row = await deps.writes().create({
        target: { ...target, table: answers.recordLines, db: within },
        context,
        announce: () => Promise.resolve(),
        afterCommit,
        values: valuesFor(answers.recordLines, {
          [word.record.lines.via]: record[answers.record.primaryKey[0]!],
          [word.record.lines.of]: line[answers.lines.primaryKey[0]!],
          chosen,
          title: String(line[word.lines.title] ?? '').slice(0, 200),
          net: word.lines.net === undefined ? null : amountText(adds.net),
          tax: word.lines.tax === undefined ? null : amountText(adds.tax),
          gross: amountText(adds.gross),
        }),
      });
      made.lines.push({ table: answers.recordLines, row });
    }
  };

  const settled = await toldLater(deps, live, by, once, { row: rowKeyOf(answers.table, named.asked), from });
  try {
    const outcome = await deps.writes().update({
      target: { ...target, committedReads: true },
      pk,
      values: { [word.state.column]: word.state.to },
      before: named.asked,
      // The app's own move, made by Adminium for whoever answered: the roles the move is kept for do not stop it.
      context: { ...context, declared: { from, to: word.state.to } },
      refine: (query) => query.where(db.dynamic.ref(word.state.column) as never, 'in', [...word.state.open] as never) as never,
      skipIfNone: true,
      children: {
        names: () => Promise.resolve([]),
        write: async (within, after) => {
          await write(within, after);
          return [];
        },
      },
      announce: async (saved) => {
        if (saved.count === 0 || made.record === null) return;
        const { app } = deps;
        if (app === undefined) {
          for (const follow of follows) await follow();
          return;
        }
        const told = { connectionId: live.connectionId, view: target.view, origin: context.origin, request: input.request, actor: context.actor ?? NOBODY };
        await tell(app, deps.meta, live.connectionId, context, { record: made.record, lines: made.lines });
        for (const follow of follows) await follow();
        await afterRecordWrite(app, {
          request: by.channel === 'link' ? null : input.request,
          actor: heardActor(told.actor),
          meta: deps.meta,
          connectionId: live.connectionId,
          table: answers.table,
          action: 'update',
          entity: { connectionId: live.connectionId, table: answers.table.id, pk, label: pkLabel(answers.table, pk) },
          before: saved.before ?? named.asked,
          after: saved.after,
          origin: heardOrigin(context.origin),
        });
        await announceEffects(app, { ...told, effects: saved.effects } as never);
        await tellPostings(app, { ...told, postings: saved.postings } as never);
      },
    });
    if (outcome.count > 0) {
      await settled();
      return { ok: true };
    }
  } catch (error) {
    // Saved, and only the telling failed: the job is left to say it. Or the same press, sent twice at once, was
    // taken the other time: whoever took it tells it, and the job stays theirs.
    const saved = await recordByPress(db, live, once);
    if (saved !== undefined) {
      if (made.record !== null && !(error instanceof AnswerRefused)) input.request?.log.warn({ err: error }, 'status page: an answer was saved, and is told again by its job');
      return (await sameAnswer(db, input, saved)) ? { ok: true } : { ok: false, why: 'answered' };
    }
    await settled();
    if (!(error instanceof AnswerRefused)) throw error;
    // Somebody else's answer may have been the reason it looks changed.
    return { ok: false, why: error.why === 'changed' ? await whyNot(db, input, now) : error.why };
  }
  // Nothing moved: its state was no longer open when the row was held. The same press, sent twice at once, is one answer.
  const taken = await recordByPress(db, live, once);
  if (taken !== undefined) return (await sameAnswer(db, input, taken)) ? { ok: true } : { ok: false, why: 'answered' };
  await settled();
  return { ok: false, why: await whyNot(db, input, now) };
}

/** Finds the row a ref on a page names, among those it was drawn with; null for one of anything else. */
export async function parentByRef(db: Kysely<SourceDatabase>, live: LiveStatusPage, row: Row, ref: string, reader: { key: Buffer; scope: CardScope }): Promise<Row | null> {
  if (live.answers === null) return null;
  const table = live.answers.from === 'row' ? live.table : live.lines!;
  return (await parentsOf(db, live, row)).find((one) => refOf(reader.key, reader.scope, table, one) === ref) ?? null;
}

export interface WordInput {
  live: LiveStatusPage;
  row: Row;
  parent: Row;
  by: AnswerBy;
  scope: CardScope;
  kind: 'call' | 'question';
  text: string | null;
  language: string;
  press: string;
  request: FastifyRequest | null;
}

/** Whether this very word was kept already; false when its press was one for something else, null when it is new. */
export async function wordHeld(deps: AnswerDeps, input: WordInput): Promise<boolean | null> {
  const answers = input.live.answers!;
  const found = await deps.sources.table(input.live.connectionId, answers.record.id);
  const held = found === null ? undefined : await recordByPress(found.target.db, input.live, onceOf(input.scope, input.press));
  if (held === undefined) return null;
  const parents = answers.from === 'row' ? input.live.table : input.live.lines!;
  return held['kind'] === input.kind && String(held[answers.word.record.row]) === String(input.parent[parents.primaryKey[0]!]);
}

/** Keeps that somebody asks to be called, or asks a question, about one row. Moves nothing. */
export async function takeWord(deps: AnswerDeps, input: WordInput): Promise<void> {
  const { live, by } = input;
  const answers = live.answers!;
  const now = (deps.now ?? Date.now)();
  const found = await deps.sources.table(live.connectionId, answers.record.id);
  if (found === null) return;
  const once = onceOf(input.scope, input.press);
  if ((await recordByPress(found.target.db, live, once)) !== undefined) return;
  const parents = answers.from === 'row' ? live.table : live.lines!;
  const context = contextOf(by, input.request);
  const settled = await toldLater(deps, live, by, once, null);
  let kept = false;
  await deps.writes().create({
    target: found.target,
    context,
    values: valuesFor(answers.record, {
      ...(await howItCame(deps, found.target.db, live, input.row, by, now)),
      kind: input.kind,
      [answers.word.record.row]: input.parent[parents.primaryKey[0]!],
      question: input.kind === 'question' ? (input.text ?? '').slice(0, ANSWER_QUESTION_MAX) : null,
      language: by.channel === 'link' ? input.language : null,
      once,
    }),
    announce: async (record) => {
      kept = true;
      if (deps.app !== undefined) await tell(deps.app, deps.meta, live.connectionId, context, { record: { table: answers.record, row: record }, lines: [] });
    },
  }).catch(async (error: unknown) => {
    // Kept, and only the telling failed, or the same press at once was kept the other time: the job stays.
    if (!kept && (await recordByPress(found.target.db, live, once)) === undefined) {
      await settled();
      throw error;
    }
    kept = false;
  });
  if (kept) await settled();
}

const toldPayload = z
  .object({
    connectionId: z.string(),
    installId: z.string(),
    page: z.string(),
    table: z.string(),
    /** The row that was answered, and the state it left; null for a call or a question, which move nothing. */
    moved: z.object({ row: z.string(), from: z.string() }).strict().nullable(),
    record: z.string(),
    recordLines: z.string(),
    via: z.string(),
    state: z.string(),
    once: z.string(),
    staff: z.boolean(),
  })
  .strict();

/** Tells an answer whose server stopped between saving it and telling it. An answer that was never saved ends it. */
export async function tellAnswer(deps: Pick<AnswerDeps, 'meta' | 'sources' | 'app'>, payload: z.infer<typeof toldPayload>): Promise<{ told: boolean }> {
  const { app, sources, meta } = deps;
  if (app === undefined) return { told: false };
  const { connectionId } = payload;
  const [asked, record, lines] = [await sources.table(connectionId, payload.table), await sources.table(connectionId, payload.record), await sources.table(connectionId, payload.recordLines)];
  if (asked === null || record === null || lines === null) return { told: false };
  const { db } = record.target;
  const row = (await db.selectFrom(record.table.id).selectAll().where(db.dynamic.ref('once'), '=', payload.once as never).executeTakeFirst()) as Row | undefined;
  if (row === undefined) return { told: false };
  const below = (await db.selectFrom(lines.table.id).selectAll().where(db.dynamic.ref(payload.via), '=', row[record.table.primaryKey[0]!] as never).orderBy(db.dynamic.ref(lines.table.primaryKey[0]!)).execute()) as Row[];
  const context = { origin: payload.staff ? ('dashboard' as const) : ('public' as const), actor: NOBODY, request: null };
  await tell(app, meta, connectionId, context, { record: { table: record.table, row }, lines: below.map((one) => ({ table: lines.table, row: one })) });
  const { moved } = payload;
  if (moved === null) return { told: true };
  const pk = pkOfRowKey(asked.table, moved.row);
  const after = pk === null ? undefined : await fetchByPk(asked.target.db, asked.table, pk);
  if (pk !== null && after !== undefined) {
    await afterRecordWrite(app, { request: null, actor: heardActor(NOBODY), meta, connectionId, table: asked.table, action: 'update', entity: { connectionId, table: asked.table.id, pk, label: pkLabel(asked.table, pk) }, before: { ...after, [payload.state]: moved.from }, after, origin: heardOrigin(context.origin) });
  }
  return { told: true };
}

export function registerAnswerToldHandler(registry: JobRegistry, deps: () => Pick<AnswerDeps, 'meta' | 'sources' | 'app'>): void {
  registry.registerJobHandler(ANSWER_TOLD_JOB, toldPayload, async (payload) => tellAnswer(deps(), payload), { internal: true });
}
