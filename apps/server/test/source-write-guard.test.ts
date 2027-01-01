// SPDX-License-Identifier: MIT
/**
 * Every write to a source database goes through `crud/write-service.ts`, so
 * that project hooks run for all of them. This test fails when a new direct
 * write appears anywhere else in the server.
 *
 * It reads the source, not the running server: a write path nobody tests is
 * exactly the one that would slip past a behavioural check. Adminium's own
 * `adminium_*` tables are not source tables and are ignored.
 *
 * A file on the list below writes rows for a reason that has nothing to do
 * with a user's record. Adding to the list needs that reason.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..', 'src');

const ALLOWED: Record<string, string> = {
  'crud/write-service.ts': 'the write service itself',
  'crud/second-factor.ts':
    "whether a staff member has a second factor, a yes or no only Adminium keeps (`rules.secondFactor`): set on every row naming the person when they set one up or take it off. No writer's value is ever kept for it, no rule moves on it, and a write of the row through the write service works it out again",
  'email/inbound/attachments/repo.ts':
    "a received mail's files, one row each in Adminium's own meta table `adminium_mail_files` (named through a constant, so this guard cannot tell it from a source table): never a person's record, and no hook, rule or live frame is owed for it. The row a file is kept on is written by the desk door through the write service",
  'ledgers/old-receipts.ts':
    "the receipts of rows that are gone, set aside by a mark behind the table they name, so a new row under the same number is not taken for the old one: an add-on's table no person writes, only the names of tables in it change, and no receipt is deleted. It runs inside the write that makes the new row, once an app's tables are dropped, or at a start of the server that follows up an uninstall by an older version, which the audit log says",
  'ledgers/close-receipts.ts':
    "a receipt nobody will work out any more, marked as done with no row behind it because a person who keeps the add-ons said so: an add-on's receipt table no person, hook or rule writes, and only its state moves; the route writes the audit entry",
  'ledgers/old-links.ts':
    "the add-ons' own rows that name a row that is gone, set aside by the same mark, and named again when a deletion is undone: only the stored name of the table changes, and a text that must be unique and begins with that name, so no value a rule of the table may refuse or decide. It runs beside the receipts, in the same write, and the audit log says how many rows of which table were set aside",
  'reviews/take.ts':
    "a customer's review, written by Adminium into the add-on's own reviews table with the row's stamp, in one transaction under the row's lock: every column the server's own, the add-on's table one no person, hook or rule writes, and the stamp the reviewed row's only change, told to the rules as a change of that row after it commits",
  'reviews/tables.ts':
    "a reviews add-on's totals, kept by Adminium alone inside the write of the review whose state moved (or worked out again from the published reviews): a table no person, hook or rule writes",
  'reviews/erase.ts':
    "a forgotten person's reviews losing their name and whose they are, inside the forgetting or the erasure: Adminium's own columns of the add-on's table, as an erasure empties a person's other rows",
  'routes/reviews/index.ts':
    "a review deleted for good by an Admin, with a reason, under the delete grant: the add-on's reviews table is sealed to every person's delete in the write service, and this delete keeps no removed-row image (it would keep the words); the totals move in the same transaction, the audit entry is written by the route, and the removal is told to the rules by its key and stars alone",
  'crud/settle-many.ts':
    "the write service's own settle, for the parents of many rows at once: totals, balances and the formulas over them, Adminium's own columns of rows it already holds, in the save's transaction — no rule of the table decides them, and the write service tells of each row as it does after settling one",
  'crud/follow.ts':
    "the write service's own copies, brought into step on the rows that follow the one it saved or settled (`writeFollowers`): only the followed columns and what is worked out from them, Adminium's own, by key, in the save's transaction on rows it holds — no rule of the table decides them, and the write service tells of each row as it does after a save",
  'crud/band.ts':
    "a total's band picked again inside the write service's own settle (`settleParent`): the link and what is copied through it, Adminium's own columns of the parent row it already holds, written as the settle writes its totals and formulas — no rule of the table decides them and no hook or live frame is owed for a value nobody typed",
  'schema-ddl/sqlite-rebuild.ts': 'a schema change: rows are copied into the rebuilt table unchanged',
  'schema-ddl/compile.ts': 'a schema change: a required MySQL time added to a table gives the rows already there the current time',
  'routes/desktop-local-db/handlers.ts': "the desktop app's placeholder rows in a database it has just created",
  'public-api/hold-replace.ts':
    "a buyer's replaced hold: its end brought forward inside the new hold's own write, so it stops counting as a lapsed hold does; the move a lapse makes follows as an ordinary write",
  'crud/capacity/judge.ts':
    "a waitlist claim's release (`reserved.releaseTo`): the kept places it took move to their released state inside the claim's own write, under the pool's lock the judge holds — their state column only, with no audit row or live frame of their own",
  'schema-ddl/rename-repair.ts':
    "a renamed table's stored name, rewritten in the columns that keep one (a receipt's source and line): Adminium's own mend of its own text, on rows no rule of the table may refuse or decide",
  'crud/booking-busy.ts':
    "a connected calendar's busy times, swapped per account and window in one transaction under the booking guard's venue-day locks: a private table only Adminium writes, whose rows no person can write or read, so no rule, hook or live frame is owed for them",
  'desk/mail/rows.ts':
    "what a desk's mail does to a ticket: a message's delivery and an event row (tables only the desk door writes), and on the ticket only columns Adminium alone decides (address state, the personal link's code, end, stop and epoch), each under the ticket's lock; no role can write any of them, and every door refuses them",
  'payments/refund-notes-sweep.ts':
    "a record's own key set to itself, on SQLite alone: no value changes, and the one writer SQLite has waits for a save another process has open, as `FOR UPDATE` does on the other two; the look that follows only reads",
  'desk/door-rows.ts':
    "the desk door's own statements (`origin: 'desk'`): a ticket opened from a mail or the web form, its message, files, people, tags and history, a held mail, a customer found or made by their address, a state moved, a ticket handed back from a person who left; tables and columns every other door refuses (`desk/gate.ts`), written in the intake's or the verb's one transaction under the ticket's, the sender's and the team's locks, and told to live screens, rules and the audit as the desk's own write once it commits (`desk/intake.ts`)",
  'leave/rows.ts':
    "a person's leave as Adminium keeps it (their day rows, what each charges, lots, entries, year figures, events and notices): tables no role can write and every door refuses (`leave/gate.ts`), written only inside the leave save's own transaction under the person's lock",
  'desk/help.ts':
    "a help centre's count of missed searches (one row per query and language: the words searched, folded, never a person's, and a count and a time), added to by the desk's search and swept after ninety days by the desk's own job: a count about no person or record, so no hook, rule or live frame is owed for it, on a table the desk word names and the public door never shows",
  'desk/clocks.ts':
    "a ticket's clocks as Adminium keeps them (a round made, paused or stopped, and the ticket's due, risk and miss times worked from its rounds), as the system: tables and columns every other door refuses (`desk/gate.ts`), written by the desk's own record events and its re-plan job, so a save would only run the desk's watch again on its own write; a stopped round is never written again",
  'leave/periods/bundle.ts':
    "the nightly sweep's step for a record class the app marks `bundle`: one person's closed year past its period (a request's events, sick record and notes, and the request) deleted whole, as the system, under the person's lock and never for a held person; no person's save is involved, and nothing still kept depends on what goes",
  'demo/copies.ts':
    "a public demo's list of visitors' copies, in a control database of the operator's own that is no source and holds no person's record: a line when a copy is made, gone with the copy",
  'crud/rows-naming.ts':
    "a leaver's rows handed to somebody else, as the person is suspended or removed: only the columns that decide whose a row is, a database's rows in one transaction, with one audit entry a table and the count (`rbac/hand-over.ts`) — no hook, rule or live frame a row, for a person who is no longer here",
  'crud/guardian-address.ts':
    "a guardian link's proofs emptied, and a link proved no longer taken out of the active state, inside the write that changed a person's sign-in address (the write service's `written` step, in its transaction): proofs no writer may set for anyone (`crud/guardian-links.ts`), cleared so the new mailbox proves itself again; the address change's own audit entry and live frame carry it",
  'outbox/release.ts':
    "a removed row's mail (`outbox.onDelete: release`): inside the delete's own write, the outbox rows that link to it lose the link, as a foreign key's ON DELETE SET NULL would, and its messages that had not gone are skipped as removed — put back as they were when the delete removes nothing; the delete's audit and live frame carry it",
  'apps/derived-fill.ts':
    "an app update's fill of the derived columns it adds or changes (copies, formulas, rollups, balances) on the rows already there: Adminium's own columns, by key, in one transaction with the write path's own pieces, as a settle writes them — no rule of the table decides them and no hook or live frame is owed for a value nobody typed",
  'apps/worked-out-later.ts':
    "an add-on update's fill of the columns its new version works out (copies, formulas, totals, balances) on the rows already there: Adminium's own columns, by key, a page at a time under the rows' lock, for the reasons `apps/derived-fill.ts` gives",
  'apps/people-carry.ts':
    "an app update's one-time carry of each person's newest old answer into their declared consent column, as a yes (or no) with no record: by key, in one transaction, never through a save, which would stamp the update's runner as the one who ticked it and tell the consent log a change nobody made",
  'apps/manifest-seeds.ts':
    "a starting row's link to a later starting row, filled once both are in: the rows themselves were written through the write service inside the same transaction, and the link is the value the file names, not anything a person typed",
  'apps/retired-columns.ts':
    "an app update's one-time link of the rows a retired column names: only the empty link column, set to the row the old value names, by key, in one transaction of the app's database, as the derived fill writes its columns; nobody changed the row, so no stamp moves, no rule is told and no hook or live frame is owed",
  'apps/sample-ledger.ts':
    "an app's sample-data ledger, kept in step: Adminium's own list of the sample rows, never the rows themselves — a row it made of sample rows entered, a hash recorded again after its own write",
  'apps/sample-data.ts':
    "an app's sample-data ledger: Adminium's own list of the rows it added; the sample rows themselves go through the write service (and what a sample fills in a row already there, `@fillEmpty`, is written and emptied again as that list says)",
  'consent/apply-column.ts':
    "a consent-log event mirrored into the declared yes/no column and its strict stamps, as the system: a save would drop the stamps it is given and keep naming whoever ticked the box last, so the door writes the column, its who (the event's staff member, or nobody) and its when (the event's time) in one statement and audits it itself",
  'forms/answers.ts':
    "a stranger's form answers deleted by the engine (a person's erasure, the keeping sweep) through the one function every engine deletion of answers goes through, as the system: answers are Adminium's own record, written by Adminium alone, and no role, rule or hook of the add-on has a say in their removal",
  'forms/answer.ts':
    "a stranger's own answer, which Adminium alone writes, turned from `none` to `pending` in one guarded statement just after it is kept, when its unconfirmed yes would replace an earlier no: the answer then waits for its confirmation link as one with confirmation asked does; no rule or hook watches a table nobody else writes",
  'forms/confirm.ts':
    "a forms add-on's answer row, which Adminium alone writes (no role, grant or step of the add-on does): a sign-up confirmed by its mail's link turns `confirmed` only from `pending`, in one guarded statement so two presses confirm once, and the sweep lets a sign-up still waiting after its link's days go (`expired`); no rule or hook watches a table nobody else writes, and the consent log is the record",
  'outbox/survey-link.ts':
    "a named survey's invitation keeps the hash of the token its mail carries and when it stops, written as the system once the message is claimed and only while the invitation is unanswered: Adminium's own record of a link it made, never a person's save",
  'retention/class-pass.ts':
    "the nightly sweep carries out a record class the app declares and the owner can change: a row past its period has its named columns emptied, by key, as the system, in short transactions and never a held row; no person's save is involved, so there is no write to judge",
  'retention/let-go.ts':
    "the nightly sweep's deletes of a record class's rows past their period, by key, as the system, in short transactions and never a held row, with the links that may be empty let go in the same one, as a foreign key's ON DELETE SET NULL would: no person's save is involved, so there is no write to judge, and an emptied link is nobody's change to tell",
  'retention/left-behind.ts':
    "what a posting of a row the keeping sweep let go had left on an add-on's table, emptied or deleted by key, as the system, in short transactions under the holds' lock and never for anybody on hold: no person's save is involved, and an add-on's own rules have no say in a person's data going (privacy/erase-rows.ts)",
  'privacy/copies-left.ts':
    "what an add-on's rows still held of people removed while it didn't say what they hold, emptied or deleted by key once it does, as the system, each row read again under the holds' lock and never for anybody on hold: only what the removal itself would have written, for the reasons the erasure of a person's rows gives (privacy/erase-rows.ts)",
  'privacy/form-answers.ts':
    "the survey invitations sent to an erased person lose the address and the name, by key, as the system, under the privacy action, for the reasons the erasure of their own rows gives (privacy/erase-rows.ts)",
  'privacy/held-values.ts':
    "what a person holds on an add-on's table (a pack, a gift card), written as the system: their details emptied or marked when they are forgotten, and their key and address moved when their address changes, by key or by the old key, so a save's rules, mail and hooks do not run for a change the person did not make to that row",
  'privacy/forget-copies.ts':
    "a person's own delete empties the declared copies on the rows linked to their key, inside the transaction that empties their own row, as the system: a save would judge the booking again, move or lock on a state, stamp, mail and fire the app's rules",
  'privacy/child-links.ts':
    "the links to an erased child ended with the erasure, as the system, under the privacy action: the state and its end alone, so nobody acts for somebody who is gone, for the reasons the erasure of the child's own row gives (privacy/erase-rows.ts)",
  'privacy/erase-rows.ts':
    "a person erased in place under the privacy action: their own fields, their declared copies and their outbox mail emptied by key, one transaction a database, as the system — a save would run under a role's reach and stop half-way, drop the strict stamps it empties, fire the rules (which would mail and copy the name back into history), follow copies into sent and locked rows, and log the name in its before-image; the erasure audits itself with counts and a keyed hash",
  'privacy/worked-out-again.ts':
    "what was worked out from people removed before a removal did so itself, worked out again once after an update: the formula columns alone, by key, as the system, a row at a time and never one on hold, for the reasons the erasure of a person's rows gives (privacy/erase-rows.ts); one audit entry counts them",
  'forms/invitation.ts':
    "a named survey's invitation marked answered by the answer sent with its token, in that answer's own transaction and only while still unanswered, so two sends with one token spend it once: Adminium's own record of a link it made, never a person's save",
  'chat/store.ts':
    "a live chat's conversation moved with its messages (its last message, its automatic count, its state, the visitor's heartbeat, the details they typed, the row it became), in a chat add-on's own conversations table, which Adminium alone writes (the manifest refuses any role, grant, step or public entry that would): the inserts go through the write service's check, and each change publishes the table's live frame itself",
  'leads/found-store.ts':
    "a found person's row, which only Adminium writes: marked told or not when their tell mail goes or fails, and given its outbox row — a row no person writes, so no rule, hook or live frame is owed for it (`compose.ts` refuses a person's own write)",
  'privacy/found-people.ts':
    "a found person's rows, tell mails and fields' sources deleted by key, as the system, by a person's erasure under the privacy action and the keeping sweep, as a chat's conversations are (chat/transcripts.ts)",
  'routes/mail-door/object.ts':
    "a found person's own people row deleted once they objected and were erased in place, and only when no other row links to it: the person asked for it, through their mail's signed link, with nothing of theirs left in it to tell a rule or a screen",
  'chat/transcripts.ts':
    "a chat add-on's conversations removed with their messages and the answerer's choices, by key, as the system: by a person's erasure under the privacy action, and by the daily keeping sweep the add-on's own setting asks for, as form answers are (forms/answers.ts) — rows no person writes, so no rule, hook or live frame is owed for them",
  'leads/write.ts':
    "a field's source noted in a lead source add-on's fields' sources table, which Adminium alone writes (`compose.ts` refuses a person's own write): the one before it replaced and the new one checked by the write service, beside the fill or add the person made through the data routes — a row no person writes, so no rule, hook or live frame is owed for it",
  'leads/sole-trader.ts':
    "a sole trader's mark in a lead source add-on's fields' sources table, which Adminium alone writes (`compose.ts` refuses a person's own write): the one before it replaced and the new one checked by the write service, taken away again when the person is not kept — a row no person writes, so no rule, hook or live frame is owed for it",
  'leads/people.ts':
    "what keeping a found person half-wrote, taken away again as the engine when the rest could not be written (their tell mail, their found person's row, the contact the staff member's save had just made): the person was never kept, so no rule, screen or live frame is owed a removal of what nobody was told was there",
  'routes/leads/index.ts':
    "the company row the lead door had just added for a sole trader, removed as the engine when the person it is could not be kept, whoever asked: a person's details may not stay with nobody told, and a rep's missing delete grant must not keep them",
  'landing/move-pages.ts':
    "a landing pages add-on's pages rewritten in the format its update writes, and written back from the kept copies by `adminium pages restore-v1`: only the draft and published copies, by key, in one transaction, the same page in another notation with its dates untouched, its version 1 copy kept first in Adminium's own table and one audit entry for the whole move; no person changed a page, so no rule, hook or live frame is owed",
  'special/rows.ts':
    "a special table's row made or taken away by Adminium's own doors alone (`table.special`): no role, import or rule writes one, and a save would keep its before and after in the audit log, tell the live screens and rules of it and offer an undo, which is what the word forbids; the door that asked writes its own audit line, without what the row holds",
  'health/store.ts':
    "a person's health answers and the consent beside them, two special tables: kept, agreed to, given again and taken away in the health door's one transaction, for the reasons `special/rows.ts` gives",
  'health/sweep.ts':
    "health answers and consents whose time is up deleted for good by key, as the system, when the server starts and every hour, for the reasons `special/rows.ts` gives; one audit line a person, with why and never what",
  'special/archive.ts': 
    "special tables emptied in the COPY of a database that \"export everything\" packs, never in the database itself: the rows a person agreed to have kept here do not leave in a file",
  'backup/backup-service.ts':
    "Adminium's own table of lines to the books, in the COPY of the metadata file a backup packs, never in the live one: every line is held there, so a restore sends nothing by itself",
  'crud/followed-moments-right.ts':
    "a time Adminium worked out itself, left behind by a parent that moved before a save moved both, worked out again once a connection: the rows are held and read again first, only that time is written, and it runs before the connection's messages are looked at, so the waiting ones are timed again; no person changed the row, so no rule, hook or live frame is owed",
  'privacy/forget-choice.ts':
    "a person's own rows emptied or set as they chose with the delete of their details, inside the transaction that empties their own row: a post under report is taken back though its state locks it, and no rule, message or move runs for somebody who is gone; the formulas, following copies and totals fed by those rows are settled there as a save settles them",
  'forms/files.ts':
    "a form answer's files in the forms add-on's own files table, which Adminium alone writes (the manifest refuses any role, grant, step or public entry that would): written with the answer they belong to and removed with it, as a ledger's receipts are — no rule, hook or live frame is owed for rows no person writes",
};

/** Kysely's write builders, unless their table is one of Adminium's own. */
const BUILDER_WRITE = /\.(insertInto|updateTable|deleteFrom|replaceInto|mergeInto)\(\s*(?!['"`]adminium_)/g;

/** Hand-written SQL that changes rows. */
const RAW_WRITE = /\b(insert\s+(?:or\s+\w+\s+)?into|delete\s+from|replace\s+into|merge\s+into|truncate\s+table|update\s+[`"\w.${}()]+\s+set)\b/gi;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [path] : [];
  });
}

/** The code without its comments, keeping line numbers. */
function stripComments(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, (_line, before: string) => before);
}

function writesIn(file: string): string[] {
  const code = stripComments(readFileSync(file, 'utf8'));
  const found: string[] = [];
  for (const pattern of [BUILDER_WRITE, RAW_WRITE]) {
    for (const match of code.matchAll(pattern)) {
      const line = code.slice(0, match.index).split('\n').length;
      found.push(`${String(line)}: ${match[0].trim()}`);
    }
  }
  return found;
}

describe('source database writes', () => {
  const files = sourceFiles(SRC);
  const byFile = new Map(files.map((file) => [relative(SRC, file).split('\\').join('/'), writesIn(file)]));

  it('happen only in the write service and the files listed with a reason', () => {
    const outside = [...byFile]
      .filter(([path, writes]) => writes.length > 0 && !(path in ALLOWED))
      .map(([path, writes]) => `${path}\n  ${writes.join('\n  ')}`);
    expect(
      outside,
      'Write through crud/write-service.ts so project hooks run, or add the file to ALLOWED with the reason.',
    ).toEqual([]);
  });

  it('lists no file that has stopped writing', () => {
    const stale = Object.keys(ALLOWED).filter((path) => (byFile.get(path) ?? []).length === 0);
    expect(stale).toEqual([]);
  });

  it('sees the writes it is looking for', () => {
    const sample = [
      "await trx.insertInto(table.id).values(row).execute();",
      "db\n  .updateTable(\n    table.id)",
      'db.prepare(`DELETE FROM ${q(name)}`)',
      "sql`update ${sql.table(name)} set x = 1`",
    ].join('\n');
    const found = [BUILDER_WRITE, RAW_WRITE].flatMap((pattern) => [...sample.matchAll(pattern)]);
    expect(found).toHaveLength(4);
    expect([..."meta.db.insertInto('adminium_users')".matchAll(BUILDER_WRITE)]).toHaveLength(0);
    expect(stripComments('// db.deleteFrom(table.id)\nconst url = "http://x";')).not.toContain('deleteFrom');
  });
});
