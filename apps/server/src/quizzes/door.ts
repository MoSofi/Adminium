// SPDX-License-Identifier: MIT
/**
 * THE QUIZ DOOR (plan 92, LA4): a student's goes at a quiz, made, moved and
 * scored by Adminium alone.
 *
 * Asked through a person's own session (`routes/public/quiz.ts`), of a host
 * row they read. What it holds:
 *
 *  - ONE OPEN GO AT A TIME. A start while one is open answers that one; two
 *    starts at once make one row (the attempts table's unique set on host,
 *    person and number; the loser reads the winner's).
 *  - THE TRIES ARE COUNTED AT START. Every go but a void one counts; staff
 *    voiding one frees a try.
 *  - THE COPY IS FIXED AT START. The questions are drawn (pools, the host's
 *    draw) from the form's PUBLISHED copy, their key with them, and kept in
 *    Adminium's own store: a publish after the start changes nothing of it.
 *    Its hash is kept on the row.
 *  - THE CLOCK IS THE SERVER'S. The end is set at start: the time limit
 *    stretched by the student's extra time, never past the close (or their
 *    extension's). Saves stop at the end; a hand-in is taken up to
 *    {@link QUIZ_GRACE_MS} past it (a slow network), never later. A go left
 *    open past that is handed in with what was saved, at the next read.
 *  - THE KEY NEVER LEAVES. Questions go out without it; a result shows which
 *    answers were right, and the right ones, only by the host's reveal rule.
 *
 * Every write is the quiz door's (`origin: 'quiz'`), through the write
 * service: the app's hooks, the audit and the live screens see it as any.
 */
import { randomInt } from 'node:crypto';

import { drawQuiz, formDefinitionSchema, quizAnswersIssue, quizKeyIssues, quizKeySchema, scoreQuiz, type FormDefinition, type QuizAnswers, type QuizCopy, type QuizKey, type QuizKeyEntry } from '@adminium/add-on-contracts/forms';
import { QUIZ_REVEALS, type QuizReveal } from '@adminium/manifest';
import { quizStoreRepo, type MetaDb } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { listRuleMadeRow, sampleListsNaming } from '../apps/sample-ledger.js';
import { afterRecordWrite } from '../crud/after-record-write.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';
import type { Dialect } from '@adminium/engine';

import type { WriteActor, WriteContext } from '../crud/write-context.js';
import type { RecordWriteService } from '../crud/write-service.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import { ConflictError, ValidationFailedError } from '../errors.js';
import { jsonOf } from '../forms/catalog.js';
import { rowKeyOf } from '../payments/payables.js';
import { hashOf } from './keys.js';
import type { QuizSetup } from './word.js';

/** A copy as kept: the questions drawn, their key, the pass mark, and the language the form was written in. */
type KeptCopy = QuizCopy & { language: string | null };

/** How long past its end a hand-in is still taken: a network slower than the clock. */
export const QUIZ_GRACE_MS = 30_000;
/** The most goes one person's quiz lists. */
const ATTEMPTS_LISTED = 50;

export const QUIZ_ACTOR = { kind: 'system', id: null, label: 'Quizzes' } as const satisfies WriteActor;
const context = (): WriteContext => ({ origin: 'quiz', hops: 0, actor: QUIZ_ACTOR, request: null });

/** Why a quiz cannot be started, handed in or saved now: the page says it in the reader's language. */
export type QuizRefusal = 'not-open' | 'closed' | 'no-tries' | 'unavailable' | 'time-up' | 'sign-in-again' | 'not-open-attempt';

export class QuizRefused extends Error {
  constructor(readonly reason: QuizRefusal) {
    super(reason);
  }
}

export interface QuizDoorDeps {
  meta: MetaDb;
  writes: RecordWriteService;
  /** For the audit and the live screens; absent in a test that needs neither. */
  app?: FastifyInstance | undefined;
  /** A number in [0, 1); a strong one unless a test fixes it. */
  random?: () => number;
}

/** One person's quiz on one host row, as the door asks it. */
export interface QuizAt {
  connectionId: string;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  view: SnapshotView;
  timezone?: string | undefined;
  setup: QuizSetup;
  /** The host row, read as the person's session reads it. */
  hostRow: Row;
  /** The person's key, as the attempts' person column holds it. */
  person: unknown;
  /** When the person's session ends at the latest; null when it slides with no cap known. */
  sessionEnds: number | null;
  now: number;
}

export interface QuizRules {
  attempts: number;
  minutes: number | null;
  opensAt: number | null;
  /** The close for this person: the host's, or their extension's when later. */
  closesAt: number | null;
  /** The close for everyone: the host's, or the latest extension granted. */
  closesForAll: number | null;
  draw: number | null;
  reveal: QuizReveal;
}

export interface AttemptView {
  n: number;
  state: string;
  startedAt: string | null;
  endsAt: string | null;
  handedInAt: string | null;
}

/**
 * A moment a column holds, in ms; null for none. Read as the engine reads its
 * own (`crud/instants.ts`): a zoned text is that instant; a zone-less one (a
 * SQLite wall time) is this server's clock, the clock it was written on.
 */
export function momentOf(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.getTime();
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)) {
    const at = Date.parse(text);
    return Number.isNaN(at) ? null : at;
  }
  const wall = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?$/.exec(text);
  if (wall === null) return null;
  const at = new Date(Number(wall[1]), Number(wall[2]) - 1, Number(wall[3]), Number(wall[4]), Number(wall[5]), Number(wall[6] ?? 0), Number((wall[7] ?? '0').slice(0, 3).padEnd(3, '0')));
  return Number.isNaN(at.getTime()) ? null : at.getTime();
}

const iso = (at: number | null): string | null => (at === null ? null : new Date(at).toISOString());
const whole = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : null;
};
const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 't' || value === 'true';

export function createQuizDoor(deps: QuizDoorDeps) {
  const store = quizStoreRepo(deps.meta);
  const random = deps.random ?? (() => randomInt(0, 2 ** 32) / 2 ** 32);

  const ref = (db: Kysely<SourceDatabase>, column: string) => db.dynamic.ref(column);
  const hostKey = (at: QuizAt): unknown => at.hostRow[at.setup.host.primaryKey[0]!];
  /** The host's link into the add-on's forms (the word's `form`, a column of the host); null when it names none. */
  const formKey = (at: QuizAt): string | null => {
    const value = at.hostRow[at.setup.word.form];
    return value === null || value === undefined || value === '' ? null : String(value);
  };

  /** The person's rows of a table where `person` is them (and `host` is this host, when named). */
  const rowsOf = async (at: QuizAt, table: ResolvedTable, person: string, also: Record<string, unknown> = {}, limit = ATTEMPTS_LISTED): Promise<Row[]> => {
    let query = at.db.selectFrom(table.id).selectAll().where(ref(at.db, person), '=', at.person as never);
    for (const [column, value] of Object.entries(also)) query = query.where(ref(at.db, column), '=', value as never);
    return (await query.limit(limit).execute()) as Row[];
  };

  /** The value a row's path of links ends on: `via` from `row`, one table at a time. */
  const along = async (at: QuizAt, table: ResolvedTable, row: Row, via: readonly string[]): Promise<unknown> => {
    let here: ResolvedTable | null = table;
    let current: Row | null = row;
    for (let step = 0; step < via.length; step += 1) {
      const column = via[step]!;
      if (here === null || current === null) return null;
      const value: unknown = current[column];
      if (step === via.length - 1) return value;
      if (value === null || value === undefined) return null;
      const from: ResolvedTable = here;
      const hop = at.view.model.relations.find((r) => r.through === null && r.from.tableId === from.id && r.from.columns.length === 1 && r.from.columns[0] === column && r.to.columns.length === 1);
      const next = hop === undefined ? null : at.view.linkTable(hop.to.tableId);
      if (hop === undefined || next === null) return null;
      current = ((await at.db.selectFrom(next.id).selectAll().where(ref(at.db, hop.to.columns[0]!), '=', value as never).limit(1).executeTakeFirst()) as Row | undefined) ?? null;
      here = next;
    }
    return null;
  };

  /** The extra time staff set for the person (a percentage), the largest found; 0 for none. */
  const extraTimeOf = async (at: QuizAt): Promise<number> => {
    const from = at.setup.word.extraTimeFrom;
    if (from === undefined) return 0;
    const table = at.setup.table(from.table);
    if (table === null) return 0;
    const wanted = at.hostRow[from.equals];
    let most = 0;
    for (const row of await rowsOf(at, table, from.person)) {
      if (String(await along(at, table, row, from.via)) !== String(wanted)) continue;
      const extra = whole(row[from.column]);
      if (extra !== null && extra > most) most = Math.min(extra, 400);
    }
    return most;
  };

  /** The latest `until` of the extensions granted on this host: the person's alone, or everyone's. */
  const extensionUntil = async (at: QuizAt, everyone: boolean): Promise<number | null> => {
    const ext = at.setup.word.extension;
    if (ext === undefined) return null;
    const table = at.setup.table(ext.table);
    if (table === null) return null;
    let query = at.db.selectFrom(table.id).selectAll().where(ref(at.db, ext.host), '=', hostKey(at) as never);
    if (!everyone) query = query.where(ref(at.db, ext.person), '=', at.person as never);
    if (ext.while !== undefined) query = query.where(ref(at.db, ext.while.column), 'in', ext.while.in as never);
    let latest: number | null = null;
    for (const row of (await query.limit(500).execute()) as Row[]) {
      const until = momentOf(row[ext.until]);
      if (until !== null && (latest === null || until > latest)) latest = until;
    }
    return latest;
  };

  async function rulesOf(at: QuizAt): Promise<QuizRules> {
    const rules = at.setup.word.rules;
    const read = (column: string | undefined): unknown => (column === undefined ? null : at.hostRow[column]);
    const opens = momentOf(read(rules.opens));
    const live = momentOf(read(rules.openedLive));
    const closes = momentOf(read(rules.closes));
    const mine = await extensionUntil(at, false);
    const anyone = await extensionUntil(at, true);
    const later = (a: number | null, b: number | null): number | null => (a === null ? null : b === null ? a : Math.max(a, b));
    const reveal = read(rules.reveal);
    return {
      attempts: Math.max(0, whole(read(rules.attempts)) ?? 1),
      minutes: ((minutes) => (minutes === null || minutes <= 0 ? null : minutes))(whole(read(rules.minutes))),
      // Staff "open now" opens it before its time.
      opensAt: live !== null && (opens === null || live < opens) ? live : opens,
      closesAt: later(closes, mine),
      closesForAll: later(closes, anyone),
      draw: ((draw) => (draw === null || draw <= 0 ? null : draw))(whole(read(rules.draw))),
      reveal: (QUIZ_REVEALS as readonly unknown[]).includes(reveal) ? (reveal as QuizReveal) : 'after_close',
    };
  }

  const attemptsOf = async (at: QuizAt): Promise<Row[]> => {
    const word = at.setup.word;
    const rows = await rowsOf(at, at.setup.attempts, word.person, { [word.host]: hostKey(at) });
    return rows.sort((a, b) => (whole(a[word.number]) ?? 0) - (whole(b[word.number]) ?? 0));
  };

  const viewOf = (at: QuizAt, row: Row): AttemptView => {
    const word = at.setup.word;
    return {
      n: whole(row[word.number]) ?? 0,
      state: String(row[word.state]),
      startedAt: iso(momentOf(row[word.started])),
      endsAt: iso(momentOf(row[word.ends])),
      handedInAt: iso(momentOf(row[word.handedIn])),
    };
  };

  const nameOf = (at: QuizAt, row: Row) => ({ connectionId: at.connectionId, app: at.setup.app, attemptTable: at.setup.attempts.id, attemptKey: rowKeyOf(at.setup.attempts, row) });
  const pkOf = (table: ResolvedTable, row: Row): Row => Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));
  const prepared = (table: ResolvedTable, values: Row): Row => {
    const out: Row = {};
    for (const [column, value] of Object.entries(values)) {
      const resolved = table.columns.get(column);
      if (resolved !== undefined) out[column] = value === null ? null : normalizeWriteValue(resolved, value);
    }
    return out;
  };
  const target = (at: QuizAt, table: ResolvedTable) => ({ connectionId: at.connectionId, view: at.view, table, db: at.db, dialect: at.dialect, timezone: at.timezone });
  const announced = (at: QuizAt, table: ResolvedTable, action: 'create' | 'update') => async (row: Row, before: Row | null = null): Promise<void> => {
    if (deps.app === undefined) return;
    const pk = pkOf(table, row);
    await afterRecordWrite(deps.app, {
      request: null,
      actor: QUIZ_ACTOR,
      meta: deps.meta,
      connectionId: at.connectionId,
      table,
      action,
      entity: { connectionId: at.connectionId, table: table.id, pk, label: pkLabel(table, pk) },
      before,
      after: row,
      // To the rules, the quiz door's write is the server's own, as a membership's is.
      origin: 'schedule',
    });
  };
  const update = async (at: QuizAt, table: ResolvedTable, row: Row, values: Row): Promise<void> => {
    await deps.writes.update({ target: target(at, table), pk: pkOf(table, row), values: prepared(table, values), context: context(), before: row, announce: async (outcome) => (outcome.after === null ? undefined : announced(at, table, 'update')(outcome.after, outcome.before)) });
  };
  const reread = async (at: QuizAt, row: Row): Promise<Row> =>
    ((await at.db.selectFrom(at.setup.attempts.id).selectAll().where((eb) => eb.and(at.setup.attempts.primaryKey.map((column) => eb(ref(at.db, column), '=', row[column] as never)))).executeTakeFirst()) as Row | undefined) ?? row;

  /** The copy an attempt was drawn, as kept; null when none was kept. */
  const copyOf = async (at: QuizAt, row: Row): Promise<{ copy: KeptCopy; answers: QuizAnswers; graded: Record<string, number> } | null> => {
    const draw = await store.drawOf(nameOf(at, row));
    if (draw === null) return null;
    return {
      copy: JSON.parse(draw.copy) as KeptCopy,
      answers: draw.answers === null ? {} : (JSON.parse(draw.answers) as QuizAnswers),
      graded: draw.graded === null ? {} : (JSON.parse(draw.graded) as Record<string, number>),
    };
  };

  /**
   * Hands in a go with these answers and scores it: the row moves to handed
   * in, then to scored unless a question waits for a person's mark. The
   * forms add-on keeps the answers as a row of its own, scored where its
   * answers table has the columns. Twice is once: a go already handed in is
   * left as it is. `late`: nobody handed it in, its time ran out.
   */
  const handIn = async (at: QuizAt, row: Row, answers: QuizAnswers, late = false): Promise<Row> => {
    const word = at.setup.word;
    if (String(row[word.state]) !== 'open') return row;
    const kept = await copyOf(at, row);
    const copy: KeptCopy = kept?.copy ?? { questions: [], key: {}, pass: null, language: null };
    const scored = scoreQuiz(copy, answers, kept?.graded ?? {});
    await store.saveAnswers(nameOf(at, row), JSON.stringify(answers), at.now);
    const answerKey = await keepAnswer(at, copy, answers, scored, whole(row[word.number]));
    if (late && answerKey !== null) await ofTheSample(at, row, answerKey);
    const handed: Row = {
      [word.state]: 'handed_in',
      [word.handedIn]: iso(at.now),
      [word.score]: scored.score,
      [word.scoreOf]: scored.scoreOf,
      ...(word.essayWaiting === undefined ? {} : { [word.essayWaiting]: scored.waiting.length > 0 }),
      ...(word.kept === undefined ? {} : { [word.kept]: answers }),
      ...(word.passed === undefined ? {} : { [word.passed]: scored.passed }),
      ...(word.answers === undefined || answerKey === null ? {} : { [word.answers]: answerKey }),
    };
    await update(at, at.setup.attempts, row, handed);
    let now = await reread(at, row);
    if (scored.waiting.length === 0) {
      await update(at, at.setup.attempts, now, { [word.state]: 'scored' });
      now = await reread(at, now);
    }
    return now;
  };

  /**
   * How a go went, in the columns a forms add-on's answers table may have
   * (plan 92 CR-FORMS-2): the score, what it was out of, which go it was, its
   * pass (empty while a question waits, or with no pass mark) and whether a
   * question waits for a person. A table without one keeps the rest.
   */
  const howItWent = (table: ResolvedTable, scored: ReturnType<typeof scoreQuiz>, number: number | null): Row => ({
    ...(table.columns.has('score') ? { score: scored.score } : {}),
    ...(table.columns.has('score_of') ? { score_of: scored.scoreOf } : {}),
    ...(table.columns.has('attempt') && number !== null ? { attempt: number } : {}),
    ...(table.columns.has('passed') ? { passed: scored.passed } : {}),
    ...(table.columns.has('essay_waiting') ? { essay_waiting: scored.waiting.length > 0 } : {}),
  });

  /** The answers as the forms add-on keeps them: a row of its answers table, scored where it has the columns. */
  const keepAnswer = async (at: QuizAt, copy: KeptCopy, answers: QuizAnswers, scored: ReturnType<typeof scoreQuiz>, number: number | null): Promise<string | null> => {
    const forms = at.setup.forms;
    const form = formKey(at);
    const table = forms === null ? null : at.view.linkTable(forms.answers);
    if (forms === null || table === null || form === null) return null;
    const values: Row = {
      form_id: form,
      submitted_at: iso(at.now),
      language: copy.language ?? 'en-US',
      values: answers,
      confirm: 'none',
      ...howItWent(table, scored, number),
    };
    let made: Row | null = null;
    await deps.writes.create({
      target: target(at, table),
      values: prepared(table, values),
      context: context(),
      announce: async (row) => {
        made = row;
        await announced(at, table, 'create')(row);
      },
    });
    return made === null ? null : rowKeyOf(table, made);
  };

  /** The answers row the clock kept for a sample go, entered in that go's lists: nobody wrote it by hand. */
  const ofTheSample = async (at: QuizAt, row: Row, answerKey: string): Promise<void> => {
    const answers = at.setup.forms === null ? null : at.view.linkTable(at.setup.forms.answers);
    if (answers === null || answers.primaryKey.length !== 1) return;
    try {
      const lists = await sampleListsNaming(deps.meta, at.db, at.connectionId, at.setup.attempts, pkOf(at.setup.attempts, row));
      await listRuleMadeRow(deps.meta, { connectionId: at.connectionId, db: at.db, dialect: at.dialect, table: answers }, { [answers.primaryKey[0]!]: answerKey }, lists, at.now);
    } catch {
      // Not entered, it keeps the sample's quiz: never what stops a go from being handed in.
    }
  };

  /** Every open go past its end and the grace, handed in with what was saved: the next read closes it. */
  const settleLate = async (at: QuizAt, rows: Row[]): Promise<Row[]> => {
    const word = at.setup.word;
    const out: Row[] = [];
    for (const row of rows) {
      const ends = momentOf(row[word.ends]);
      if (String(row[word.state]) === 'open' && ends !== null && at.now > ends + QUIZ_GRACE_MS) {
        const kept = await copyOf(at, row);
        out.push(await handIn(at, row, kept?.answers ?? {}, true));
      } else out.push(row);
    }
    return out;
  };

  /** Whether a quiz's form row and its host row are both sample rows still. */
  const bothSample = async (at: QuizAt, formsTable: ResolvedTable, formRow: Row): Promise<boolean> => {
    const keyOf = (table: ResolvedTable, row: Row): Row => Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));
    if ((await sampleListsNaming(deps.meta, at.db, at.connectionId, formsTable, keyOf(formsTable, formRow))).length === 0) return false;
    return (await sampleListsNaming(deps.meta, at.db, at.connectionId, at.setup.host, keyOf(at.setup.host, at.hostRow))).length > 0;
  };

  /** The published copy and the key, when they fit; why not, when they do not. */
  const sourceOf = async (at: QuizAt): Promise<{ definition: FormDefinition; key: QuizKey; form: string } | null> => {
    const forms = at.setup.forms;
    const form = formKey(at);
    const table = forms === null ? null : at.view.linkTable(forms.forms);
    if (forms === null || table === null || form === null) return null;
    const row = (await at.db.selectFrom(table.id).selectAll().where(ref(at.db, forms.formsKey), '=', form as never).executeTakeFirst()) as Row | undefined;
    if (row === undefined || row['kind'] !== 'quiz') return null;
    // What was published: the definition and settings as one (`{ definition, settings }`), never the draft.
    const published = jsonOf(row['published']) as { definition?: unknown } | null | undefined;
    const definition = formDefinitionSchema.safeParse(published?.definition);
    if (!definition.success || definition.data.kind !== 'quiz') return null;
    const stored = await store.keyOf({ connectionId: at.connectionId, addOn: forms.addOn, formKey: form });
    if (stored === null) return null;
    // A key that came with the sample serves the sample's own quiz, and no live exam (plan 92, CF22): the form and
    // the host row must both still be sample rows, or the key waits to be written again.
    if (stored.sample && !(await bothSample(at, table, row))) return null;
    const key = quizKeySchema.safeParse(JSON.parse(stored.key));
    if (!key.success || quizKeyIssues(definition.data, key.data).length > 0) return null;
    return { definition: definition.data, key: key.data, form };
  };

  /** An attempt's answers row of the forms add-on, scored again where its answers table has the columns. */
  const rescoreAnswer = async (at: QuizAt, row: Row, scored: ReturnType<typeof scoreQuiz>): Promise<void> => {
    const word = at.setup.word;
    const forms = at.setup.forms;
    const table = forms === null ? null : at.view.linkTable(forms.answers);
    const key = word.answers === undefined ? null : row[word.answers];
    if (table === null || key === null || key === undefined || table.primaryKey.length !== 1 || !table.columns.has('score')) return;
    const kept = (await at.db.selectFrom(table.id).selectAll().where(ref(at.db, table.primaryKey[0]!), '=', key as never).executeTakeFirst()) as Row | undefined;
    if (kept === undefined) return;
    await update(at, table, kept, howItWent(table, scored, whole(row[word.number])));
  };

  return {
    rulesOf,

    /**
     * One go as a person who grades it sees it (LA5): its copy's questions as
     * drawn, the answers, each question's worth and points, the right answer
     * of each one the scorer marks, and which wait for a person's points.
     */
    async marking(at: QuizAt, row: Row) {
      const word = at.setup.word;
      const kept = await copyOf(at, row);
      const scored = kept === null ? null : scoreQuiz(kept.copy, kept.answers, kept.graded);
      const number = (value: unknown): number | null => (value === null || value === undefined || value === '' ? null : Number(value));
      return {
        attempt: viewOf(at, row),
        score: number(row[word.score]),
        scoreOf: number(row[word.scoreOf]),
        passed: word.passed === undefined || row[word.passed] === null || row[word.passed] === undefined ? null : yes(row[word.passed]),
        waiting: scored?.waiting ?? [],
        questions:
          kept === null || scored === null
            ? []
            : kept.copy.questions.map((question) => {
                const entry = kept.copy.key[question.id];
                const mark = scored.questions.find((one) => one.id === question.id);
                return {
                  question,
                  answer: kept.answers[question.id] ?? null,
                  worth: mark?.worth ?? 0,
                  got: mark?.got ?? null,
                  byHand: entry?.kind === 'long',
                  right: entry === undefined ? null : rightOf(entry),
                };
              }),
      };
    },

    /**
     * A person's points for the questions they grade (an essay), over the
     * ones given before (LA5). Only a go handed in, or graded already; only a
     * question the key leaves to a person, from 0 to its worth. The go is
     * scored again on its own copy, through the quiz door: it moves to
     * graded once no question waits, and the forms add-on's answers row
     * takes the score.
     */
    async grade(at: QuizAt, row: Row, points: Readonly<Record<string, number>>): Promise<Row> {
      const word = at.setup.word;
      const state = String(row[word.state]);
      if (state !== 'handed_in' && state !== 'graded') throw new ConflictError('Only a go handed in is graded.', 'QUIZ_NOT_GRADABLE', { state });
      const kept = await copyOf(at, row);
      if (kept === null) throw new ConflictError('This go was drawn no copy to grade.', 'QUIZ_NOT_GRADABLE', { state });
      for (const [id, given] of Object.entries(points)) {
        const entry = kept.copy.key[id];
        if (entry === undefined || entry.kind !== 'long') throw new ValidationFailedError('Points are given only to a question a person grades.', { question: id });
        if (!Number.isFinite(given) || given < 0 || given > entry.points) throw new ValidationFailedError(`Points for "${id}" are from 0 to ${String(entry.points)}.`, { question: id, most: entry.points });
      }
      const graded = { ...kept.graded, ...points };
      await store.grade(nameOf(at, row), JSON.stringify(graded));
      const scored = scoreQuiz(kept.copy, kept.answers, graded);
      await update(at, at.setup.attempts, row, {
        [word.score]: scored.score,
        [word.scoreOf]: scored.scoreOf,
        ...(word.essayWaiting === undefined ? {} : { [word.essayWaiting]: scored.waiting.length > 0 }),
        ...(word.passed === undefined ? {} : { [word.passed]: scored.passed }),
        ...(scored.waiting.length === 0 && state !== 'graded' ? { [word.state]: 'graded' } : {}),
      });
      await rescoreAnswer(at, row, scored);
      return reread(at, row);
    },

    /** The rules as the student sees them, their goes, and whether one may start now (and why not). */
    async state(at: QuizAt) {
      const rules = await rulesOf(at);
      const rows = await settleLate(at, await attemptsOf(at));
      const word = at.setup.word;
      const open = rows.find((row) => String(row[word.state]) === 'open');
      const used = rows.filter((row) => String(row[word.state]) !== 'void').length;
      const why = open !== undefined ? null : await this.whyNot(at, rules, used);
      return { rules, attempts: rows.map((row) => viewOf(at, row)), used, open: open === undefined ? null : viewOf(at, open).n, start: why === null && open === undefined, why };
    },

    /** Why a start would be refused now; null when it would not. The key is asked last: it costs a read. */
    async whyNot(at: QuizAt, rules: QuizRules, used: number): Promise<QuizRefusal | null> {
      if (at.setup.forms === null) return 'unavailable';
      if (rules.opensAt !== null && at.now < rules.opensAt) return 'not-open';
      if (rules.closesAt !== null && at.now >= rules.closesAt) return 'closed';
      if (used >= rules.attempts) return 'no-tries';
      if ((await sourceOf(at)) === null) return 'unavailable';
      return null;
    },

    /**
     * Starts a go, or answers the open one. Counted, drawn and timed here;
     * two at once make one (the unique set refuses the second row, which
     * then reads the first).
     */
    async start(at: QuizAt): Promise<{ attempt: AttemptView; made: boolean }> {
      const word = at.setup.word;
      const rules = await rulesOf(at);
      const rows = await settleLate(at, await attemptsOf(at));
      const open = rows.find((row) => String(row[word.state]) === 'open');
      if (open !== undefined) return { attempt: viewOf(at, open), made: false };
      const used = rows.filter((row) => String(row[word.state]) !== 'void').length;
      const why = await this.whyNot(at, rules, used);
      if (why !== null) throw new QuizRefused(why);
      const source = (await sourceOf(at))!;
      const extra = await extraTimeOf(at);
      const timed = rules.minutes === null ? null : at.now + Math.round(rules.minutes * 60_000 * (1 + extra / 100));
      const ends = timed === null ? rules.closesAt : rules.closesAt === null ? timed : Math.min(timed, rules.closesAt);
      // A session that ends before a timed go does would cost the clock a sign-in: the person signs in again first.
      // Only a go against the clock: one with no time limit is taken up again after a fresh sign-in, where it was left.
      if (timed !== null && ends !== null && at.sessionEnds !== null && at.sessionEnds < ends + QUIZ_GRACE_MS) throw new QuizRefused('sign-in-again');
      const copy: KeptCopy = { ...drawQuiz(source.definition, source.key, { draw: rules.draw }, random), language: source.definition.defaultLanguage };
      const copyText = JSON.stringify(copy);
      const copyHash = hashOf(copyText);
      const n = rows.reduce((most, row) => Math.max(most, whole(row[word.number]) ?? 0), 0) + 1;
      const fill = Object.fromEntries(Object.entries(word.fill ?? {}).map(([mine, theirs]) => [mine, at.hostRow[theirs]]));
      const values: Row = {
        ...fill,
        [word.host]: hostKey(at),
        [word.person]: at.person,
        [word.number]: n,
        [word.state]: 'open',
        [word.started]: iso(at.now),
        [word.ends]: iso(ends),
        [word.copyHash]: copyHash,
        ...(word.extraTime === undefined ? {} : { [word.extraTime]: extra === 0 ? null : extra }),
      };
      let made: Row | null = null;
      try {
        await deps.writes.create({
          target: target(at, at.setup.attempts),
          values: prepared(at.setup.attempts, values),
          context: context(),
          announce: async (row) => {
            made = row;
            await announced(at, at.setup.attempts, 'create')(row);
          },
        });
      } catch (error) {
        // Another start won the number: theirs is the open one.
        const again = (await attemptsOf(at)).find((row) => String(row[word.state]) === 'open');
        if (again !== undefined) return { attempt: viewOf(at, again), made: false };
        throw error;
      }
      const row = await reread(at, made!);
      await store.keepDraw({ ...nameOf(at, row), addOn: at.setup.forms!.addOn, formKey: source.form, copy: copyText, copyHash }, at.now);
      // The host is locked once a go is taken: the app's screens hold its rules from here.
      const locked = word.rules.locked;
      if (locked !== undefined && !yes(at.hostRow[locked])) await update(at, at.setup.host, at.hostRow, { [locked]: true }).catch(() => undefined);
      return { attempt: viewOf(at, row), made: true };
    },

    /** One go of the person's, by its number; null when there is none. Settled first if it ran out, unless the asker settles it. */
    async attempt(at: QuizAt, n: number, settle = true): Promise<Row | null> {
      const rows = await attemptsOf(at);
      const row = rows.find((one) => whole(one[at.setup.word.number]) === n);
      if (row === undefined) return null;
      return settle ? (await settleLate(at, [row]))[0]! : row;
    },

    viewOf,

    /** The questions as drawn, in order, without their key; the answers saved. */
    async questions(at: QuizAt, row: Row) {
      const kept = await copyOf(at, row);
      return { questions: kept?.copy.questions ?? [], answers: kept?.answers ?? {} };
    },

    /** Saves answers to an open go before its end: their shape only, never whether they are right. */
    async save(at: QuizAt, row: Row, answers: unknown): Promise<string | null> {
      const word = at.setup.word;
      if (String(row[word.state]) !== 'open') throw new QuizRefused('not-open-attempt');
      const ends = momentOf(row[word.ends]);
      if (ends !== null && at.now > ends) throw new QuizRefused('time-up');
      const kept = await copyOf(at, row);
      const issue = quizAnswersIssue(kept?.copy ?? { questions: [] }, answers);
      if (issue !== null) return issue;
      await store.saveAnswers(nameOf(at, row), JSON.stringify(answers), at.now);
      return null;
    },

    /** Hands a go in: once, up to the grace past its end; what was sent, else what was saved. */
    async handIn(at: QuizAt, row: Row, answers: unknown): Promise<{ row: Row; issue: string | null }> {
      const word = at.setup.word;
      if (String(row[word.state]) !== 'open') return { row, issue: null };
      const ends = momentOf(row[word.ends]);
      if (ends !== null && at.now > ends + QUIZ_GRACE_MS) {
        // Too late: closed with what was saved, and the refusal says so.
        await settleLate(at, [row]);
        throw new QuizRefused('time-up');
      }
      const kept = await copyOf(at, row);
      let taken = kept?.answers ?? {};
      if (answers !== undefined && answers !== null) {
        const issue = quizAnswersIssue(kept?.copy ?? { questions: [] }, answers);
        if (issue !== null) return { row, issue };
        taken = answers as QuizAnswers;
      }
      return { row: await handIn(at, row, taken), issue: null };
    },

    /**
     * A go's result. The score and the pass once Adminium scored it (or a
     * person graded what waited); which answers were right, and the right
     * ones, only by the reveal rule: after the close for everyone, once
     * handed in, or never.
     */
    async result(at: QuizAt, row: Row) {
      const word = at.setup.word;
      const rules = await rulesOf(at);
      const state = String(row[word.state]);
      const done = state === 'scored' || state === 'graded';
      const kept = await copyOf(at, row);
      const scored = kept === null ? null : scoreQuiz(kept.copy, kept.answers, kept.graded);
      const shown =
        state !== 'open' &&
        state !== 'void' &&
        (rules.reveal === 'after_hand_in' || (rules.reveal === 'after_close' && rules.closesForAll !== null && at.now >= rules.closesForAll));
      const number = (value: unknown): number | null => (value === null || value === undefined || value === '' ? null : Number(value));
      return {
        attempt: viewOf(at, row),
        score: done ? number(row[word.score]) : null,
        scoreOf: done ? number(row[word.scoreOf]) : null,
        passed: !done || word.passed === undefined ? null : row[word.passed] === null || row[word.passed] === undefined ? null : yes(row[word.passed]),
        waiting: state === 'handed_in' && scored !== null && scored.waiting.length > 0,
        revealed: shown,
        questions:
          !shown || kept === null || scored === null
            ? null
            : kept.copy.questions.map((question) => {
                const entry = kept.copy.key[question.id];
                const mark = scored.questions.find((one) => one.id === question.id);
                return { id: question.id, answer: kept.answers[question.id] ?? null, worth: mark?.worth ?? 0, got: mark?.got ?? null, right: entry === undefined ? null : rightOf(entry) };
              }),
      };
    },
  };
}

/** What the right answer to a question was, as a page shows it; nothing of a question a person grades. */
function rightOf(entry: QuizKeyEntry): unknown {
  switch (entry.kind) {
    case 'one':
      return entry.right;
    case 'several':
      return entry.right;
    case 'short':
      return entry.accepted;
    case 'number':
      return { value: entry.value, tolerance: entry.tolerance };
    case 'long':
      return null;
  }
}

export type QuizDoor = ReturnType<typeof createQuizDoor>;
