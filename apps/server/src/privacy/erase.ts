// SPDX-License-Identifier: MIT
/**
 * ERASING A PERSON, IN PLACE: "Erase everything about this person" on the
 * privacy page, by their e-mail address.
 *
 * Their rows are kept and emptied, so every link to them stays whole (a deal
 * still opens, a sent quote still reads as sent); what is only about them
 * goes; what the law keeps stays and is listed. Step by step:
 *
 *  1. their address stays on the do-not-email list as a keyed hash alone
 *     (added when it was not there), so they are never mailed again: first,
 *     so even an erasure cut short leaves them stopped;
 *  2. their customer sessions end and open sign-in links to the address are
 *     taken back (the public door's address watch, told the address is gone);
 *  3. their consent rows are deleted, by their rows and by the address under
 *     every key version (no log row is written for the consent column the
 *     erasure empties: it is the log that goes), and so are their ticks held
 *     for a click in a mail (`people/confirm-tick.ts`), counted apart;
 *  4. their campaign sends lose the address and the name, campaign runs'
 *     failure lists their entries, and a send's reason or a job's last error
 *     that holds the address is emptied; their downloads
 *     ("Download everything"), the files on their own rows and the files a
 *     copy column of theirs names (a design version's file) are deleted,
 *     with those the bin still keeps of them (a proof made again: the one
 *     it replaced), as the search lists them;
 *  5. the audit log's and the removed-row history's images of their rows
 *     lose the fields the erasure empties, and any text that still holds the
 *     address is nulled (the entries stay: who changed what, and when);
 *     then what is found by their rows alone goes: the name on their
 *     reviews, their website chats with their messages and the answerer's
 *     choices (`chat-transcripts.ts`: by the address too), and what they
 *     looked at signed in;
 *  6. their rows in the apps' databases are emptied (`erase-rows.ts`), in
 *     one transaction per database; their form answers are deleted (with
 *     their files) and the survey invitations sent to them lose the address
 *     and the name (`form-answers.ts`); a person
 *     a source found loses their found person's rows, their tell mails and
 *     their fields' sources (`found-people.ts`), and only the days they were
 *     told on are kept, in the audit entry below; an entry written about one of those
 *     rows while the erasure ran is emptied too;
 *  7. one audit entry of its own says what was done: counts, the keyed
 *     hash of the address, and the days a found person was told on. Never
 *     the address, never the name.
 *
 * One cut short is gone on with. Until step 6 their rows still say who they
 * are; after it nothing does, so what is to do is written down before the
 * first change (`erase-plan.ts`). The next run, asked for or a quarter of an
 * hour later by itself, does every step again (each changes nothing the
 * second time), and it is done only when a last look finds nothing left.
 *
 * A write the database gives up in a race with somebody's save is sent again,
 * a few times, before the erasure is refused (`again.ts`).
 *
 * An erasure narrowed to some apps (`scope.ts`: a shop owner's
 * `privacy.people`) empties only those apps' rows and copies, the consent
 * rows and Adminium's own rows about them, and the downloads its caller made;
 * it leaves the do-not-email list, a forms add-on's answers and every store
 * matched by the address alone (mail errors among them) to whoever manages
 * privacy for the whole workspace. The audit log's and the removed-row
 * history's text that holds the address is still swept: it is the
 * customer's (a staff account's address never comes this far).
 *
 * ─── A person known only by phone ──────────────────────────────────────────
 * {@link erasePhonePerson} runs these same steps from one exact number. Their
 * row is one on a people table that holds the number and names no address. A
 * row that names an address may be someone else's on a shared line, so only
 * the number leaves it. The stores found by address alone are not touched.
 * Either way in, the number's text records go too (`sms/erasure.ts`): its stop
 * entry stays as a hash alone, and its consent log, inbound events, delivery
 * records and any job error quoting it are removed. Two limits: another
 * person's yes on the number stays, and when another person's row still holds
 * the number (a shared or reassigned line) only the conversations about their
 * own rows go. The preview names such numbers, masked (`sharedNumbers`).
 *
 * "What stays" (`what-stays.ts`) is what the erasure leaves on purpose: rows
 * of a table the law keeps (an invoice), the documents and payments Adminium
 * keeps, the stores kept for a set time, and the do-not-email entry.
 */
import { holdsRepo, isRowHeld, privacyExportsRepo, filesRepo, surfaceMembersRepo, type ConsentPerson, type MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import { again } from './again.js';
import { addressKey, hashAddress } from '../public-api/claim-code.js';
import { recordKept } from '../retention/holds.js';

import type { ConsentService } from '../consent/index.js';
import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { RecordWriteEvent } from '../crud/after-record-write.js';
import { pkLabel } from '../crud/records.js';
import { ValidationFailedError } from '../errors.js';
import { filesStillNamed, type LettingGo } from '../files/named-still.js';
import type { FileStore } from '../files/store.js';
import { maskPhone } from '../sms/consent/redact.js';
import { textSubject } from '../sms/consent/service.js';
import type { TextErased, TextErasure } from '../sms/erasure.js';
import type { MailErasure } from '../email/inbound/erasure.js';
import { blankCampaignSends, campaignSendIds, copyFileIds, purgeRowFiles, rowFileIds, scrubAuditImages, scrubRemovedRows, sweepAddress, sweepMailAddress, type CopyLink, type CopyRowFiles, type ImageTarget, type PersonRowRef } from './erase-meta.js';
import { blankRow, findPersonRows, pkOf, textTargets, writePersonRows, type ErasedSource, type LeftColumn, type PersonRows, type PhoneTarget } from './erase-rows.js';
import { eraseFormRows, findFormRows, formImageTargets } from './form-answers.js';
import type { Others } from './others.js';
import { blankReviews } from '../reviews/erase.js';
import { findReviewsOf } from './reviews.js';
import type { AddOnInstalls } from '../apps/table-ref.js';
import { eraseChatRows, findChatRows, type TheirRow } from './chat-transcripts.js';
import { eraseFoundPeopleRows, findFoundPeopleRows, type FoundPersonRows } from './found-people.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { eraseCustomerActivity, findCustomerActivity } from './customer-activity.js';
import { erasePageVisits, findPageVisits } from './page-visits.js';
import type { ChatForget } from '../chat/transcripts.js';
import type { AnswerFilesRemover } from '../forms/answers.js';
import { foundRowsOf, personHash, personHashes } from './export.js';
import type { AppScope } from './scope.js';
import { erasedNameOf, findPerson, rowSubject, searchAddress, type PersonFound, type RowTarget } from './sources.js';
import { bookingsOfRows, eraseLabelsOfRows, type LabelPersonRow } from '../shipping/labels.js';
import { countHeldOf, forgetHeldOf } from './held-values.js';
import { whatStays, type StaysItem } from './what-stays.js';
import type { StatusErasure } from '../status/erased.js';
import { holdersOf, personAt, personOfRow, rowsOfOthers, sameRow, type Person } from './whose.js';
import { dropPlan, openPlanFor, personOfPlan, planned, updatePlan, writePlan, type ErasePlan, type OpenPlan, type PlanAsked, type PlannedRow } from './erase-plan.js';
import { endLinksTo } from './child-links.js';
import type { DeskEraseFound, DeskErasePart, DeskErasure } from '../desk/erase.js';

export interface EraseDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  consent: ConsentService;
  storage: FileStore;
  secret: string;
  /** The strangers' file store's remover: their form answers' files leave the store with the answers. */
  answerFiles?: AnswerFilesRemover | undefined;
  /** Makes the chat store forget an erased conversation, so a visitor's poll on it is told it is lost. */
  chatForget?: ChatForget | undefined;
  /**
   * Told of each of their rows as if it were gone: the public door's address
   * watch ends the sessions it opened and takes back open sign-in links to
   * its address, and sends nothing (`public-api/identity-email-watch.ts`).
   */
  signIns?: ((event: RecordWriteEvent) => Promise<void>) | undefined;
  /** What is installed: a reviews add-on's reviews of theirs keep their stars and words and lose their name (`reviews/erase.ts`). */
  reviewInstalls?: (() => Promise<AddOnInstalls>) | undefined;
  /** The calendar sync: their events in staff calendars lose their name, and a connected account at this address ends. */
  calendars?: { onErased(input: { address: string; rows: readonly { connectionId: string; table: string; key: string }[] }): Promise<{ events: number; accounts: number }> } | undefined;
  /** A support desk's tickets of theirs, their addresses and held mail (`desk/erase.ts`): run after their rows are written. */
  desk?: DeskErasure | undefined;
  /** A support desk's ticket links: those of their tickets end for good (`desk/erase-links.ts`). */
  /** The private links of status pages about them (`status/erased.ts`): they end with the person. */
  statusLinks?: StatusErasure | undefined;
  deskLinks?: { onErased(rows: readonly { connectionId: string; table: string; key: string }[], at: number): Promise<number> } | undefined;
  /** What an erasure does to a phone number (`sms/erasure.ts`). */
  texts?: TextErasure | undefined;
  /** The mail they sent in, stored before it was read (`email/inbound/erasure.ts`): by the address alone. */
  mailIn?: MailErasure | undefined;
  /** Their memberships (`memberships/privacy.ts`): by the address alone. */
  memberships?: MembershipErasure | undefined;
  /** What is kept apart about them (`special/person.ts`): found by their own rows, never by an address, and gone for good with its files. */
  special?: SpecialErasure | undefined;
  now?: (() => number) | undefined;
}

/**
 * What an erasure does to a person's memberships. A live one goes on to the
 * end of the period they paid for: it is cancelled there, its member row is
 * kept whole until then, and the daily sweep empties it once it has ended.
 * An ended one loses its address and service refs now.
 */
export interface MembershipErasure {
  /** The live memberships per member table, for the preview's "what stays"; with `rows`, those somebody else pays for on them too. */
  preview(address: string, apps: AppScope, rows?: readonly TheirRow[], who?: MembershipsOf): Promise<{ connectionId: string; table: string; count: number }[]>;
  /** The member rows kept whole: each live membership's. */
  keepRows(address: string, apps: AppScope, who?: MembershipsOf): Promise<TheirRow[]>;
  /** Cancels the live ones at their period's end, marks them, and empties the ended ones; `rows`, the person's own, find those somebody else pays for. */
  forget(address: string, apps: AppScope, rows: readonly TheirRow[], who?: MembershipsOf): Promise<{ kept: number; emptied: number }>;
}

/** Beside the address: rows of theirs whose memberships are theirs whatever address they hold, and rows of somebody else's that only name the address (`whose.ts`). */
export type MembershipsOf = Pick<Person, 'rows' | 'except'>;

/** What an erasure does to the special tables' rows about somebody. */
export interface SpecialErasure {
  count(rows: readonly TheirRow[]): Promise<number>;
  erase(rows: readonly TheirRow[]): Promise<number>;
}

/** Their rows less those kept whole (a live membership's member row). */
function withoutRows(found: PersonRows, kept: readonly TheirRow[]): PersonRows {
  if (kept.length === 0) return found;
  const keep = new Set(kept.map((row) => `${row.connectionId}\u0000${row.table}\u0000${row.key}`));
  const databases = found.databases
    .map((database) => ({
      ...database,
      sources: database.sources.map((source) => ({ ...source, rows: source.rows.filter((row) => !keep.has(`${source.connectionId}\u0000${source.table.id}\u0000${row.key}`)) })).filter((source) => source.rows.length > 0),
    }))
    .filter((database) => database.sources.length > 0);
  return { ...found, databases };
}

/** Whom an erasure narrowed to some apps is for: those apps, and who asks (their own downloads go). */
export interface EraseScope {
  apps: AppScope;
  by: string;
  /**
   * The keeping sweep's erasure of one found person (`leads/sweep.ts`): only
   * these people rows of theirs (their contact, while it still holds the
   * address), and these found people's own rows (`findFoundPersonRows`).
   * Nothing else kept at the address: what they gave the business since is
   * kept for its own purpose. Their address goes on the do-not-email list.
   */
  only?: { rows: readonly TheirRow[]; found: readonly FoundPersonRows[] } | undefined;
  /**
   * What the page showed of them, where that is not their own address: the address they were asked for by, their name,
   * and the row of one picked by it. Written into the plan, so an erasure cut short is found by the same words again
   * (`erase-plan.ts`).
   */
  asked?: { address: string; name?: string | null; child?: RowTarget } | undefined;
  /** They objected through the link in a mail (`routes/mail-door/object.ts`): the row the mail was about, while it is theirs. */
  objecting?: readonly TheirRow[] | undefined;
}

/** The rows of `found` that are these people rows of theirs, and nothing else (no copy, no mail). */
function onlyTheseRows(found: PersonRows, rows: readonly TheirRow[]): PersonRows {
  const wanted = new Set(rows.map((row) => `${row.connectionId}\u0000${row.table}\u0000${row.key}`));
  const databases = found.databases
    .map((database) => ({
      ...database,
      // Their own rows alone: no copy, so none reached through a parent either.
      chainLinks: [],
      sources: database.sources
        .filter((source) => source.kind === 'people')
        .map((source) => ({ ...source, rows: source.rows.filter((row) => wanted.has(`${source.connectionId}\u0000${source.table.id}\u0000${row.key}`)) }))
        .filter((source) => source.rows.length > 0),
    }))
    .filter((database) => database.sources.length > 0);
  const tables = new Set(databases.flatMap((database) => database.sources.map((source) => `${source.connectionId}\u0000${source.table.id}`)));
  return { address: found.address, databases, left: found.left.filter((one) => tables.has(`${one.connectionId}\u0000${one.table}`)) };
}

/**
 * A sole trader's company rows (`found-people.ts`), emptied in place with their rows: each a source of the erasure's
 * own, so its audit images are scrubbed and it is written in its database's one transaction.
 */
async function withSoleTraders(deps: EraseDeps, rows: PersonRows, found: readonly FoundPersonRows[], erasedName: string): Promise<PersonRows> {
  const out: PersonRows = { ...rows, databases: [...rows.databases], left: [...rows.left] };
  for (const one of found) {
    if (one.companies.length === 0) continue;
    let database = out.databases.find((held) => held.connectionId === one.connectionId);
    if (database === undefined) {
      database = { connectionId: one.connectionId, db: one.db, dialect: one.dialect, view: await loadSnapshotView(deps.meta, one.connectionId, { forPrivacy: true }), sources: [] };
      out.databases.push(database);
    } else {
      database = { ...database, sources: [...database.sources] };
      out.databases[out.databases.findIndex((held) => held.connectionId === one.connectionId)] = database;
    }
    const left = new Map<string, number>();
    for (const company of one.companies) {
      const blank = blankRow(company.table, company.row, company.columns, one.dialect, erasedName, left);
      database.sources.push({
        id: `found-people-company-${one.addOn.key}`,
        kind: 'copy',
        connectionId: one.connectionId,
        table: company.table,
        app: one.addOn.key,
        ref: 'sole-trader',
        label: company.table.table.label ?? company.table.name,
        copies: [],
        rows: [{ key: company.key, pk: pkOf(company.table, company.row), before: company.row, ...blank }],
      });
      for (const [column, count] of left) out.left.push({ connectionId: one.connectionId, table: company.table.id, column, rows: count });
      left.clear();
    }
  }
  return out;
}

/**
 * A staff person's way in (`staff-person.ts`): the rows that say they ARE an
 * account, found by its id, joined to whatever their address finds; the
 * subject their downloads and the erasure's hash are kept under; and the rows
 * the law keeps of theirs, which stay.
 */
export interface StaffTarget {
  rows: PersonRows;
  subject: string;
  kept: StaysItem[];
}

/** The rows found by address (or number), with a staff person's own: one row once, as its address found it. */
function joinRows(found: PersonRows, staff: StaffTarget | undefined): PersonRows {
  if (staff === undefined) return found;
  const out: PersonRows = { ...found, databases: found.databases.map((database) => ({ ...database, sources: [...database.sources] })), left: [...found.left, ...staff.rows.left] };
  for (const database of staff.rows.databases) {
    const held = out.databases.find((one) => one.connectionId === database.connectionId);
    if (held === undefined) {
      out.databases.push({ ...database, sources: [...database.sources] });
      continue;
    }
    for (const source of database.sources) {
      const seen = new Set(held.sources.filter((one) => one.table.id === source.table.id).flatMap((one) => one.rows.map((row) => row.key)));
      const rows = source.rows.filter((row) => !seen.has(row.key));
      if (rows.length > 0) held.sources.push({ ...source, rows });
    }
  }
  return out;
}

/** What goes, as the erase dialog counts it. */
export type GoesKind = 'people' | 'special' | 'copy' | 'outbox' | 'consent' | 'consent-confirmations' | 'campaign-mail' | 'files' | 'shipping-labels' | 'form-answers' | 'form-invitations' | 'form-files' | 'chat-conversations' | 'page-visits' | 'found-people' | 'reviews' | 'text-records' | 'surface-invites' | 'received-mail' | 'status-links' | 'desk';

export interface GoesItem {
  kind: GoesKind;
  count: number;
  /** An app table's: its database, table, app and label. */
  connectionId?: string;
  table?: string;
  app?: string;
  label?: string;
  /** Something they hold on an add-on's table (a card, a pass), not a copy of their details. */
  held?: true;
}

export interface ErasePreview {
  address: string;
  found: boolean;
  goes: GoesItem[];
  stays: StaysItem[];
  /** Columns of theirs that cannot be emptied (not null, and neither text nor yes/no): left as they are. */
  left: LeftColumn[];
  /**
   * Their numbers another person's row still holds, masked (`+49 ••• 789`): a shared or reassigned line. Only what
   * links to this person goes; the number's conversations with the other person, and its records, stay.
   */
  sharedNumbers: string[];
  /** What a support desk loses of them, as its own screens show it; null when no desk is in scope (`desk/erase.ts`). */
  desk?: DeskErasePart | null;
  /** The address they sign in with, masked, where that is not the one they were asked for by: what is kept under it goes too. */
  signsInAs?: string;
}

export interface EraseResult {
  /** Rows (or entries) changed, by source: `people-crm-contacts`, `copy-…`, `outbox-crm`, `consent`, `campaign-mail`, `campaign-failures`, `mail-errors`, `files`, `downloads`, `audit`, `removed-rows`. */
  counts: Record<string, number>;
  left: LeftColumn[];
  /** Files that could not be deleted (their bytes are still stored). */
  filesFailed: number;
  /** Whether nothing of theirs is left to do. When not, the erasure goes on by itself (`erase-plan.ts`). */
  done: boolean;
  /** The keyed hash the erasure's own audit entry keeps. */
  address: { hash: string; version: number };
  /**
   * The days a person a source found was told on (`YYYY-MM-DD`), one per
   * found person erased who was told: all the erasure keeps of them, in its
   * own audit entry beside the hash ("told on {date}").
   */
  told: string[];
}

/** Their copies' rows, with the columns of each that are theirs: what their files are read from (`copyFileIds`). */
function copyRows(rows: PersonRows): CopyRowFiles[] {
  return rows.databases.flatMap((database) =>
    database.sources.filter((source) => source.kind === 'copy').flatMap((source) => source.rows.map((row) => ({ connectionId: source.connectionId, table: source.table, key: row.key, row: row.before, columns: new Set(row.columns) }))),
  );
}

/**
 * Of a person's files, those no other row names. Their own rows still name
 * them now, and let go of them in a moment. Where a database cannot say, its
 * files stay and are counted: the erasure is reported as not whole, and can
 * be asked for again.
 */
async function withoutNamed(deps: Pick<EraseDeps, 'meta' | 'manager'>, ids: readonly string[], lettingGo: readonly (LettingGo & { connectionId: string })[]): Promise<{ going: string[]; unasked: number }> {
  const by = new Map<string, Set<string>>();
  // One made for no database is asked about wherever a row of theirs is.
  const theirs = [...new Set(lettingGo.map((one) => one.connectionId))];
  for (const id of ids) {
    const at = (await filesRepo(deps.meta).findById(id))?.entityConnectionId ?? null;
    for (const connectionId of at === null ? theirs : [at]) by.set(connectionId, (by.get(connectionId) ?? new Set()).add(id));
  }
  const named = new Set<string>();
  const unasked = new Set<string>();
  for (const [connectionId, some] of by) {
    try {
      const { db, dialect } = await deps.manager.data(connectionId);
      const view = await loadSnapshotView(deps.meta, connectionId, { forPrivacy: true });
      for (const id of await filesStillNamed(db as Kysely<SourceDatabase>, dialect, view, [...some], lettingGo.filter((one) => one.connectionId === connectionId))) named.add(id);
    } catch {
      for (const id of some) unasked.add(id);
    }
  }
  return { going: ids.filter((id) => !named.has(id) && !unasked.has(id)), unasked: [...unasked].filter((id) => !named.has(id)).length };
}

/** The files of their rows and of their copies that go with them. */
async function theirFilesOf(deps: Pick<EraseDeps, 'meta' | 'manager'>, people: readonly PersonRowRef[], rows: PersonRows): Promise<{ going: string[]; unasked: number }> {
  return withoutNamed(deps, [...new Set([...(await rowFileIds(deps.meta, people)), ...(await copyFileIds(deps.meta, copyRows(rows)))])], lettingGoOf(people, rows));
}

/** The rows that let go of their files in a moment. */
const lettingGoOf = (people: readonly PersonRowRef[], rows: PersonRows): (LettingGo & { connectionId: string })[] => [
  ...people.map((row) => ({ connectionId: row.connectionId, table: row.table, key: row.key })),
  ...copyRows(rows).map((row) => ({ connectionId: row.connectionId, table: row.table.id, key: row.key, columns: row.columns })),
];

/** Their own rows, as Adminium's stores find a row (by the table's id or its name). */
function peopleRefs(rows: PersonRows): PersonRowRef[] {
  return rows.databases.flatMap((database) =>
    database.sources.filter((source) => source.kind === 'people').flatMap((source) => source.rows.map((row) => ({ connectionId: source.connectionId, table: source.table.id, tableName: source.table.name, key: row.key }))),
  );
}

const targetOf = ({ connectionId, table, key }: RowTarget): RowTarget => ({ connectionId, table, key });

/** Two lists of rows as one, each row once: as the first says it. */
function joinedRows<Row extends RowTarget>(first: readonly Row[], second: readonly Row[]): Row[] {
  const keyOf = (row: RowTarget): string => JSON.stringify([row.connectionId, row.table, row.key]);
  const seen = new Set<string>();
  return [...first, ...second].filter((row) => !seen.has(keyOf(row)) && seen.add(keyOf(row)) !== undefined);
}

/** Every row found, as the plan keeps it. */
const plannedRows = (rows: PersonRows): PlannedRow[] => rows.databases.flatMap((database) => database.sources.flatMap((source) => source.rows.map((row) => planned({ connectionId: source.connectionId, table: source.table.id, key: row.key, before: row.before }, row.columns))));

/** The rows an earlier run emptied, as the audit's images are scrubbed. */
function plannedImageTargets(found: readonly PlannedRow[], own: readonly RowTarget[]): ImageTarget[] {
  return found.map((row) => ({ connectionId: row.connectionId, table: row.table, keys: [row.key], columns: new Map([[row.key, row.columns]]), own: own.some((one) => sameRow(one, row)) }));
}

/** How many rows of theirs still hold something of them. A mail that tells them their membership ends is still to go out, and is not counted. */
const restOf = (rows: PersonRows): number => rows.databases.reduce((sum, database) => sum + database.sources.filter((source) => source.kind !== 'outbox').reduce((more, source) => more + source.rows.filter((row) => Object.keys(row.values).length > 0).length, 0), 0);

/** Rows of a plan that name another address now: somebody else's since. */
async function givenAway(deps: EraseDeps, person: Person, apps: AppScope): Promise<RowTarget[]> {
  return person.address === '' ? [] : rowsOfOthers(deps, person.rows, person.address, apps);
}

/** The columns of a ticket's audited image that a desk's erase empties. */
const DESK_IMAGE_COLUMNS = ['name', 'email', 'subject', 'body'];

/** A desk's tickets of theirs, by connection and table, as the audit's images are scrubbed. */
function deskImageTargets(tickets: readonly { connectionId: string; table: string; key: string }[]): ImageTarget[] {
  const by = new Map<string, { connectionId: string; table: string; keys: string[] }>();
  for (const one of tickets) {
    const at = `${one.connectionId}\n${one.table}`;
    const target = by.get(at) ?? { connectionId: one.connectionId, table: one.table, keys: [] };
    by.set(at, target);
    if (!target.keys.includes(one.key)) target.keys.push(one.key);
  }
  return [...by.values()].map((one) => ({ ...one, columns: new Map(one.keys.map((key) => [key, DESK_IMAGE_COLUMNS])), own: false }));
}

/** Every row the search found, as it was: what a desk's step reads their names and addresses from. */
const foundRows = (rows: PersonRows): DeskEraseFound[] => foundRowsOf(rows);

const imageTarget = (source: ErasedSource): ImageTarget => ({
  connectionId: source.connectionId,
  table: source.table.id,
  keys: source.rows.map((row) => row.key),
  columns: new Map(source.rows.map((row) => [row.key, row.columns])),
  own: source.kind === 'people',
});

/** Each declared copy kept through a link to one of their rows: a removed copy of it is theirs too. */
function copyLinks(rows: PersonRows): CopyLink[] {
  const out: CopyLink[] = [];
  for (const database of rows.databases) {
    for (const source of database.sources) {
      if (source.kind !== 'people' || source.entry === undefined) continue;
      const parentKeys = source.rows.map((row) => row.key);
      const byLink = new Map<string, { table: string; via: string; columns: string[] }>();
      for (const copy of source.entry.copies) {
        if (copy.via === null) continue;
        const id = `${copy.table}\u0000${copy.via}`;
        const held = byLink.get(id) ?? { table: copy.table, via: copy.via, columns: [] };
        held.columns.push(copy.column);
        byLink.set(id, held);
      }
      for (const link of byLink.values()) out.push({ connectionId: source.connectionId, copyTable: link.table, via: link.via, columns: link.columns, parentTable: source.table.id, parentKeys });
    }
    // A copy reached through a parent of theirs: removed while it linked to that parent (an order line off their order).
    out.push(...(database.chainLinks ?? []));
  }
  return out;
}

/** Their own rows and their copies: what a chat that became one of them is found by. */
/** Every row the search found of theirs, those of a table the law keeps too. */
function rowsInSources(found: PersonFound): LabelPersonRow[] {
  const own = found.sources
    .filter((source) => (source.kind === 'people' || source.kind === 'copy') && source.connectionId !== null && source.table !== null)
    .flatMap((source) => source.keys.map((key) => ({ connectionId: source.connectionId!, table: source.table!, key })));
  const linked = found.lawLinked.flatMap((one) => one.keys.map((key) => ({ connectionId: one.connectionId, table: one.table, key })));
  return [...own, ...linked, ...found.parcelRows.map(({ connectionId, table, key }) => ({ connectionId, table, key }))];
}
function theirRows(rows: PersonRows): TheirRow[] {
  return rows.databases.flatMap((database) =>
    database.sources.filter((source) => (source.kind === 'people' || source.kind === 'copy') && source.numberOnly !== true).flatMap((source) => source.rows.map((row) => ({ connectionId: source.connectionId, table: source.table.id, key: row.key }))),
  );
}

const addErased = (total: TextErased, more: TextErased): void => {
  total.stopEntry += more.stopEntry;
  total.consentRows += more.consentRows;
  total.inboundEvents += more.inboundEvents;
  total.deliveries += more.deliveries;
  total.marketing += more.marketing;
  total.conversations += more.conversations;
};

/** What the erasure takes of their text records: by each number on their rows, and by the number they were found with. */
/** Their own people rows, as consent and conversations name a row. */
function theirPeople(rows: PersonRows): ConsentPerson[] {
  return rows.databases.flatMap((database) => database.sources.filter((source) => source.kind === 'people').flatMap((source) => source.rows.map((row) => ({ connectionId: source.connectionId, table: source.table.id, key: row.key }))));
}

/**
 * The numbers on their rows (and the one they were found by) that another person's row, in any installed app,
 * still holds: a shared or reassigned line. Read before their rows are emptied, which leaves those rows out.
 */
async function sharedNumbersOf(deps: EraseDeps, rows: PersonRows, phone: PhoneTarget | undefined, country: string | null): Promise<Set<string>> {
  const texts = deps.texts;
  const out = new Set<string>();
  if (texts === undefined) return out;
  const theirs = new Set(theirPeople(rows).map((one) => JSON.stringify([one.connectionId, one.table, one.key])));
  const numbers = new Set<string>(phone === undefined ? [] : [phone.e164]);
  for (const target of textTargets(rows)) {
    const e164 = texts.exact(target.phone, country);
    if (e164 !== null) numbers.add(e164);
  }
  const erasedName = await erasedNameOf(deps.meta);
  for (const e164 of numbers) {
    const holding = await findPersonRows({ meta: deps.meta, manager: deps.manager, erasedName, now: deps.now ?? Date.now }, NOBODY, null, { e164, country });
    const other = holding.databases.some((database) =>
      database.sources.some((source) => (source.kind === 'people' || source.numberOnly === true) && source.rows.some((row) => !theirs.has(JSON.stringify([source.connectionId, source.table.id, row.key])))),
    );
    if (other) out.add(e164);
  }
  return out;
}

async function countTexts(deps: EraseDeps, texts: TextErasure, rows: PersonRows, phone: PhoneTarget | undefined, whole: boolean): Promise<TextErased & { shared: string[] }> {
  const total: TextErased = { stopEntry: 0, consentRows: 0, inboundEvents: 0, deliveries: 0, marketing: 0, conversations: 0 };
  const country = phone?.country ?? (await texts.country());
  const shared = whole ? await sharedNumbersOf(deps, rows, phone, country) : new Set<string>();
  const theirs = { theirs: theirPeople(rows) };
  const seen = new Set<string>();
  if (phone !== undefined) {
    seen.add(phone.e164);
    addErased(total, await texts.count({ phone: phone.e164, country, person: null, everywhere: whole, ...(shared.has(phone.e164) ? { shared: theirs } : {}) }));
  }
  for (const target of textTargets(rows)) {
    const e164 = texts.exact(target.phone, country);
    const repeat = e164 !== null && seen.has(e164);
    if (e164 !== null) seen.add(e164);
    addErased(total, await texts.count({ phone: repeat ? null : target.phone, country, person: target.person, everywhere: whole && !repeat, ...(e164 !== null && shared.has(e164) ? { shared: theirs } : {}) }));
  }
  return { ...total, shared: [...shared].sort() };
}

/** Their text records gone, and the numbers that were read, for the job errors. */
async function eraseTexts(deps: EraseDeps, texts: TextErasure, rows: PersonRows, phone: PhoneTarget | undefined, whole: boolean, at: number): Promise<{ erased: TextErased; numbers: string[]; country: string | null }> {
  const total: TextErased = { stopEntry: 0, consentRows: 0, inboundEvents: 0, deliveries: 0, marketing: 0, conversations: 0 };
  const country = phone?.country ?? (await texts.country());
  const shared = whole ? await sharedNumbersOf(deps, rows, phone, country) : new Set<string>();
  const theirs = { theirs: theirPeople(rows) };
  const numbers = new Set<string>();
  if (phone !== undefined) {
    numbers.add(phone.e164);
    addErased(total, await texts.erase({ phone: phone.e164, country, person: null, at, everywhere: whole, ...(shared.has(phone.e164) ? { shared: theirs } : {}) }));
  }
  for (const target of textTargets(rows)) {
    const e164 = texts.exact(target.phone, country);
    const repeat = e164 !== null && numbers.has(e164);
    if (e164 !== null) numbers.add(e164);
    addErased(total, await texts.erase({ phone: repeat ? null : target.phone, country, person: target.person, at, everywhere: whole && !repeat, ...(e164 !== null && shared.has(e164) ? { shared: theirs } : {}) }));
  }
  return { erased: total, numbers: [...numbers], country };
}

/** One exact number from what was typed, read in the server's country. */
async function phoneTargetOf(deps: EraseDeps, raw: string): Promise<PhoneTarget> {
  if (deps.texts === undefined) throw new ValidationFailedError('Erasing by phone is not available here.', { field: 'phone' });
  const country = await deps.texts.country();
  const e164 = deps.texts.exact(raw, country);
  if (e164 === null) throw new ValidationFailedError('That is not a phone number that can be read. Write it with its country code.', { field: 'phone' });
  return { e164, country };
}

/** Their consent rows: by the address, and by each of their rows. */
async function consentIds(consent: ConsentService, address: string, people: readonly PersonRowRef[], others: Others | undefined): Promise<number> {
  const ids = new Set<string>();
  if (address !== '') for (const one of await consent.history({ address }, { limit: 500 })) if (others?.has(one.person?.connectionId, one.person?.table, one.person?.key) !== true) ids.add(one.id);
  for (const row of people) for (const one of await consent.history({ person: { connectionId: row.connectionId, table: row.table, key: row.key } }, { limit: 500 })) ids.add(one.id);
  return ids.size;
}

/** Their ticks held for a click in a mail: by the address, and by each of their rows, as the erasure deletes them. */
async function heldTickIds(consent: ConsentService, address: string, people: readonly PersonRowRef[], others: Others | undefined): Promise<number> {
  const ids = new Set<string>();
  if (address !== '') for (const one of await consent.confirmations.listFor({ address })) if (others?.has(one.person.connectionId, one.person.table, one.person.key) !== true) ids.add(one.id);
  for (const row of people) for (const one of await consent.confirmations.listFor({ person: { connectionId: row.connectionId, table: row.table, key: row.key } })) ids.add(one.id);
  return ids.size;
}

/** Nobody by an address or a row: somebody known by their number alone. */
const NOBODY: Person = { address: '', rows: [], except: [] };

/**
 * What an erasure of the person whose address this is would do, and what it
 * would leave (nothing is written). The rows the address stands on for
 * letters only are somebody else's, and stay (`whose.ts`).
 */
export async function previewErasure(deps: EraseDeps, rawAddress: string, scope?: EraseScope): Promise<ErasePreview> {
  return previewPersonErasure(deps, await personAt(deps, searchAddress(rawAddress), scope?.apps), scope);
}

/** {@link previewErasure} for a person picked before (`whom.ts`). */
export async function previewPersonErasure(deps: EraseDeps, person: Person, scope?: EraseScope): Promise<ErasePreview> {
  return previewTarget(deps, person, undefined, scope);
}

/** {@link previewErasure} for a person known only by phone. `address` in the answer is the number, masked by the route. */
export async function previewPhoneErasure(deps: EraseDeps, rawPhone: string, scope?: EraseScope): Promise<ErasePreview> {
  return previewTarget(deps, NOBODY, await phoneTargetOf(deps, rawPhone), scope);
}

/** {@link previewErasure} for a staff person, their account's rows joined (`staff-person.ts`); `address` is theirs, or empty. */
export async function previewStaffTarget(deps: EraseDeps, address: string, staff: StaffTarget): Promise<ErasePreview> {
  return previewTarget(deps, await staffPerson(deps, address, staff), undefined, undefined, staff);
}

/** A staff person by their account's address: the rows their account names are theirs, whatever the address is there for. */
async function staffPerson(deps: EraseDeps, address: string, staff: StaffTarget): Promise<Person> {
  if (address === '') return NOBODY;
  const person = await personAt(deps, address);
  const theirs = theirPeople(staff.rows);
  return { ...person, except: person.except.filter((row) => !theirs.some((own) => sameRow(row, own))) };
}

async function previewTarget(deps: EraseDeps, person: Person, phone: PhoneTarget | undefined, scope?: EraseScope, staff?: StaffTarget): Promise<ErasePreview> {
  const { address } = person;
  const now = deps.now ?? Date.now;
  const apps = scope?.apps ?? null;
  const whole = apps === null;
  // The stores found by the address alone: never asked about an empty one.
  const byAddress = whole && address !== '';
  // A live membership keeps its member row: it is not among what goes, and says why it stays.
  const memberships = deps.memberships === undefined || (address === '' && person.rows.length === 0) || staff !== undefined ? null : deps.memberships;
  const kept = memberships === null ? [] : await memberships.keepRows(address, apps, person);
  const rows = withoutRows(joinRows(await findPersonRows({ meta: deps.meta, manager: deps.manager, erasedName: await erasedNameOf(deps.meta), now }, person, apps, phone), staff), kept);
  const { others } = rows;
  const people = peopleRefs(rows);
  const goes: GoesItem[] = [];
  for (const database of rows.databases) {
    for (const source of database.sources) {
      if (source.rows.length === 0) continue;
      goes.push({ kind: source.kind, count: source.rows.length, connectionId: source.connectionId, table: source.table.id, app: source.app, label: source.label });
    }
  }
  for (const one of byAddress ? await findFormRows(deps, address) : []) {
    if (one.answers.length > 0 && one.addOn.answers !== null) goes.push({ kind: 'form-answers', count: one.answers.length, connectionId: one.connectionId, table: one.addOn.answers.id, app: one.addOn.key, label: one.addOn.answers.table.label ?? one.addOn.answers.name });
    if (one.files.length > 0 && one.addOn.files !== null) goes.push({ kind: 'form-files', count: one.files.length, connectionId: one.connectionId, table: one.addOn.files.id, app: one.addOn.key, label: one.addOn.files.table.label ?? one.addOn.files.name });
    if (one.invitations.length > 0 && one.addOn.invitations !== null) {
      goes.push({ kind: 'form-invitations', count: one.invitations.length, connectionId: one.connectionId, table: one.addOn.invitations.id, app: one.addOn.key, label: one.addOn.invitations.table.label ?? one.addOn.invitations.name });
    }
  }
  // Counted, and named only as what it is: which table it is in would say what it is about.
  const apart = deps.special === undefined ? 0 : await deps.special.count(theirRows(rows));
  if (apart > 0) goes.push({ kind: 'special', count: apart });
  for (const one of whole ? await findChatRows(deps, address, theirRows(rows), undefined, others) : []) {
    const table = one.addOn.conversations;
    if (table !== null && one.conversations.length > 0) goes.push({ kind: 'chat-conversations', count: one.conversations.length, connectionId: one.connectionId, table: table.id, app: one.addOn.key, label: table.table.label ?? table.name });
  }
  // A narrowed erasure reaches the found people its rows' links reach, never one found by the address alone.
  for (const one of await findFoundPeopleRows(deps, byAddress ? address : '', theirRows(rows), undefined, others)) {
    const table = one.addOn.foundPeople;
    if (table !== null && one.found.length > 0) goes.push({ kind: 'found-people', count: one.found.length, connectionId: one.connectionId, table: table.id, app: one.addOn.key, label: table.table.label ?? table.name });
  }
  // Their reviews: kept, without their name or whose they are.
  for (const { found } of await findReviewsOf(deps, people, apps)) {
    goes.push({ kind: 'reviews', count: found.keys.length, connectionId: found.connectionId, table: found.table.id, app: found.addOn, label: found.table.table.label ?? found.table.name });
  }
  const texts = deps.texts === undefined ? null : await countTexts(deps, deps.texts, rows, phone, whole);
  const consent = (await consentIds(deps.consent, byAddress ? address : '', people, others)) + (texts?.consentRows ?? 0);
  if (consent > 0) goes.push({ kind: 'consent', count: consent });
  const ticks = await heldTickIds(deps.consent, byAddress ? address : '', people, others);
  if (ticks > 0) goes.push({ kind: 'consent-confirmations', count: ticks });
  const textRecords = (texts?.inboundEvents ?? 0) + (texts?.deliveries ?? 0) + (texts?.marketing ?? 0) + (texts?.conversations ?? 0);
  if (textRecords > 0) goes.push({ kind: 'text-records', count: textRecords });
  // Mail they sent in, found by the address alone.
  const received = byAddress && deps.mailIn !== undefined ? await deps.mailIn.count(address) : 0;
  if (received > 0) goes.push({ kind: 'received-mail', count: received });
  // "Pages they saw": by the address, and what they looked at signed in, by their rows.
  const visits = (byAddress ? (await findPageVisits(deps.meta, deps.secret, address, 0)).count : 0) + (await findCustomerActivity(deps.meta, theirRows(rows))).length;
  if (visits > 0) goes.push({ kind: 'page-visits', count: visits });
  // Their invitations to customer surfaces, by the address alone.
  const invites = byAddress ? (await surfaceMembersRepo(deps.meta).findByAddress(hashAddress(addressKey(deps.secret), address))).length : 0;
  if (invites > 0) goes.push({ kind: 'surface-invites', count: invites });
  // Every row of theirs, a kept one too: an order the law keeps stays, and neither its private link nor its label is that record.
  const everyRow = [...theirRows(rows), ...(address === '' ? [] : rowsInSources(await findPerson(deps, person, apps, { rowsOnly: true })))];
  // The private links of status pages that show their rows.
  const links = deps.statusLinks === undefined ? 0 : await deps.statusLinks.count(everyRow);
  if (links > 0) goes.push({ kind: 'status-links', count: links });
  const sends = (await campaignSendIds(deps.meta, address, people, byAddress, others)).length;
  if (sends > 0) goes.push({ kind: 'campaign-mail', count: sends });
  const labelFiles = new Set((await bookingsOfRows(deps.meta, everyRow)).flatMap((one) => [one.labelRef, one.customsRef].filter((id): id is string => id !== null)));
  if (labelFiles.size > 0) goes.push({ kind: 'shipping-labels', count: labelFiles.size });
  const files = (await theirFilesOf(deps, people, rows)).going.filter((id) => !labelFiles.has(id)).length;
  if (files > 0) goes.push({ kind: 'files', count: files });
  // By phone there is no address to search the stores with: what stays is the law's tables that hold the number.
  const stays: StaysItem[] =
    address === '' && person.rows.length === 0
      ? (rows.keptByPhone ?? []).map((one) => ({ kind: 'app-rows', reason: one.reason, count: one.count, keptDays: null, forever: true, connectionId: one.connectionId, table: one.table, app: one.app, label: one.label }))
      : await whatStays(deps.meta, await findPerson(deps, person, apps), byAddress);
  if (staff !== undefined) stays.push(...staff.kept);
  // What they still hold with a balance keeps them until the balance ends (`held-values.ts`).
  for (const one of memberships === null ? [] : await memberships.preview(address, apps, person.rows.length === 0 ? [] : theirRows(rows), person)) stays.push({ kind: 'memberships', reason: 'live-membership', count: one.count, keptDays: null, forever: false, connectionId: one.connectionId, table: one.table });
  for (const one of address === '' && phone === undefined ? [] : await countHeldOf({ meta: deps.meta, manager: deps.manager, now }, { address, phone }, apps)) {
    if (one.emptied > 0) goes.push({ kind: 'copy', held: true, count: one.emptied, connectionId: one.connectionId, table: one.table, app: one.addOn, label: one.label });
    // A number that stands beside somebody else's address goes from that row, and the row stays theirs.
    if (one.numbers > 0) goes.push({ kind: 'copy', count: one.numbers, connectionId: one.connectionId, table: one.table, app: one.addOn, label: one.label });
    if (one.kept > 0) stays.push({ kind: 'held-values', reason: 'live-balance', count: one.kept, keptDays: null, forever: false, connectionId: one.connectionId, table: one.table, label: one.label });
  }
  // A support desk's tickets of theirs, and their address wherever the desk keeps it: a staff person's are not these.
  const desk = deps.desk === undefined || staff !== undefined ? null : await deps.desk.preview({ address, byAddress: address !== '', apps, rows: foundRows(rows), others });
  for (const one of desk?.goes ?? []) goes.push({ kind: 'desk', count: one.count, connectionId: one.connectionId, table: one.table, label: one.label });
  const found = goes.length > 0 || stays.some((item) => item.count !== null && item.count > 0) || (texts?.stopEntry ?? 0) > 0 || (byAddress && (await deps.consent.stop.entryFor(address)) !== null);
  // A number of theirs another person's row still holds: its conversations and records stay with that person.
  return { address, found, goes, stays, left: rows.left, sharedNumbers: (texts?.shared ?? []).map(maskPhone), ...(deps.desk === undefined ? {} : { desk: desk?.desk ?? null }) };
}

/** {@link previewErasure} for somebody named by their one row, with what is kept under the address they sign in with. */
export async function previewRowErasure(deps: EraseDeps, one: RowTarget, scope?: EraseScope): Promise<ErasePreview> {
  return previewPersonErasure(deps, await personOfRow(deps, one, scope?.apps), scope);
}

/** Erases somebody named by their one row, as {@link previewRowErasure} finds them. */
export async function eraseRowPerson(deps: EraseDeps, one: RowTarget, scope?: EraseScope): Promise<EraseResult> {
  return erasePersonOf(deps, await personOfRow(deps, one, scope?.apps), scope);
}

/** Erases the person whose address this is (see the header). */
export async function erasePerson(deps: EraseDeps, rawAddress: string, scope?: EraseScope): Promise<EraseResult> {
  const address = searchAddress(rawAddress);
  // The keeping sweep names the rows it erases, whatever the address is there for, as long as they still hold it (a row may be somebody else's by now).
  if (scope?.only !== undefined) {
    const { rows } = scope.only;
    const still = (await holdersOf(deps, address, scope.apps)).letters.filter((one) => rows.some((row) => sameRow(row, one)));
    return eraseTarget(deps, { address, rows: still, except: [] }, undefined, scope);
  }
  // Who objects through the link in a mail holds the mailbox it went to, and means the row that mail was about: theirs by both. Nobody else's row goes with them.
  return erasePersonOf(deps, await personAt(deps, address, scope?.apps, scope?.objecting), scope);
}

/** Erases a person picked before (`whom.ts`). One cut short is gone on with, where it stopped. */
export async function erasePersonOf(deps: EraseDeps, person: Person, scope?: EraseScope): Promise<EraseResult> {
  const apps = scope?.apps ?? null;
  const open = await openPlanFor(deps, { address: person.address === '' ? undefined : person.address, rows: person.rows }, apps);
  if (open === null) return eraseTarget(deps, person, undefined, scope);
  const went = await goOn(deps, open, person);
  // The same person, and no more asked for than the plan covers. Else what is theirs beside it goes as well.
  const covered = open.plan.address === person.address && (open.apps === null) === (apps === null) && (apps === null || [...apps].every((app) => open.apps?.has(app)));
  if (covered || (person.rows.length === 0 && !(await holdsAnything(deps, person, apps)))) return went;
  return together(went, await eraseTarget(deps, person, undefined, scope));
}

/** Whether anything is kept of them at all, the do-not-email list aside. */
const holdsAnything = async (deps: EraseDeps, person: Person, apps: AppScope): Promise<boolean> => (await findPerson(deps, person, apps)).sources.some((source) => source.kind !== 'stop-list');

/** The erasure cut short that was about them, gone on with; null when there is none within the asker's reach. */
export async function finishErasure(deps: EraseDeps, asked: PlanAsked, apps: AppScope): Promise<EraseResult | null> {
  const open = await openPlanFor(deps, asked, apps);
  return open === null ? null : goOn(deps, open);
}

/** Goes on with a plan. A row somebody else has been given since is left alone: it names another address now. */
export async function goOn(deps: EraseDeps, open: OpenPlan, now?: Person, running = false): Promise<EraseResult> {
  const { plan } = open;
  const person = personOfPlan(plan, now);
  const gone = await givenAway(deps, person, open.apps);
  const still = { ...person, rows: person.rows.filter((row) => !gone.some((one) => sameRow(one, row))) };
  return eraseTarget(deps, still, plan.phone ?? undefined, { apps: open.apps, by: open.by }, undefined, { ...open, running, gone });
}

const together = (a: EraseResult, b: EraseResult): EraseResult => {
  const counts = { ...a.counts };
  for (const [kind, count] of Object.entries(b.counts)) counts[kind] = (counts[kind] ?? 0) + count;
  return { counts, left: [...a.left, ...b.left], filesFailed: a.filesFailed + b.filesFailed, done: a.done && b.done, address: b.address, told: [...a.told, ...b.told] };
};

/** Erases a staff person: their address's rows (when they have a real one) and their account's (`staff-person.ts`). */
export async function eraseStaffTarget(deps: EraseDeps, address: string, staff: StaffTarget): Promise<EraseResult> {
  return eraseTarget(deps, await staffPerson(deps, address, staff), undefined, undefined, staff);
}

/** Erases the person known by this phone number (see the header). */
export async function erasePhonePerson(deps: EraseDeps, rawPhone: string, scope?: EraseScope): Promise<EraseResult> {
  const phone = await phoneTargetOf(deps, rawPhone);
  return (await finishErasure(deps, { phone }, scope?.apps ?? null)) ?? eraseTarget(deps, NOBODY, phone, scope);
}

async function eraseTarget(deps: EraseDeps, person: Person, phone: PhoneTarget | undefined, scope?: EraseScope, staff?: StaffTarget, open?: OpenPlan & { running: boolean; gone: readonly RowTarget[] }): Promise<EraseResult> {
  const { meta, consent } = deps;
  const { address } = person;
  const now = deps.now ?? Date.now;
  const apps = scope?.apps ?? null;
  const only = scope?.only;
  const workspace = apps === null && only === undefined;
  // The stores found by the address alone: never asked about an empty one.
  const whole = workspace && address !== '';
  const started = now();
  // The keys first: while they cannot be read, nothing is touched (the caller answers 503).
  const subject = staff?.subject ?? (phone !== undefined ? textSubject(phone.e164) : address === '' && person.rows[0] !== undefined ? rowSubject(person.rows[0]) : address);
  const hash = await personHash(meta, deps.secret, subject);
  // Their downloads, by whatever they were asked for with: a staff person's account, their address, a row they were picked by.
  const subjects = new Set([subject, ...(address === '' ? [] : [address]), ...person.rows.map(rowSubject)]);
  const hashes = (await Promise.all([...subjects].map((one) => personHashes(meta, deps.secret, one)))).flat();
  const erasedName = await erasedNameOf(meta);
  // A live membership's member row is kept whole until the membership ends.
  const memberships = deps.memberships === undefined || (address === '' && person.rows.length === 0) || staff !== undefined || only !== undefined ? null : deps.memberships;
  const kept = memberships === null ? [] : await memberships.keepRows(address, apps, person);
  const all = withoutRows(joinRows(await findPersonRows({ meta, manager: deps.manager, erasedName, now }, person, apps, phone), staff), kept);
  const { others } = all;
  const narrowed = only === undefined ? all : onlyTheseRows(all, only.rows);
  // Before anything is touched: a person on hold is not erased.
  const held = await holdsRepo(meta).heldKeys();
  if (theirRows(narrowed).some((row) => isRowHeld(held, row.connectionId, row.table, row.key))) throw recordKept();
  const forms = whole ? await findFormRows(deps, address) : [];
  // Found before their rows are emptied: a chat that became one of them is found by the row's key, which stays.
  const chats = workspace ? await findChatRows(deps, address, theirRows(narrowed), undefined, others) : [];
  // …and so is a found person's row, which names their row by its key (a narrowed erasure: only by their rows).
  const foundPeople = only !== undefined ? only.found : await findFoundPeopleRows(deps, whole ? address : '', theirRows(narrowed), undefined, others);
  // A sole trader's company row is theirs: emptied with them.
  const rows = await withSoleTraders(deps, narrowed, foundPeople, erasedName);
  const people = peopleRefs(rows);
  // Found while their rows still hold their address. A narrowed erasure takes only the rows it was given.
  const everyRow = [...theirRows(rows), ...(only === undefined && address !== '' ? rowsInSources(await findPerson(deps, person, apps, { rowsOnly: true })) : [])];
  const counts: Record<string, number> = {};
  const theirFiles = await theirFilesOf(deps, people, rows);

  // Everything above only read. What is to do is written down now: once their rows are empty, nothing says any more whose the rest is (`erase-plan.ts`).
  // The keeping sweep names its rows and a staff account says its own, so both are found again without it.
  const plan: ErasePlan | null =
    only !== undefined || staff !== undefined
      ? null
      : {
          asked: open?.plan.asked ?? scope?.asked?.address ?? '',
          name: open?.plan.name ?? scope?.asked?.name ?? null,
          child: open?.plan.child ?? (scope?.asked?.child === undefined ? null : targetOf(scope.asked.child)),
          address,
          rows: joinedRows(theirPeople(rows), person.rows).map(targetOf),
          except: person.except.map(targetOf),
          phone: phone ?? null,
          started: open?.plan.started ?? started,
          found: joinedRows(open?.plan.found.filter((row) => !open.gone.some((one) => sameRow(one, row))) ?? [], plannedRows(rows)),
          files: [...new Set([...(open?.plan.files ?? []), ...theirFiles.going])],
        };
  let planId: string | null = null;
  if (plan !== null) {
    const written = { apps, by: scope?.by ?? '', plan };
    if (open?.running === true) await updatePlan(meta, deps.secret, { ...written, id: (planId = open.id) });
    else {
      planId = await writePlan(meta, deps.secret, written, now());
      if (open !== undefined) await dropPlan(meta, open.id, now());
    }
  }
  /** What the plan found, for the steps that read what a row said before it was emptied. */
  const earlier = plan?.found ?? [];

  // Their memberships first, while their rows still hold their address: a live one is cancelled at its period's end.
  // Their mail was found above, before this: the "your membership ends" mail the cancel queues goes out.
  const forgotten = memberships === null ? null : await again(() => memberships.forget(address, apps, theirRows(narrowed), person));
  if (forgotten !== null && forgotten.kept > 0) counts['membership-kept'] = forgotten.kept;
  if (forgotten !== null && forgotten.emptied > 0) counts['membership-emptied'] = forgotten.emptied;

  // Before anything else of theirs goes: what the law protects most, by their rows' keys, with its files.
  const apart = deps.special === undefined || only !== undefined ? 0 : await again(() => deps.special!.erase(theirRows(rows)));
  if (apart > 0) counts['special'] = apart;

  // 1. Still stopped, by the hash alone. The do-not-email list is the workspace's: an erasure for some apps leaves it.
  //    The keeping sweep's stops the found person: a source that finds them again is refused.
  if (whole || (only !== undefined && address !== '')) {
    await again(() => consent.eraseDisplay(address, { addIfMissing: true, at: started }));
    counts['stop-list'] = 1;
  }

  // The number's stop entry too, first for the same reason. The keeping sweep's found person was never texted.
  let quoted: { numbers: string[]; country: string | null } | null = null;
  if (deps.texts !== undefined && only === undefined) {
    const { erased, numbers, country } = await again(() => eraseTexts(deps, deps.texts!, rows, phone, workspace, started));
    if (erased.stopEntry > 0) counts['text-stop-list'] = erased.stopEntry;
    if (erased.consentRows > 0) counts['text-consent'] = erased.consentRows;
    if (erased.inboundEvents > 0) counts['inbound-events'] = erased.inboundEvents;
    if (erased.deliveries > 0) counts['text-deliveries'] = erased.deliveries;
    if (erased.marketing > 0) counts['text-marketing'] = erased.marketing;
    if (erased.conversations > 0) counts['text-conversations'] = erased.conversations;
    if (workspace) quoted = { numbers, country };
  }

  // 2. Their sessions and open sign-in links.
  if (deps.signIns !== undefined) {
    for (const database of rows.databases) {
      for (const source of database.sources) {
        if (source.kind !== 'people') continue;
        for (const row of source.rows) {
          await again(() => deps.signIns!({
            connectionId: source.connectionId,
            table: source.table,
            action: 'delete',
            entity: { connectionId: source.connectionId, table: source.table.id, pk: row.pk, label: pkLabel(source.table, row.pk) },
            before: row.before,
            after: null,
            origin: 'dashboard',
          }));
        }
      }
    }
  }

  // The private links about them end now, while their rows still say which they are, and before anything is emptied:
  // when this fails, the erasure fails whole and can be asked for again.
  if (deps.statusLinks !== undefined) {
    const ended = await again(() => deps.statusLinks!.end(everyRow));
    if (ended > 0) counts['status-links'] = ended;
  }

  // 3. Their consent rows, and first their ticks held for a click in a mail (counted on their own).
  let ticks = whole ? await again(() => consent.confirmations.deleteFor({ address }, person.except)) : 0;
  for (const row of people) ticks += await again(() => consent.confirmations.deleteFor({ person: { connectionId: row.connectionId, table: row.table, key: row.key } }));
  if (ticks > 0) counts['consent-confirmations'] = ticks;
  let deleted = whole ? await again(() => consent.deleteForPerson({ address }, person.except)) : 0;
  for (const row of people) deleted += await again(() => consent.deleteForPerson({ person: { connectionId: row.connectionId, table: row.table, key: row.key } }));
  counts['consent'] = deleted;
  // Invitations to a customer surface's group: the address goes off every list it was on.
  if (whole) {
    const invites = await again(() => surfaceMembersRepo(meta).eraseAddress(hashAddress(addressKey(deps.secret), address)));
    if (invites > 0) counts['surface-invites'] = invites;
  }

  // 4. Campaign sends, downloads, files on their rows.
  counts['campaign-mail'] = await blankCampaignSends(meta, await campaignSendIds(meta, address, people, whole, others), now());
  // Mail they sent in, with its stored body and any file of it.
  if (whole && deps.mailIn !== undefined) {
    const received = await again(() => deps.mailIn!.erase(address));
    if (received > 0) counts['received-mail'] = received;
  }
  if (whole) {
    const mail = await sweepMailAddress(meta, address, now());
    counts['campaign-failures'] = mail.runs;
    counts['mail-errors'] = mail.sends + mail.jobs;
  }
  if (quoted !== null && deps.texts !== undefined) {
    const { numbers, country } = quoted;
    const cleared = await again(() => deps.texts!.clearQuotedErrors(numbers, country));
    if (cleared > 0) counts['text-errors'] = cleared;
  }
  const downloads = await again(() => privacyExportsRepo(meta).deleteAboutPerson(hashes, whole || scope === undefined ? {} : { requestedBy: scope.by }));
  let filesFailed = 0;
  for (const fileId of downloads.fileIds) {
    const file = await filesRepo(meta).findById(fileId);
    if (file === null) continue;
    try {
      await deps.storage.remove(file);
      await again(() => filesRepo(meta).purge(file.id));
    } catch {
      filesFailed += 1;
    }
  }
  counts['downloads'] = downloads.deleted;
  const labels = await eraseLabelsOfRows({ meta, storage: deps.storage }, everyRow, now());
  if (labels.deleted > 0) counts['shipping-labels'] = labels.deleted;
  filesFailed += labels.failed;
  const files = await purgeRowFiles(meta, deps.storage, plan === null ? theirFiles.going : (await withoutNamed(deps, plan.files, lettingGoOf(people, rows))).going);
  counts['files'] = files.purged;
  filesFailed += files.failed + theirFiles.unasked;

  // Their reviews, found while their rows still name them: blanked with their rows, and scrubbed from the log with them.
  const reviewed = await findReviewsOf(deps, people, apps);

  // 5. The audit log and the removed-row history.
  const targets = [
    ...rows.databases.flatMap((database) => database.sources.map(imageTarget)),
    ...formImageTargets(forms),
    // What an earlier run emptied: an entry written about it while that one ran.
    ...(open === undefined ? [] : plannedImageTargets(earlier, theirPeople(rows))),
    // A review's name and whose it is, in what the log kept of it.
    ...reviewed.map(({ found }): ImageTarget => ({ connectionId: found.connectionId, table: found.table.id, keys: found.keys, columns: new Map(found.keys.map((key) => [key, ['shown_name', 'person_table', 'person_key']])), own: false })),
  ];
  const removed = await scrubRemovedRows(meta, targets, copyLinks(rows));
  let audit = await scrubAuditImages(meta, [...targets, ...removed.copies]);
  // With no address there is nothing to look for, and the search would read the whole log.
  const swept = address === '' ? { audit: 0, removedRows: 0, rows: [] } : await sweepAddress(meta, address, others);
  counts['removed-rows'] = removed.changed + swept.removedRows;
  // An order already deleted is in no search, and its label is still in the bin until its 90 days are up.
  const removedLabels = await eraseLabelsOfRows(
    { meta, storage: deps.storage },
    [...removed.copies.flatMap((one) => one.keys.map((key) => ({ connectionId: one.connectionId, table: one.table, key }))), ...(whole ? swept.rows : [])],
    now(),
  );
  if (removedLabels.deleted > 0) counts['shipping-labels'] = (counts['shipping-labels'] ?? 0) + removedLabels.deleted;
  filesFailed += removedLabels.failed;

  // What is found by their rows alone, before those lose their address: an erasure refused after them is asked for again, and finds no row of theirs.
  let blanked = 0;
  for (const { db, found } of reviewed) blanked += await blankReviews(db, found);
  if (blanked > 0) counts['reviews'] = blanked;
  Object.assign(counts, await eraseChatRows(chats, deps.chatForget));
  // What they looked at signed in as a customer, kept under their rows.
  const looks = await again(() => eraseCustomerActivity(meta, theirRows(rows)));
  if (looks > 0) counts['customer-activity'] = looks;

  // 6. Their rows.
  Object.assign(counts, await writePersonRows(rows));
  // A support desk's tickets of theirs, read by what their rows were: their words, the name in staff's, their addresses and held mail.
  const deskTickets: { connectionId: string; table: string; key: string }[] = [];
  if (deps.desk !== undefined && staff === undefined) {
    const desk = await deps.desk.erase({ address, byAddress: only === undefined && address !== '', apps, rows: joinedRows(earlier, foundRows(rows)), others });
    if (desk.counts !== null) Object.assign(counts, desk.counts);
    deskTickets.push(...desk.tickets);
    // Each change of their tickets was audited with the ticket's image, and the desk finds tickets the search did not:
    // those images lose what the desk step empties, now and for an entry written while this ran.
    const ticketTargets = deskImageTargets(desk.tickets);
    audit += await scrubAuditImages(meta, ticketTargets);
    targets.push(...ticketTargets);
    if (desk.fileIds.length > 0) {
      // `desk-files` counts their rows; the stored files go with their bytes, counted with the rest.
      const ticketFiles = await withoutNamed(deps, [...new Set(desk.fileIds)], desk.tickets);
      const gone = await purgeRowFiles(meta, deps.storage, ticketFiles.going);
      counts['files'] = (counts['files'] ?? 0) + gone.purged;
      filesFailed += gone.failed + ticketFiles.unasked;
    }
  }
  // What they hold on an add-on's table: emptied where its value has ended, kept and marked where it has not.
  if (only === undefined && (address !== '' || phone !== undefined)) {
    const held = await forgetHeldOf({ meta, manager: deps.manager, now }, { address, phone }, apps);
    if (held.numbers > 0) counts['held-numbers'] = held.numbers;
    audit += await scrubAuditImages(meta, held.images);
    targets.push(...held.images);
    if (held.emptied > 0) counts['held-emptied'] = held.emptied;
    if (held.kept > 0) counts['held-kept'] = held.kept;
  }
  Object.assign(counts, await eraseFormRows(forms, erasedName, deps.answerFiles));
  // The people a source found: gone, but for the days they were told on.
  const found = await eraseFoundPeopleRows(foundPeople);
  Object.assign(counts, found.counts);
  // "Pages they saw": the visitors joined to their address, with their visits.
  if (whole) {
    const gone = await again(() => erasePageVisits(meta, deps.secret, address));
    if (gone.visits > 0 || gone.visitors > 0) Object.assign(counts, { 'page-visits': gone.visits, visitors: gone.visitors });
  }
  // Written without an announcement, so the sync is told: what their rows put in staff calendars is written again, nameless.
  if (deps.calendars !== undefined) {
    const gone = {
      address: whole ? address : '',
      rows: joinedRows(earlier, foundRows(rows)).map(targetOf),
    };
    const told = await again(() => deps.calendars!.onErased(gone)).catch(() => ({ events: 0, accounts: 0 }));
    if (told.events > 0) counts['calendar-events'] = told.events;
    if (told.accounts > 0) counts['calendar-accounts'] = told.accounts;
  }
  // Their tickets' links, mailed to the address that is gone: none opens anything again.
  if (deps.deskLinks !== undefined) {
    // …a desk's tickets from an address the search did not know too: `onErased` takes each ticket once.
    const written = joinedRows(joinedRows(earlier, foundRows(rows)).map(targetOf), deskTickets);
    const stopped = await again(() => deps.deskLinks!.onErased(written, now())).catch(() => 0);
    if (stopped > 0) counts['desk-links'] = stopped;
  }
  // A link made while this ran: a message on its way, or somebody at the desk.
  if (deps.statusLinks !== undefined) {
    const late = await again(() => deps.statusLinks!.end(joinedRows(everyRow, earlier.map(targetOf)))).catch(() => 0);
    if (late > 0) counts['status-links'] = (counts['status-links'] ?? 0) + late;
  }
  // An entry written about one of their rows while this ran.
  audit += await scrubAuditImages(meta, targets, plan?.started ?? started);
  counts['audit'] = audit + swept.audit;

  // A child picked by their row: nobody follows them any more.
  if (plan?.child !== null && plan?.child !== undefined) {
    const ended = await endLinksTo(deps, plan.child, apps);
    if (ended > 0) counts['guardian-links'] = ended;
  }
  // Read once more: a row written while this ran is theirs still.
  const rest = plan === null ? 0 : restOf(withoutRows(await findPersonRows({ meta, manager: deps.manager, erasedName, now }, { ...person, rows: plan.rows }, apps, phone), kept));
  const done = rest === 0 && filesFailed === 0;
  if (planId !== null && plan !== null && done) {
    // A support desk writes all the time: its second run is still to come, and knows them by the same list.
    if (open?.running !== true && 'desk-tickets' in counts) await updatePlan(meta, deps.secret, { id: planId, apps, by: scope?.by ?? '', plan }, true);
    else await dropPlan(meta, planId, now());
  }

  return { counts, left: rows.left, filesFailed, done, address: { hash: hash.hash, version: hash.version }, told: found.told };
}
