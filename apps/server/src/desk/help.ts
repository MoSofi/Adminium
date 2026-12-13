// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE HELP CENTRE'S SEARCH, ITS MISSES AND ITS POPULAR ARTICLES: the desk's
 * reads of the tables its word names under `help`.
 *
 *  - SEARCH, word by word: at most {@link HELP_WORDS_MOST} words, each found
 *    in an article's title, summary or text (case folded, `%` and `_` found as
 *    typed), every word in one article. Only an article that is `public` and
 *    published by now, in the reader's language when one is asked; never a
 *    draft or an internal one. "Doorbell goes offline every night" finds the
 *    article that says those words in any order, where one substring would
 *    find nothing.
 *  - A MISS is counted on the server, never by the browser: a search that
 *    found nothing adds one to its row (the query as words, folded, at most
 *    {@link HELP_MISS_LENGTH} characters, and its language). People type their
 *    own details into a search box, so a query that looks like one (an
 *    address, a long number written with or without spaces, a link, an IBAN,
 *    a long code, a word such as "password") is never kept: it is counted
 *    under the empty query, and its words go nowhere. One visitor's same
 *    search is counted once a day, and a desk counts at most
 *    {@link HELP_MISSES_PER_DAY} misses a day: a script typing nonsense fills
 *    neither the staff's report nor the table. No visitor is kept with a
 *    miss (the once-a-day mark keeps a keyed digest, for two days). A miss
 *    not seen again for {@link HELP_MISS_KEEP_DAYS} days is swept.
 *  - POPULAR: the articles strangers looked at most over the last
 *    {@link POPULAR_DAYS} days, read from the counted views (`counted` on the
 *    app's article entry), only those seen at least {@link POPULAR_FLOOR}
 *    times, and only while views are counted at all. Never an invented list:
 *    with nothing counted, nothing.
 *  - AN ARTICLE'S FILE (a product's manual): downloaded by anyone who may
 *    read the article, and only then: the file of one row of the table that
 *    holds the articles' files, read by the key, which names the article in a
 *    link and has one file column. The article it names must be public and
 *    published by now, as for the search; a draft's or an internal one's
 *    file is not there. The file must be the one that row owns.
 */
import { createHash } from 'node:crypto';

import { formMarksRepo, viewDaysRepo, type MetaDb } from '@adminium/meta';
import { sql, type Expression, type SqlBool } from 'kysely';

import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { parseRecordId, pkLabel } from '../crud/records.js';
import { bindWriteValue } from '../crud/write-values.js';
import { escapeLikeBang } from '../crud/filters.js';
import { dayIn } from '../views/counter.js';
import { deskDoorRows, flagOf, textOf, type DeskDoorPlace } from './door-rows.js';
import type { DeskTarget } from './mail/rows.js';

/** The most words one search is held to. */
export const HELP_WORDS_MOST = 6;
/** The fewest characters a search must have to be searched (and counted) at all. */
export const HELP_QUERY_LEAST = 2;
/** The longest query a miss keeps. */
export const HELP_MISS_LENGTH = 80;
/** How long a miss no one searched again is kept. */
export const HELP_MISS_KEEP_DAYS = 90;
/** At most this many articles answer a search. */
export const HELP_RESULTS_MOST = 20;
/** The days a popular article's views are counted over, up to today. */
export const POPULAR_DAYS = 30;
/** The fewest views an article needs to be called popular. */
export const POPULAR_FLOOR = 5;
/** At most this many popular articles. */
export const POPULAR_MOST = 10;
/** At most this many misses are counted on one desk in a day. */
export const HELP_MISSES_PER_DAY = 500;
/** The sweep of the misses no one searched again. */
export const DESK_HELP_MISSES_JOB = 'desk.help-misses-sweep';

const DAY_MS = 24 * 60 * 60 * 1000;
/** The marks a miss is counted by: one desk's day, and one visitor's same search. */
const MISS_PURPOSE = 'desk-help-miss';
const SEEN_PURPOSE = 'desk-help-seen';

/**
 * A search that is never kept, because it looks like somebody's details: an
 * address (or one spelled out, `name at host dot com`), a number of six digits
 * or more, even written with spaces or dashes (an order, a phone, a card), a
 * link or a host name, an IBAN, a long code or key, or the words people type
 * beside a secret.
 */
const PERSONAL: readonly RegExp[] = [
  /@|\bat\s+\S+\s+dot\b/,
  /\d{6,}/,
  /(?:\d[\s()./+-]*){6,}/,
  /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|co|de|uk|fr|nl|es|it|eu|info|biz|me|app|dev)\b/,
  /\b[a-z]{2}\d{2}[a-z0-9]{10,30}\b/,
  /\b(?=[a-z0-9_-]*\d)(?=[a-z0-9_-]*[a-z])[a-z0-9_-]{16,}\b/,
  /\b(?:password|passwort|mot de passe|contraseña|wachtwoord|pin|iban|ssn|passport|passeport|reisepass)\b/,
];

/** One article as a search or the popular list answers it: its key and the words to show; the page reads the rest through its entry. */
export interface HelpArticleLine {
  id: string;
  title: string;
  summary: string | null;
  /** The article's address, where the app keeps one. */
  slug: string | null;
  language: string | null;
}

/** The words of a query, folded, at most {@link HELP_WORDS_MOST}; empty when it is too short to search. */
export function helpWords(query: string): string[] {
  const folded = query.normalize('NFKC').toLocaleLowerCase('en-US').replace(/\s+/g, ' ').trim();
  if (folded.length < HELP_QUERY_LEAST) return [];
  return folded.split(' ').filter((word) => word.length > 0).slice(0, HELP_WORDS_MOST);
}

/** What a miss keeps of a query: its words, at most {@link HELP_MISS_LENGTH} characters; the empty query for one never kept. */
export function missQueryOf(words: readonly string[]): string {
  const joined = words.join(' ');
  if (PERSONAL.some((pattern) => pattern.test(joined))) return '';
  return joined.length > HELP_MISS_LENGTH ? joined.slice(0, HELP_MISS_LENGTH).trimEnd() : joined;
}

export interface DeskHelpDeps {
  meta: MetaDb;
  /** The misses one desk counts in a day; {@link HELP_MISSES_PER_DAY} by default. */
  missesPerDay?: number | undefined;
  now?: (() => number) | undefined;
}

export interface DeskHelp {
  /** Whether the desk has a help centre to search, switched on (`kb_on`, where the app keeps one). */
  open(target: DeskTarget): Promise<boolean>;
  /**
   * The articles that hold every word; a search that finds none is counted as
   * a miss. `who`: a keyed digest of the visitor (never their address), so
   * their same search is counted once a day.
   */
  search(target: DeskTarget, input: { query: string; language: string | null; who?: string | null | undefined }): Promise<HelpArticleLine[]>;
  /** The most seen articles, from the counted views of the install's customer side. */
  popular(target: DeskTarget, input: { installId: string | null; counting: boolean; language: string | null; zone?: string | undefined }): Promise<HelpArticleLine[]>;
  /** The misses nobody searched again in {@link HELP_MISS_KEEP_DAYS} days, removed. Answers how many. */
  sweep(target: DeskTarget): Promise<number>;
  /**
   * The file of one row of the articles' files, by the row's id, when its
   * article is public and published by now; null otherwise. `reads`: the
   * tables the key's entries read, by id (the files table must be one).
   */
  file(target: DeskTarget, input: { reads: ReadonlySet<string>; id: string }): Promise<HelpArticleFile | null>;
}

/** An article's file: the stored file its row names, and that row. */
export interface HelpArticleFile {
  fileId: string;
  /** The files table, and the row's key as the stored file's owner names it. */
  table: ResolvedTable;
  label: string;
}

const placeOf = (target: DeskTarget): DeskDoorPlace => ({ connectionId: target.connectionId, view: target.view, tickets: target.tickets, rule: target.rule, db: target.db, dialect: target.dialect });

export function createDeskHelp(deps: DeskHelpDeps): DeskHelp {
  const now = deps.now ?? Date.now;

  /** The help centre's two tables, or null when the desk names none. */
  function tablesOf(target: DeskTarget) {
    const help = target.rule.help;
    if (help === undefined) return null;
    try {
      return { articles: target.view.table(help.articles), misses: target.view.table(help.misses) };
    } catch {
      return null;
    }
  }

  /** A time bound as the column stores one, the way the door binds one (SQLite compares instants as text). */
  function instantFor(target: DeskTarget, table: ResolvedTable, column: string, at: number): unknown {
    const resolved = table.columns.get(column);
    const iso = new Date(at).toISOString();
    return resolved === undefined ? iso : bindWriteValue(resolved, iso, target.dialect);
  }

  async function open(target: DeskTarget): Promise<boolean> {
    if (tablesOf(target) === null) return false;
    const [settings] = await deskDoorRows(placeOf(target)).where('settings', {}, 1);
    const on = settings?.['kb_on'];
    return on === undefined || on === null || flagOf(on);
  }

  /** Only what a stranger may read: public, published by now. */
  function readable(target: DeskTarget, articles: ResolvedTable, at: number) {
    const { db } = target;
    const ref = (column: string) => db.dynamic.ref(column);
    return db
      .selectFrom(articles.id as never)
      .select(['id', 'title', 'summary', 'language', ...(articles.columns.has('slug') ? ['slug'] : [])] as never)
      .where(ref('visibility'), '=', 'public' as never)
      .where(ref('published_at'), 'is not', null)
      .where(ref('published_at'), '<=', instantFor(target, articles, 'published_at', at) as never);
  }

  const lineOf = (row: Row): HelpArticleLine => ({ id: String(row['id']), title: String(row['title'] ?? ''), summary: textOf(row['summary']), slug: textOf(row['slug']), language: textOf(row['language']) });

  /** The table of the articles' files: the only one the key reads that links to the articles and holds one file column. */
  function filesTableOf(target: DeskTarget, articles: ResolvedTable, reads: ReadonlySet<string>): { table: ResolvedTable; link: string; column: string } | null {
    const found: { table: ResolvedTable; link: string; column: string }[] = [];
    for (const model of target.view.model.tables) {
      let table: ResolvedTable;
      try {
        table = target.view.table(model.id);
      } catch {
        continue;
      }
      if (table.id === articles.id || !reads.has(table.id) || table.primaryKey.length !== 1) continue;
      const link = model.columns.find((column) => column.references?.tableId === articles.id);
      const files = [...table.columns.values()].filter((column) => column.file !== undefined && column.file.maxCount === undefined);
      if (link !== undefined && files.length === 1) found.push({ table, link: link.name, column: files[0]!.name });
    }
    return found.length === 1 ? found[0]! : null;
  }

  /** A case-folded substring match of a `!`-escaped pattern, the way the records' quick search folds one. */
  function folds(target: DeskTarget, column: string, word: string): Expression<SqlBool> {
    const pattern = `%${escapeLikeBang(word)}%`;
    const of = sql.ref(column);
    if (target.dialect === 'postgres') return sql<SqlBool>`${of} ilike ${pattern} escape '!'`;
    return sql<SqlBool>`lower(${of}) like lower(${pattern}) escape '!'`;
  }

  /**
   * Whether this miss may be counted: not this visitor's same search again
   * today, and within the desk's day. Marked first, then counted, as the
   * public door's caps are.
   */
  async function mayCount(target: DeskTarget, query: string, language: string, who: string | null, at: number): Promise<boolean> {
    const marks = formMarksRepo(deps.meta);
    const desk = `${target.connectionId}\n${target.tickets.id}`;
    if (who !== null) {
      const seen = `desk-help-seen:${createHash('sha256').update(`${desk}\n${who}\n${language}\n${query}`).digest('hex')}`;
      if ((await marks.sentSince(seen, at - DAY_MS, SEEN_PURPOSE)) > 0) return false;
      await marks.mark({ subject: seen, purpose: SEEN_PURPOSE }, at);
    }
    const day = `desk-help:${createHash('sha256').update(desk).digest('hex')}`;
    const id = await marks.mark({ subject: day, purpose: MISS_PURPOSE }, at);
    if ((await marks.sentSince(day, at - DAY_MS, MISS_PURPOSE)) > (deps.missesPerDay ?? HELP_MISSES_PER_DAY)) {
      await marks.unmark([id]);
      return false;
    }
    return true;
  }

  /** One more miss for this query and language: its row made, or added to. Safe when two land at once. */
  async function countMiss(target: DeskTarget, misses: ResolvedTable, query: string, language: string, at: number): Promise<void> {
    const { db } = target;
    const ref = (column: string) => db.dynamic.ref(column);
    const when = instantFor(target, misses, 'last_at', at);
    const add = async (): Promise<boolean> => {
      const result = await db
        .updateTable(misses.id as never)
        .set({ count: sql`coalesce(${ref('count')}, 0) + 1`, last_at: when } as never)
        .where(ref('query'), '=', query as never)
        .where(ref('language'), '=', language as never)
        .executeTakeFirst();
      return Number(result.numUpdatedRows ?? 0n) > 0;
    };
    if (await add()) return;
    try {
      await db.insertInto(misses.id as never).values({ query, language, count: 1, last_at: when } as never).execute();
    } catch {
      // Another search made the row between the two: add to it.
      await add();
    }
  }

  return {
    open,

    async search(target, { query, language, who }) {
      const tables = tablesOf(target);
      if (tables === null || !(await open(target))) return [];
      const words = helpWords(query);
      if (words.length === 0) return [];
      const at = now();
      let select = readable(target, tables.articles, at);
      const ref = (column: string) => target.db.dynamic.ref(column);
      if (language !== null) select = select.where(ref('language'), '=', language as never);
      for (const word of words) {
        select = select.where((eb) => eb.or(['title', 'summary', 'body'].map((column) => folds(target, column, word)) as never) as never);
      }
      const found = (await select.orderBy(ref('id')).limit(HELP_RESULTS_MOST).execute()) as Row[];
      if (found.length === 0) {
        const miss = missQueryOf(words);
        const lang = language ?? 'en-US';
        if (await mayCount(target, miss, lang, who ?? null, at).catch(() => false)) await countMiss(target, tables.misses, miss, lang, at).catch(() => undefined);
      }
      return found.map(lineOf);
    },

    async popular(target, { installId, counting, language, zone }) {
      const tables = tablesOf(target);
      if (tables === null || installId === null || !counting || !(await open(target))) return [];
      const at = now();
      const to = dayIn(zone ?? 'UTC', at);
      const from = dayIn(zone ?? 'UTC', at - (POPULAR_DAYS - 1) * 24 * 60 * 60 * 1000);
      const tops = await viewDaysRepo(deps.meta).tops({ from, to, kind: 'row-view', of: [{ installId, kind: 'row-view', place: tables.articles.id }], limit: POPULAR_MOST * 3, byPlace: true });
      const seen = tops.filter((top) => top.views >= POPULAR_FLOOR);
      if (seen.length === 0) return [];
      const ref = (column: string) => target.db.dynamic.ref(column);
      const keys = seen.map((top) => top.thing).filter((thing) => /^[A-Za-z0-9_-]{1,64}$/.test(thing));
      if (keys.length === 0) return [];
      let select = readable(target, tables.articles, at).where(ref('id'), 'in', keys.map((key) => (/^\d{1,15}$/.test(key) ? Number(key) : key)) as never);
      if (language !== null) select = select.where(ref('language'), '=', language as never);
      const rows = new Map(((await select.execute()) as Row[]).map((row) => [String(row['id']), row]));
      // Most seen first; a draft or an internal article since is left out, never filled in from elsewhere.
      return seen.flatMap((top) => {
        const row = rows.get(top.thing);
        return row === undefined ? [] : [lineOf(row)];
      }).slice(0, POPULAR_MOST);
    },

    async file(target, { reads, id }) {
      const tables = tablesOf(target);
      if (tables === null || !(await open(target))) return null;
      const holder = filesTableOf(target, tables.articles, reads);
      if (holder === null) return null;
      let pk: Row;
      try {
        pk = parseRecordId(holder.table, id);
      } catch {
        return null;
      }
      const { db } = target;
      const ref = (column: string) => db.dynamic.ref(column);
      const key = holder.table.primaryKey[0]!;
      const row = (await db
        .selectFrom(holder.table.id as never)
        .select([key, holder.link, holder.column] as never)
        .where(ref(key), '=', pk[key] as never)
        .limit(1)
        .executeTakeFirst()) as Row | undefined;
      const fileId = textOf(row?.[holder.column]);
      const articleId = row?.[holder.link];
      if (row === undefined || fileId === null || articleId === null || articleId === undefined) return null;
      // Its article as a stranger may read it: public, published by now.
      const article = await readable(target, tables.articles, now())
        .where(ref('id'), '=', articleId as never)
        .limit(1)
        .executeTakeFirst();
      if (article === undefined) return null;
      return { fileId, table: holder.table, label: pkLabel(holder.table, pk) };
    },

    async sweep(target) {
      const tables = tablesOf(target);
      if (tables === null) return 0;
      const { db } = target;
      const before = instantFor(target, tables.misses, 'last_at', now() - HELP_MISS_KEEP_DAYS * 24 * 60 * 60 * 1000);
      const result = await db.deleteFrom(tables.misses.id as never).where(db.dynamic.ref('last_at'), '<', before as never).executeTakeFirst();
      return Number(result.numDeletedRows ?? 0n);
    },
  };
}
