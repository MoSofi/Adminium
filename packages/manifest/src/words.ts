// SPDX-License-Identifier: MIT
/**
 * The words of a manifest that only a newer Adminium reads.
 *
 * A manifest block or rule added after a release is refused by every older
 * server as an unknown key — a sentence that names the key and not the cure.
 * So a manifest that uses one says so in `compatibility.minAdminiumVersion`:
 * the older server then answers "needs Adminium <version>" before it parses
 * anything. This walker lists the words a document uses, each with the place
 * it is written; the validator turns the list into the floor rule, and the
 * server reads the same list to refuse a word it parses and does not run yet.
 *
 * It reads the plain document, not the typed manifest, so the schema file may
 * import it without the two files importing each other.
 */
import { LEGAL_EDIT_GRANT, LEGAL_FLOOR } from './legal.js';
import { POINTS_FLOOR } from './points.js';
import { LEAVE_MIN, LEAVE_TEAM_MIN } from './leave-shape.js';
import { DESK_MIN } from './desk-shape.js';
import { MEMBERSHIPS_MIN, MEMBERSHIP_PEOPLE_FLOOR } from './memberships.js';
import { SUGGESTS_EARLIER_MAX } from './add-ons.js';
import { BEFORE_LEAD_MAX_EARLIER, OUTBOX_PRODUCERS_BEFORE, OUTBOX_PRODUCERS_EARLIER, OUTBOX_PRODUCERS_LATER } from './outbox.js';
import { followedTotals, type FollowTable } from './followed-totals.js';
import { placeholdersIn } from './placeholders.js';
import { compareSemver } from './semver.js';
import { SPECIAL_FLOOR } from './special.js';

export interface ManifestWord {
  /** The word as a refusal names it: `pages`, `requiredSchema.prefixed`, `column.addOnLink`. */
  word: ManifestWordName;
  /** Dotted path to where the document writes it. */
  path: string;
}

type Doc = Readonly<Record<string, unknown>>;

const isDoc = (value: unknown): value is Doc => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

/** The most any file column took before plan 92's film columns: past this, a column needs the release that reads it (`file.mediaLarge`). */
export const FILE_COLUMN_EARLIER_MEDIA_BYTES = 100 * 1024 * 1024;

/** The most a file column took before guests could upload into it: past this, a column needs the release that reads it. */
export const FILE_COLUMN_EARLIER_MAX_BYTES = 25 * 1024 * 1024;

/**
 * The first Adminium that reads the words of texts. The one place it is
 * written: if the release number moves, this line moves.
 */
export const SMS_WORDS_FLOOR = '0.3.76';

/**
 * The first Adminium whose holds gate reads conditions, link paths, drip, requirements, rows held through another,
 * gated changes and files, whose filters read released rows, and which takes more than 64 public entries. The release round sets the real version here, in this one edit.
 */
export const LEARNING_GATES_FLOOR = '0.4.0-rc.16';
/** A school's people (plan 92 T10): guardians, seats, a session's code, a person's calendar feed, one mail to each. */
export const SCHOOL_PEOPLE_FLOOR = '0.4.0-rc.17';

/**
 * The first Adminium that answers plan 92's smaller asks (LA22–LA33): rows of a record class that belong to no person,
 * a role that needs a second factor, a public list's children anyone reads, a person's own data downloaded, a
 * membership's withdrawal by what its plan sells, sample memberships, and a row issued when another moves. The release
 * round sets the real version here, in this one edit.
 */
export const LEARNING_ASKS_FLOOR = '0.4.0-rc.17';

/**
 * The first Adminium that answers plan 92's next asks (LA35–LA39): an entry named by its children, a row held through
 * two others, an enrol door, a link filled by matching columns, and a person's short name. The release round sets the
 * real version here, in this one edit.
 */
export const LEARNING_NEXT_FLOOR = '0.4.0-rc.19';

/**
 * The first Adminium that answers plan 92's mail asks (LA40–LA43): more producers, `each` on a reminder and a producer
 * by the clock, staff reached through the app's staff links, guardian invitations that end. The release round sets the
 * real version here, in this one edit.
 */
export const LEARNING_MAIL_FLOOR = '0.4.0-rc.19';

/**
 * The first Adminium that answers plan 92's review asks (LA45–LA48): a write kept for the guardian, a link that waits
 * again after an address change, a row a person's through a listing's own link, and time the server measures. The
 * release round sets the real version here, in this one edit.
 */
export const LEARNING_REVIEW_FLOOR = '0.4.0-rc.19';

/**
 * The first Adminium that answers plan 92's last app asks (LA49–LA52): a summary of every row its reader reaches, and a
 * text formula that chooses between texts. The release round sets the real version here, in this one edit.
 */
export const LEARNING_FINISH_FLOOR = '0.4.0-rc.20';

/**
 * The first Adminium that answers plan 92's 0.4.1 asks (LA54–LA56): an add-on's rows read through a person's own app
 * row (`publicRead`, `publicReads`), one issued row per distinct key and a month's first day (`issues.per`,
 * `issues.monthOf`), and a total between two of its row's dates (`rollup.within`). The release round sets it here.
 */
export const LEARNING_041_FLOOR = '0.4.1';

/**
 * The first Adminium that lets an app's sample rows post into an add-on's ledger action that says so
 * (`ledger.sample`), and the enrol door's way in by a membership whose plan opens the course
 * (`publicAccess.enrol.membership`): plan 92's 0.4.2 asks. The release round sets it here.
 */
export const LEARNING_042_FLOOR = '0.4.2';

/**
 * The first Adminium whose outbox lets a part (a module whose feature needs an add-on) read that add-on's settings
 * (`outbox.settingInPart`) and carry its document through a link of the part (`emailTemplates.attachInPart`), with
 * the add-on suggested rather than required: plan 92's 0.4.3 asks. The release round sets it here.
 */
export const LEARNING_043_FLOOR = '0.4.3';

/**
 * The first Adminium that answers plan 92's 0.4.4 asks: a formula comparing two columns of its row (`formula.same`),
 * whether a staff member has a second factor (`column.secondFactor`), and a buyer's withdrawal made online
 * (`payments.withdraw`).
 * The release round sets it here.
 */
export const LEARNING_044_FLOOR = '0.4.4';

/**
 * The first Adminium that books a place by what a person holds: the table's rule (`table.book`) and the person's own
 * door to it (`publicAccess.book`). The release round sets the real version here, in this one edit.
 */
export const BOOK_FLOOR = '0.4.9';

/** The first Adminium that writes on a class how many of its room's spots can be used (`book.spot.usable`). */
export const BOOK_USABLE_FLOOR = '0.4.11';

/** Whether a formula compares two of its row's columns (`same`). */
function comparesColumns(formula: unknown): boolean {
  if (Array.isArray(formula)) return formula.some(comparesColumns);
  if (!isDoc(formula)) return false;
  return formula['same'] !== undefined || Object.values(formula).some(comparesColumns);
}

/** Whether a module of the app has a feature that needs the add-on. */
function moduleNeeds(document: Doc, module: unknown, addOn: string): boolean {
  if (typeof module !== 'string') return false;
  const found = list(document['modules']).find((one) => isDoc(one) && one['id'] === module);
  const feature = isDoc(found) ? found['feature'] : undefined;
  return list(isDoc(document['addOns']) ? document['addOns']['features'] : undefined).some((one) => isDoc(one) && one['id'] === feature && list(one['requires']).includes(addOn));
}

/** The 0.4.3 words: an add-on the app only suggests, read or drawn inside a part that needs it. */
function learning043Words(document: Doc, out: ManifestWord[]): void {
  const required = new Set(list(isDoc(document['addOns']) ? document['addOns']['requires'] : undefined).flatMap((need) => (isDoc(need) && typeof need['key'] === 'string' ? [need['key']] : [])));
  const box = isDoc(document['outbox']) ? document['outbox'] : undefined;
  list(box?.['producers']).forEach((producer, p) => {
    if (!isDoc(producer)) return;
    const due = isDoc(producer['due']) && isDoc(producer['due']['days']) ? producer['due']['days']['setting'] : undefined;
    const to = isDoc(producer['recipient']) ? producer['recipient']['setting'] : undefined;
    const optional = [due, to].some((source) => isDoc(source) && typeof source['addOn'] === 'string' && !required.has(source['addOn']));
    if (optional) out.push({ word: 'outbox.settingInPart', path: `outbox.producers.${String(p)}` });
  });
  const links = isDoc(box?.['links']) ? (box['links'] as Doc) : {};
  const tables = list(isDoc(document['requiredSchema']) ? document['requiredSchema']['tables'] : undefined).filter(isDoc);
  const outboxTable = tables.find((table) => table['ref'] === box?.['table']);
  list(document['emailTemplates']).forEach((template, t) => {
    const link = isDoc(template) && isDoc(template['attach']) ? template['attach']['link'] : undefined;
    const column = typeof link === 'string' ? links[link] : undefined;
    const references = list(outboxTable?.['columns']).find((one) => isDoc(one) && one['ref'] === column);
    const target = tables.find((table) => isDoc(references) && table['ref'] === references['references']);
    const addOn = typeof target?.['builtOn'] === 'string' ? target['builtOn'].split('/')[0] : undefined;
    if (target !== undefined && addOn !== undefined && !required.has(addOn) && moduleNeeds(document, target['module'], addOn)) out.push({ word: 'emailTemplates.attachInPart', path: `emailTemplates.${String(t)}.attach` });
  });
}

/**
 * The first Adminium with the desk's trusted door: an app role's `desk:@:intake`, which a key holds to open
 * requests for a person another service signed in, or for a guest who confirms by mail. The release round sets the
 * real version here, in this one edit.
 */
export const DESK_INTAKE_FLOOR = '0.4.5';

/** The first Adminium that makes dated sessions from a weekly timetable, and lets a row take two resources at once. */
export const TIMETABLE_FLOOR = '0.4.9';

/** The first Adminium whose signed-in members filter, search, sort and count the lists they read. */
export const MEMBER_LISTS_FLOOR = '0.4.14';

/** The first Adminium that limits how many rows one signed-in person makes in an hour and a day. */
export const PER_PERSON_FLOOR = '0.4.14';

/**
 * The first Adminium where a plain create and a change name only rows their caller may see. No word of its own: an
 * app written for it or later gets it on every entry, and one written before keeps what it sends today.
 */
export const NAMES_SHOWN_FLOOR = '0.4.14';

/** Whether an app is written for an Adminium that holds every row its callers name to what they may see. */
export function namesOnlyShown(manifest: { compatibility?: { minAdminiumVersion?: string | undefined } | undefined }): boolean {
  const floor = manifest.compatibility?.minAdminiumVersion;
  return floor !== undefined && compareSemver(floor, NAMES_SHOWN_FLOOR) >= 0;
}

/** The first Adminium whose child rows are seen only where their parent's `holds` lets the person in too. */
export const PARENT_HOLDS_FLOOR = '0.4.14';

/** The first Adminium that shows pictures to signed-in people alone, by links bound to the reader. */
export const MEMBER_PICTURES_FLOOR = '0.4.14';

/** The first Adminium that asks whether a person was let in before they join and pay (`memberships.startRequires`). */
export const START_REQUIRES_FLOOR = '0.4.14';

/** What becomes of what a person made, said by them as they delete their details. */
export const FORGET_CHOICES_FLOOR = '0.4.14';

/** The first Adminium where a member may leave with some months' notice after the first term, and that writes the day a membership ends. */
export const MEMBERSHIP_NOTICE_FLOOR = '0.4.14';

/** Mail judged for its reader (`outbox.producers[].readsAs`, `except`, `onlyWithRows`, a rows block's `from.entry`), and a clock kept in a setting. */
export const READER_MAIL_FLOOR = '0.4.14';

/** Families and the desk: a minor by birth date, a child a guardian adds, the ways money is recorded by hand, a pass read at the door. */
export const FAMILY_FLOOR = '0.4.9';
/**
 * The first Adminium that reads whose a row is on an add-on's table (`belongs`, a staff column), and an app's role held
 * to the person's rows there. The release round sets the real version here, in this one edit.
 */
export const ADD_ON_ROWS_FLOOR = '0.4.14';
/** The first Adminium that serves a status page. The release round sets the real version here, in this one edit. */
export const STATUS_PAGES_FLOOR = '0.4.14';

/** What a list may be asked, and what makes an entry ask who its reader is (`readBySomebody`, raw). */
const MEMBER_LIST_KEYS = ['filterable', 'searchable', 'orderable', 'count'] as const;
const SIGNED_IN_KEYS = ['claim', 'identity', 'claimedBy', 'visibleWith', 'level', 'holds'] as const;

/** The first Adminium that writes back onto a row what an add-on's ledger answered (`answers.ts`). */
export const ANSWERS_FLOOR = '0.4.15';
/** The first Adminium that gives back a part of a payment after a move (`refundOn.amount`). */
export const REFUND_PART_FLOOR = '0.4.16';
/** The first Adminium whose pages open again without a signal (`offline`). The release round sets the real version here, in this one edit. */
export const OFFLINE_FLOOR = '0.4.17';

/** The first Adminium that adds a row for the address a session proved, and shows the rows that hang on a held one. The release round sets the real version here, in this one edit. */
export const HELD_ROWS_FLOOR = '0.4.17';

/**
 * The first Adminium whose postings hand over a moment, whose actions say which rows keep a person, and which knows
 * working-time law as a reason to keep rows. The release round sets the real version here, in this one edit.
 */
export const POSTING_PEOPLE_FLOOR = '0.4.17';

/** The first Adminium that works a ledger's row out again when a person asks. The release round sets the real version here, in this one edit. */
export const WORKED_OUT_AGAIN_FLOOR = '0.4.17';

/**
 * The first Adminium that works out by itself what was saved without an add-on's answer, keeps such a save from outside only
 * where the add-on says so, and holds a save back that needs those rows first. The release round sets the real version here.
 */
export const KEPT_ROWS_FLOOR = '0.4.17';

/** The first Adminium whose move hands a value over to other rows, or has two of them exchange theirs. The release round sets the real version here, in this one edit. */
export const EXCHANGE_FLOOR = '0.4.17';

/** Whether an entry's rows are seen with a row a person holds: a reader of its parent's table on the same key says `heldBy`. */
function seenWithHeld(document: Doc, entry: unknown): boolean {
  if (!isDoc(entry) || !isDoc(entry['visibleWith'])) return false;
  const link = entry['visibleWith'];
  const key = entry['key'] ?? 'customer';
  return list(document['publicAccess']).some(
    (other) =>
      isDoc(other) && other !== entry && other['heldBy'] !== undefined && other['table'] === link['table'] && (other['key'] ?? 'customer') === key && list(other['methods']).includes('GET') && (link['entry'] === undefined || other['name'] === link['entry']),
  );
}

/** The first Adminium that serves a PIN door. The release round sets the real version here, in this one edit. */
export const PIN_DOORS_FLOOR = '0.4.17';

/** The first Adminium whose sample rows may point at a row further down the file. The release round sets the real version here, in this one edit. */
export const SAMPLE_AHEAD_FLOOR = '0.4.17';

/** The first Adminium that takes more than eight suggested add-ons. The release round sets the real version here, in this one edit. */
export const MANY_SUGGESTED_FLOOR = '0.4.17';

/** The first Adminium where a table says who reads its rows' history. The release round sets the real version here, in this one edit. */
export const ROW_HISTORY_FLOOR = '0.4.17';

/** The first Adminium that counts wrong proofs of who somebody is, that lets a person's letters go elsewhere than their sign-in, and that keeps an add-on's table from every role not naming it. The release round sets the real version here, in this one edit. */
export const PEOPLE_DATA_FLOOR = '0.4.17';
/** The first Adminium whose reminder is not sent for a row made after its moment (`before.madeAt`). The release round sets the real version here, in this one edit. */
export const REMINDER_MADE_AT_FLOOR = '0.4.17';
/** The first Adminium that asks who may record a payment by hand (`payments.payables[].recordBy`). The release round sets the real version here, in this one edit. */
export const RECORD_BY_FLOOR = '0.4.20';

/** The first Adminium that reads what an app has for the books (`books`, a shape's `books`). The release round sets the real version here, in this one edit. */
export const BOOKS_FLOOR = '0.4.22';
/** The first Adminium that books gift cards an add-on sells itself (`books.cards`), that asks whether every payment is entered (`unentered`), and that knows the day a refund was done (`refunds.done`). The release round sets the real version here, in this one edit. */
export const BOOKS_CARDS_FLOOR = '0.4.23';
/** The first Adminium that knows money given back before the sale (`refunds.beforeSale`), and value brought over to gift cards (`books.cards.way.brought`). The release round sets the real version here, in this one edit. */
export const BOOKS_EARLY_FLOOR = '0.4.24';
/** The first Adminium that books an order with more than one tax rate: a kind of part once for each (`books.takings[].parts`), and what a refund gave back of each (`parts[].back`). The release round sets the real version here, in this one edit. */
export const BOOKS_RATES_FLOOR = '0.4.25';
/** The first Adminium that adds a tax up by rate, each rate rounded once (`rollup.percentBy`). The release round sets the real version here, in this one edit. */
export const PERCENT_BY_FLOOR = '0.4.33';
/** The first Adminium that knows a credit note that takes back one tax rate (a shape's `books.credits.rate`), an invoice whose tax is worked out by rate (`books.document.lines.taxBy`), and a document that lists the rows of the one its row hangs on (`collection.of`). The release round sets the real version here, in this one edit. */
export const CREDIT_NOTES_FLOOR = '0.4.33';
/** The first Adminium that reads only the columns a ledger's read asks for (`columns`), more than 1,000 rows a read, and that keeps a column for the ledger's own code (`ledgerOnly`). The release round sets the real version here, in this one edit. */
export const LEDGER_COLUMNS_FLOOR = '0.4.33';
/** The first Adminium that books an order at the tax rate its own row says, without asking for one (`books.takings[].ownRate`). The release round sets the real version here, in this one edit. */
export const BOOKS_OWN_RATE_FLOOR = '0.4.33';
/** The first Adminium that issues an app's own invoices as it does a shape's (`books.invoices`). The release round sets the real version here, in this one edit. */
export const BOOKS_INVOICES_FLOOR = '0.4.33';
/** The first Adminium whose copies follow a total of the row they copy from (`copy.follow` of a `rollup`, or of a formula over one). The release round sets the real version here, in this one edit. */
export const FOLLOW_TOTALS_FLOOR = '0.4.34';
/** The first Adminium that takes the seller's tax number and VAT ID from an app's settings (`legal.identity.taxNumber`, `vatId`). The release round sets the real version here, in this one edit. */
export const SELLER_NUMBERS_FLOOR = '0.4.34';
/** The first Adminium that refuses a range of numbers in the app's own words (`rules.validation.not`). The release round sets the real version here, in this one edit. */
export const REFUSED_RANGE_FLOOR = '0.4.25';
/** The first Adminium that takes up to ten reads an action of an add-on's ledger, and a chain of four. The release round sets the real version here, in this one edit. */
export const LEDGER_READS_FLOOR = '0.4.25';
/** The first Adminium that takes up to sixty-four rules of one app (`automations`). The release round sets the real version here, in this one edit. */
export const RULES_ROOM_FLOOR = '0.4.29';
/** The first Adminium that gives a row made from a template several lists at once (`table.fromTemplate` as a list). The release round sets the real version here, in this one edit. */
export const TEMPLATE_LISTS_FLOOR = '0.4.29';
/** The first Adminium that opens a document to a customer only while its row stands right (`publicAccess[].documents[].when`). The release round sets the real version here, in this one edit. */
export const DOCUMENTS_WHEN_FLOOR = '0.4.29';
/** The first Adminium that is told whom an issued row is for (`documents[].issuedTo`). The release round sets the real version here, in this one edit. */
export const ISSUED_TO_FLOOR = '0.4.29';

/** How many reads deep an action's longest chain is: a read is one deeper than the deepest read it takes a key from (raw). */
function readsDeep(reads: readonly unknown[]): number {
  const depth = new Map<unknown, number>();
  let deepest = 0;
  for (const read of reads) {
    if (!isDoc(read)) continue;
    const from = list(read['by']).flatMap((by) => (isDoc(by) ? (Array.isArray(by['from']) ? by['from'] : [by['from']]) : []));
    const mine = 1 + Math.max(0, ...from.map((source) => (typeof source === 'string' ? (depth.get(source.split('.')[0]) ?? 0) : 0)));
    depth.set(read['as'], mine);
    deepest = Math.max(deepest, mine);
  }
  return deepest;
}

/** Whether an entry's chain of `visibleWith` parents ends on an entry that asks nothing of its reader (`openChild`, raw). */
function openParent(entries: readonly unknown[], index: number, seen: ReadonlySet<number> = new Set()): boolean {
  const entry = entries[index];
  if (!isDoc(entry) || !isDoc(entry['visibleWith']) || seen.has(index)) return false;
  const key = entry['key'] ?? 'customer';
  const table = entry['visibleWith']['table'];
  const named = entry['visibleWith']['entry'];
  const parent = entries.findIndex(
    (other, i) => i !== index && isDoc(other) && other['table'] === table && (other['key'] ?? 'customer') === key && list(other['methods']).includes('GET') && other['kind'] !== 'availability' && (named === undefined || other['name'] === named),
  );
  if (parent === -1) return false;
  const up = entries[parent] as Doc;
  if (up['visibleWith'] !== undefined) return openParent(entries, parent, new Set([...seen, index]));
  return ['claim', 'claimedBy', 'level', 'holds', 'unlockBy'].every((word) => up[word] === undefined);
}

/** The words of plan 92's smaller asks: what an Adminium before {@link LEARNING_ASKS_FLOOR} does not read. */
function learningAsksWords(document: Doc, out: ManifestWord[]): void {
  if (document['issues'] !== undefined) out.push({ word: 'issues', path: 'issues' });
  if (document['health'] !== undefined) out.push({ word: 'health', path: 'health' });
  if (document['lookUp'] !== undefined && document['kind'] !== 'add-on') out.push({ word: 'lookUp', path: 'lookUp' });
  // One row per distinct key, and a month's first day (plan 92 LA56, 0.4.1).
  list(document['issues']).forEach((entry, i) => {
    if (!isDoc(entry)) return;
    if (entry['per'] !== undefined) out.push({ word: 'issues.per', path: `issues.${String(i)}.per` });
    if (isDoc(entry['values']) && Object.values(entry['values']).some((value) => isDoc(value) && value['monthOf'] !== undefined)) out.push({ word: 'issues.monthOf', path: `issues.${String(i)}.values` });
  });
  if (isDoc(document['sampleData']) && document['sampleData']['memberships'] !== undefined) out.push({ word: 'sampleData.memberships', path: 'sampleData.memberships' });
  list(document['recordClasses']).forEach((entry, c) => {
    if (isDoc(entry) && entry['person'] === undefined) out.push({ word: 'recordClasses.noPerson', path: `recordClasses.${String(c)}` });
    if (isDoc(entry) && entry['law'] === 'working-time') out.push({ word: 'recordClasses.workingTime', path: `recordClasses.${String(c)}.law` });
    if (isDoc(entry) && isDoc(entry['keep']) && entry['keep']['while'] !== undefined) out.push({ word: 'recordClasses.while', path: `recordClasses.${String(c)}.keep.while` });
  });
  list(document['roles']).forEach((role, r) => {
    if (isDoc(role) && role['secondFactor'] !== undefined) out.push({ word: 'roles.secondFactor', path: `roles.${String(r)}.secondFactor` });
  });
  const entries = list(document['publicAccess']);
  entries.forEach((entry, e) => {
    if (isDoc(entry) && entry['download'] !== undefined) out.push({ word: 'publicAccess.download', path: `publicAccess.${String(e)}.download` });
    if (isDoc(entry) && isDoc(entry['visibleWith']) && openParent(entries, e)) out.push({ word: 'publicAccess.visibleWith.open', path: `publicAccess.${String(e)}.visibleWith` });
  });
  list(document['memberships']).forEach((entry, m) => {
    if (isDoc(entry) && isDoc(entry['plans']) && entry['plans']['content'] !== undefined) out.push({ word: 'memberships.content', path: `memberships.${String(m)}.plans.content` });
    if (isDoc(entry) && isDoc(entry['member']) && entry['member']['startsAt'] !== undefined) out.push({ word: 'memberships.startsAt', path: `memberships.${String(m)}.member.startsAt` });
    if (isDoc(entry) && isDoc(entry['member']) && entry['member']['payer'] !== undefined) out.push({ word: 'memberships.payer', path: `memberships.${String(m)}.member.payer` });
    if (isDoc(entry) && (entry['pauses'] !== undefined || (isDoc(entry['plans']) && entry['plans']['memberPause'] !== undefined))) out.push({ word: 'memberships.memberPause', path: `memberships.${String(m)}.plans.memberPause` });
    if (isDoc(entry) && entry['requests'] !== undefined) out.push({ word: 'memberships.requests', path: `memberships.${String(m)}.requests` });
    if (isDoc(entry) && isDoc(entry['requests']) && entry['requests']['counted'] !== undefined) out.push({ word: 'memberships.requestsCounted', path: `memberships.${String(m)}.requests.counted` });
    if (isDoc(entry) && entry['startRequires'] !== undefined) out.push({ word: 'memberships.startRequires', path: `memberships.${String(m)}.startRequires` });
    if (isDoc(entry) && isDoc(entry['plans']) && entry['plans']['noticeMonths'] != null) out.push({ word: 'memberships.noticeMonths', path: `memberships.${String(m)}.plans.noticeMonths` });
    if (isDoc(entry) && isDoc(entry['member']) && entry['member']['endsAt'] !== undefined) out.push({ word: 'memberships.endsAt', path: `memberships.${String(m)}.member.endsAt` });
  });
}

/** Whether a formula uses a word that shortens a person's name (`shortName`, `initials`). */
function shortensName(formula: unknown): boolean {
  if (Array.isArray(formula)) return formula.some(shortensName);
  if (!isDoc(formula)) return false;
  return Object.entries(formula).some(([word, value]) => word === 'shortName' || word === 'initials' || shortensName(value));
}

/** Raw: whether a formula holds an `if` between texts (a branch a join, a shortened name, or such an `if`). */
function choosesText(formula: unknown): boolean {
  if (Array.isArray(formula)) return formula.some(choosesText);
  if (!isDoc(formula)) return false;
  const args = formula['if'];
  if (Array.isArray(args) && args.length === 3 && [args[1], args[2]].some((branch) => isDoc(branch) && (branch['join'] !== undefined || branch['shortName'] !== undefined || branch['initials'] !== undefined || choosesText(branch)))) return true;
  return Object.values(formula).some(choosesText);
}

/** The words of plan 92's next asks: what an Adminium before {@link LEARNING_NEXT_FLOOR} does not read. */
function learningNextWords(document: Doc, out: ManifestWord[]): void {
  const entries = list(document['publicAccess']);
  /** The gated entry a row is held `via`, raw: the named one, else the one of the table on the key that reads with holds. */
  const viaTarget = (index: number): Doc | undefined => {
    const entry = entries[index];
    if (!isDoc(entry) || !isDoc(entry['holds']) || !isDoc(entry['holds']['via'])) return undefined;
    const via = entry['holds']['via'];
    const key = entry['key'] ?? 'customer';
    const found = entries.filter(
      (other, i): other is Doc =>
        i !== index && isDoc(other) && other['table'] === via['table'] && (other['key'] ?? 'customer') === key && list(other['methods']).includes('GET') && other['holds'] !== undefined && (via['entry'] === undefined || other['name'] === via['entry']),
    );
    return found.length === 1 ? found[0] : undefined;
  };
  entries.forEach((entry, e) => {
    if (!isDoc(entry)) return;
    const at = `publicAccess.${String(e)}`;
    if (entry['name'] !== undefined) out.push({ word: 'publicAccess.name', path: `${at}.name` });
    if (isDoc(entry['visibleWith']) && entry['visibleWith']['entry'] !== undefined) out.push({ word: 'publicAccess.name', path: `${at}.visibleWith.entry` });
    const holds = isDoc(entry['holds']) ? entry['holds'] : undefined;
    if (holds !== undefined && isDoc(holds['via'])) {
      if (holds['via']['entry'] !== undefined) out.push({ word: 'publicAccess.name', path: `${at}.holds.via.entry` });
      const target = viaTarget(e);
      if (target !== undefined && isDoc(target['holds']) && target['holds']['via'] !== undefined) out.push({ word: 'publicAccess.holds.viaTwo', path: `${at}.holds.via` });
    }
    if (entry['enrol'] !== undefined) out.push({ word: 'publicAccess.enrol', path: `${at}.enrol` });
    // A way in by a membership whose plan opens the course (LEARNING_042_FLOOR).
    if (isDoc(entry['enrol']) && entry['enrol']['membership'] !== undefined) out.push({ word: 'publicAccess.enrol.membership', path: `${at}.enrol.membership` });
    // A guardian invitation that ends (plan 92 LA43).
    if (isDoc(entry['guardians']) && entry['guardians']['adds'] !== undefined) out.push({ word: 'publicAccess.guardians.adds', path: `${at}.guardians.adds` });
    if (isDoc(entry['guardians']) && entry['guardians']['comesOfAge'] !== undefined) out.push({ word: 'publicAccess.guardians.comesOfAge', path: `${at}.guardians.comesOfAge` });
    if (entry['family'] !== undefined) out.push({ word: 'publicAccess.family', path: `${at}.family` });
    if (entry['ofStaff'] !== undefined) out.push({ word: 'publicAccess.ofStaff', path: `${at}.ofStaff` });
    if (isDoc(entry['guardians']) && isDoc(entry['guardians']['minor'])) out.push({ word: 'publicAccess.guardians.age', path: `${at}.guardians.minor` });
    if (isDoc(entry['guardians']) && entry['guardians']['expires'] !== undefined) out.push({ word: 'publicAccess.guardians.expires', path: `${at}.guardians.expires` });
    // Plan 92's review asks (LEARNING_REVIEW_FLOOR): a write kept for the guardian, the state a link waits in again.
    if (isDoc(entry['guardian']) && entry['guardian']['only'] !== undefined) out.push({ word: 'publicAccess.guardian.only', path: `${at}.guardian.only` });
    if (entry['measured'] !== undefined) out.push({ word: 'publicAccess.measured', path: `${at}.measured` });
    if (isDoc(entry['guardians']) && isDoc(entry['guardians']['state']) && entry['guardians']['state']['invited'] !== undefined) {
      out.push({ word: 'publicAccess.guardians.invited', path: `${at}.guardians.state.invited` });
    }
  });
  const tables = isDoc(document['requiredSchema']) ? list(document['requiredSchema']['tables']) : [];
  tables.forEach((table, t) => {
    if (!isDoc(table)) return;
    list(table['columns']).forEach((column, c) => {
      if (!isDoc(column) || !isDoc(column['rules'])) return;
      const at = `requiredSchema.tables.${String(t)}.columns.${String(c)}.rules`;
      if (column['rules']['linkBy'] !== undefined) out.push({ word: 'rules.linkBy', path: `${at}.linkBy` });
      if (shortensName(column['rules']['formula'])) out.push({ word: 'formula.shortName', path: `${at}.formula` });
      // A text formula that chooses between texts (plan 92's last asks, LEARNING_FINISH_FLOOR).
      if (choosesText(column['rules']['formula'])) out.push({ word: 'formula.textIf', path: `${at}.formula` });
      // Two columns of the row compared (LEARNING_044_FLOOR).
      if (comparesColumns(column['rules']['formula'])) out.push({ word: 'formula.same', path: `${at}.formula` });
    });
    // A list of files a signed-in person reads back one by one (plan 92's last asks, LEARNING_FINISH_FLOOR).
    entries.forEach((entry, e) => {
      if (!isDoc(entry) || entry['table'] !== table['ref']) return;
      list(entry['files']).forEach((ref, f) => {
        if (list(table['columns']).some((column) => isDoc(column) && column['ref'] === ref && column['type'] === 'json')) out.push({ word: 'publicAccess.files.list', path: `publicAccess.${String(e)}.files.${String(f)}` });
      });
    });
    // A listing that lists the people of a row it links to (plan 92's review asks, LEARNING_REVIEW_FLOOR).
    list(table['belongs']).forEach((way, w) => {
      if (isDoc(way) && isDoc(way['through']) && way['through']['via'] !== undefined) out.push({ word: 'belongs.throughVia', path: `requiredSchema.tables.${String(t)}.belongs.${String(w)}.through.via` });
    });
    // An add-on's table a person whose app row links it may read (LA54, LEARNING_041_FLOOR).
    if (table['publicRead'] !== undefined) out.push({ word: 'table.publicRead', path: `requiredSchema.tables.${String(t)}.publicRead` });
  });
  // An app's reads of such tables (LA54).
  if (document['publicReads'] !== undefined) out.push({ word: 'publicReads', path: 'publicReads' });
}

/** The most public entries an Adminium took before {@link LEARNING_GATES_FLOOR}. */
export const PUBLIC_ENTRIES_EARLIER_MAX = 64;
/** The most rows a ledger's read could ask for before LEDGER_COLUMNS_FLOOR. */
const LEDGER_READ_ROWS_EARLIER = 1000;

/** The words of a holds gate past the first one's: what an Adminium before {@link LEARNING_GATES_FLOOR} does not read. */
function holdsWords(holds: Doc, entry: Doc, at: string, out: ManifestWord[]): void {
  const grown = (where: unknown): boolean => list(where).some((condition) => isDoc(condition) && condition['in'] === undefined);
  list(holds['rows']).forEach((source, r) => {
    if (!isDoc(source)) return;
    const match = isDoc(source['match']) ? source['match'] : undefined;
    if (grown(source['where']) || list(source['where']).length > 4 || match?.['through'] !== undefined || source['after'] !== undefined) {
      out.push({ word: 'publicAccess.holds.conditions', path: `${at}.holds.rows.${String(r)}` });
    }
  });
  if (holds['requires'] !== undefined) out.push({ word: 'publicAccess.holds.requires', path: `${at}.holds.requires` });
  if (holds['via'] !== undefined) out.push({ word: 'publicAccess.holds.via', path: `${at}.holds.via` });
  if (holds['changes'] !== undefined) out.push({ word: 'publicAccess.holds.changes', path: `${at}.holds.changes` });
  // Files on an entry opened by holding, not by a claim.
  if (entry['files'] !== undefined && entry['claimedBy'] === undefined && entry['visibleWith'] === undefined && entry['claim'] === undefined) {
    out.push({ word: 'publicAccess.holds.files', path: `${at}.files` });
  }
}

/**
 * The first Adminium that holds a public tick for its confirmation mail
 * (`publicAccess[].consent.confirm`). If the release number moves, this line moves.
 */
export const CONSENT_CONFIRM_FLOOR = '0.3.83';

/**
 * The first Adminium that reads the words of moderated reviews: how a review goes out (`review.publish`), whether
 * a row's person was signed in when it was made (`stamp.set.proved`), and a form field's help in each language
 * and its condition. The release round sets the real version here, in this one edit.
 */
export const REVIEW_MODERATION_FLOOR = '0.4.0-rc.5';

/**
 * The first Adminium where a staff create finds or makes its person the way a guest's does
 * (`publicAccess[].identity.staff`). The release round sets the real version here, in this one edit.
 */
export const STAFF_PERSON_FLOOR = '0.4.0-rc.10';
/** The release that first reads a quiz word, the quiz door and its key store (plan 92, LA4, LA5, LA18). */
export const QUIZ_FLOOR = '0.4.0-rc.16';

/**
 * The first Adminium that reads plan 92's media words: captions and M4A in a file column, a guest's Office document, zip
 * or recording, and media served by a signed link. The release round sets the real version here, in this one edit.
 */
export const GATED_MEDIA_FLOOR = '0.4.0-rc.16';

/** The first Adminium that installs a film or sound column past 100 MiB: the ones before took the manifest and stopped the install halfway. */
export const MEDIA_LARGE_FLOOR = '0.4.11';

/** The top-level blocks an add-on shares with an app since the install floor. */
export const ADD_ON_INSTALL_BLOCKS = [
  'pages',
  'roles',
  'optionLists',
  'emailTemplates',
  'outbox',
  'documents',
  'sampleData',
  'publicAccess',
  'publicKeys',
  'navGroups',
  'seeds',
  'automations',
  'addOns',
] as const;

/**
 * Every word the walker can name. The walker's own type: a word it names and
 * this list lacks does not compile. A server keeps one answer per name — it
 * runs the word, or it refuses a manifest that uses it — and its tests read
 * this list to see that none is left without one.
 */
export const INSTALL_FLOOR_WORD_NAMES = [
  ...ADD_ON_INSTALL_BLOCKS,
  'requiredSchema.prefixed',
  'addOn.settingsTable',
  'addOn.ledgers',
  'addOn.adjuster',
  'addOn.words',
  'addOn.recordTabs',
  'recordTab.presence',
  'addOn.hostApi.2',
  'addOn.lookUp',
  'ledger.decides',
  'table.indexes',
  'table.postings',
  'table.adjust',
  'states.actions',
  'states.planned',
  'column.addOnLink',
  'column.addOnLink.default',
  'column.tableRef',
  'column.announce',
  'column.plainText',
  'column.customerKey',
  'column.codeLast4',
  'code.givenByLedger',
  'addOn.framedPage',
  'lookup.held',
  'adjuster.vouchers.held',
  'adjuster.vouchers.unheld',
  'rollup.capUnless',
  'rollup.latest',
  'roles.tables',
  'roles.writableFrom',
  'toolbar.links',
  'config.tabs',
  'config.bulk',
  'sampleData.addOns',
  'sampleData.people',
  'app.seeds',
  'table.occupies',
  // A place in a class booked by what a person holds (`table.book`), and the person's own door to it.
  'table.book',
  'table.book.usable',
  'publicAccess.book',
  // A row that takes two resources for the same time, each judged on its own (a class: its teacher and its room).
  'table.occupies.two',
  // Dated rows made from a weekly timetable, kept in step with it, with the moments booking opens and closes worked out on each.
  'table.timetable',
  // What the law protects most: one narrow, logged read, in nothing made from rows, and deleted for good; with one file a row, given by the person.
  'table.special',
  // Health questions people may answer about themselves, and when their answers go.
  'health',
  // The table of a forms add-on that keeps health answers apart.
  'addOn.forms.health',
  'sequence.sample',
  'email.onlyWith',
  'email.onlyWithout',
  'outbox.pages.app',
  'outbox.relayAcceptedAt',
  'rows.pair',
  'unlockBy.self',
  'availability.words',
  'addOn.steps',
  'addOn.assistant',
  'automations.addOnStep',
  'email.showWhen',
  'placeholder.backup',
  'frontend.mobile',
  'column.staff',
  'table.belongs',
  'table.private',
  'table.access',
  // Who reads a row's history: only a role that names it, on an app's table and on an add-on's.
  'table.history',
  'roles.history',
  'table.readLog',
  'table.fromTemplate',
  // Several lists from one template (TEMPLATE_LISTS_FLOOR).
  'table.fromTemplate.lists',
  'table.expiryNotice',
  'belongs.throughPrivate',
  // A listing counted around the day of a moment it holds.
  'belongs.near',
  'belongs.identity',
  // Who may put another person in the column that says whose a row is: a role at the row's place, and only somebody listed there.
  'belongs.standIn',
  'table.leave',
  'table.leave.absenceByTeam',
  'table.desk',
  'roles.desk',
  'roles.deskIntake',
  'staffAccounts',
  'personImport',
  'roles.invitedByApp',
  'roles.followsFrom',
  'roles.peopleManage',
  'roles.leaveReport',
  'changes.notLoop',
  'copy.clearsWithLink',
  // A copy that follows a total (FOLLOW_TOTALS_FLOOR).
  'copy.followsTotal',
  'stamp.follows',
  'shape.create',
  'table.appGrants',
  'roles.rows',
  'rows.several',
  'listing.while',
  'states.handOver',
  'app.modules',
  'roles.names',
  'app.maps',
  'app.recordClasses',
  'automations.staffRecipient',
  'automations.perSpell',
  'automations.urgent',
  'automations.digest',
  'digest.reach',
  'digest.sum',
  'digest.by',
  'digest.target',
  'digest.within',
  'automations.stepName',
  'automations.many',
  'automations.replyTo',
  'automations.lead',
  'automations.leadAlone',
  'automations.listed',
  'automations.staffName',
  'automations.recordUrl',
  'automations.was',
  'automations.settingAmount',
  'automations.settingValue',
  'automations.daysAfter',
  'automations.settingElse',
  'outbox.replyTo',
  'outbox.onDelete',
  'column.mentions',
  'column.place',
  'column.area',
  'column.linkable',
  'linkable.same',
  'column.file',
  'config.board',
  'board.toolbar',
  'board.secondAmount',
  'board.daysLabel',
  'states.notPast',
  // The latest of several moments a move waits for.
  'states.latest',
  'states.moveOnCreate',
  'publicAccess.requiresWhen',
  'frontend.records',
  'nav.offRail',
  'navLinks',
  'outbox.staffName',
  'card.module',
  'card.columnLabels',
  'link.staffPath',
  'column.changes',
  'rows.notBy',
  'rows.via',
  'rows.notThrough',
  // A reach of an add-on's table through the app's own rows: a teacher's own courses' quizzes (plan 92, LA18).
  'rows.host',
  // A listing a reach counts only while its row holds a value: a teacher grades where their listing says so (plan 92, LA5).
  'rows.listedWhile',
  'states.carries',
  'table.removal',
  'column.history',
  // Checked against another column: a number or a time of day against another, an end at most so many days after a start; a moment not before now.
  'bounds.other',
  'bounds.now',
  // A stamp no writer and no file may give a value of its own.
  'stamp.strict',
  // A column a stamp fills and `requiredWhen` asks for: a brought line must carry it.
  'requiredWhen.stamp',
  // Marketing or service: each outbox kind's class, and a rule's e-mail to the record's own address.
  'outbox.classes',
  'automations.emailClass',
  // The tables that hold an app's people, and where else a person is copied.
  'people',
  // A table whose rows the law keeps.
  'table.keep',
  // A consent tick a stranger gives on a public entry, with the sentence shown and its version.
  'publicAccess.consent',
  // A document that is a customer's only while its row stands right (DOCUMENTS_WHEN_FLOOR).
  'publicAccess.documents.when',
  // More rules than a manifest could ship before (twenty-four).
  'automations.more',
  // More than thirty-two (RULES_ROOM_FLOOR).
  'automations.upTo64',
  // More suggested add-ons than an app could name before (eight).
  'addOns.manySuggested',
  // An add-on's forms: the tables that hold its forms, answers, invitations and files.
  'addOn.forms',
  // A table an app opens to forms, through an entry under the reserved key `forms`.
  'publicAccess.forms',
  // An outbox kind's consent purpose, and the kinds whose template prints a survey's link.
  'outbox.purposes',
  'outbox.surveyLinks',
  // The column of a table opened to forms that a form's fixed "Source" value goes into.
  'publicAccess.forms.source',
  // An add-on's live chat: the tables that hold its conversations, messages, answers and the answerer's choices.
  'addOn.chat',
  // A table an app opens to a chat's question left outside hours, through an entry under the reserved key `chat`.
  'publicAccess.chat',
  // An add-on's landing pages: the tables that hold its pages and its funnels.
  'addOn.landing',
  // The format a landing pages add-on writes its pages in: the site format's landing profile.
  'addOn.landing.format',
  // An add-on step's person input and its fields, a record input named by a unique column and held to some rows, a
  // choice's help line, and the rule record's own table and key as tokens.
  'step.person',
  'step.recordBy',
  'step.recordWhere',
  'step.help',
  'step.recordTokens',
  // An add-on's entry held to the rows of the app whose key serves it; a copy of a person on an add-on's table; an add-on's
  // own rows let go some days after a moment of theirs.
  'publicAccess.appColumn',
  'publicAccess.heldBy',
  'publicAccess.forget.copies',
  'publicAccess.forget.choices',
  'people.addOnCopies',
  'table.expire',
  // Who holds a row of value: what "delete my details" keeps while it is worth something.
  'table.holders',
  // A link filled with the band a number falls in; a date so many working days on; a formula rounded up or down.
  'column.band',
  'stamp.addWorkingDays',
  'formula.ceilFloor',
  // Whether an order line's design may be ordered: the line table's rule, and the add-on's side of it.
  'table.check',
  'addOn.checker',
  // A panel an add-on draws on the record pages of the tables that link into one of its own.
  'addOn.panels',
  // A guest's file uploaded into a file column through a public entry: the entry's list, the column's rule for it; a
  // column that takes TIFF, or files past the 25 MiB a column took before.
  'publicAccess.uploads',
  'file.upload',
  'file.tiff',
  'file.large',
  // A file column that takes a cleaned SVG, a model (GLB, STL, 3MF) or a web font (WOFF2); an entry's product assets,
  // loaded by every visitor's browser.
  'file.assetKinds',
  'publicAccess.assets',
  // A file column that takes a phone's recording (M4A) or a video's captions (WebVTT); a guest's Office document, zip or
  // recording uploaded into one.
  'file.mediaKinds',
  'file.guestKinds',
  // A file column of films and recordings past 100 MiB.
  'file.mediaLarge',
  // Media a page plays by a signed link: an entry's media columns.
  'publicAccess.media',
  // The accessibility statement among an app's legal texts.
  'legal.accessibility',
  // The tax number and the VAT ID a seller's documents name (SELLER_NUMBERS_FLOOR).
  'legal.identity.numbers',
  // An add-on's link key opening its row as the row's own link, which may change it while it is in a state; an add-on's
  // read for a session the app's own sign-in opened; a copy of a person's other details (a design's words, in JSON).
  'publicAccess.ownLink',
  'publicAccess.sessionRead',
  'people.copyDetails',
  // An add-on's own link removing its row (a shopper deleting their own draft) while it is in a state.
  'publicAccess.ownDelete',
  // An app role given a page or a record panel of an add-on the app names (`page:@customiser-line:view`).
  'roles.addOnPages',
  // An agreement on how many characters a text has (a line's lettering at most its product's limit).
  'agrees.length',
  // A copy of a person one or two links further into an add-on (a design's versions, and their files).
  'people.addOnCopyFrom',
  // A picture from a row's file column in an email (`email.image` with `fileId: "{{job.photo}}"`).
  'email.rowPicture',
  // A role's grant on an add-on's table that reads its personal columns or removes rows, or more than twelve such grants.
  'roles.addOnActions',
  // An add-on's `appGrants` that allows reading personal columns or removing rows, or adding and changing rows of a table
  // a ledger's code writes.
  'appGrants.more',
  // An app role that finds, downloads and erases a person's data (`privacy:@:people`).
  'roles.privacyPeople',
  // An app role that gives back the money paid online for the app's own records (`payments:@:refund`).
  'roles.paymentsRefund',
  // An app role that books, cancels or declares customs for the app's own labels (`shipping:@:book`, `:cancel`, `:customs`).
  'roles.shippingGrants',
  // The columns a records page's list opens on, in order (`config.columns`).
  'config.columns',
  // An add-on kept once per server rather than installed per database.
  'addOn.scope',
  // A side that serves every install of its app (it sends the install it is).
  'frontend.instances',
  'frontend.embed',
  // A self-made app's page as a person arranged it, its shared views, and where the file was saved.
  'page.envelope',
  'page.views',
  'app.provenance',
  // A self-made app's icon.
  'app.icon',
  // The site template a remix was copied from.
  'app.remix',
  // The other apps a self-made app needs on its database, and its part that is the whole deployment's.
  'apps.requires',
  'instance',
  // A time of day, a decimal's places in all, a column kept off forms, an int read as a yes or a no.
  'column.time',
  'column.precision',
  'column.hidden',
  'column.yesNo',
  // A self-made app's column under the name it has in its own database (`orderDate`), not snake_case.
  'column.name',
  // A link's own name, a link Adminium does not show, a link no foreign key keeps.
  'relation.label',
  'relation.remove',
  'relation.noConstraint',
  // A table left out of Adminium, a people table whose existing customers were mailed, a posting kept switched off.
  'table.exclude',
  'table.existingCustomers',
  'table.switchedOff',
  // A self-made app's table under the real name a person gave it, and in its own Postgres schema.
  'table.name',
  'table.schema',
  // An answer's line under it.
  'optionList.description',
  // A mail's kind, what it is for, its own brand, and the package's files it carries.
  'email.kind',
  'email.category',
  'email.brand',
  'email.attachments',
  // A rule's call to a web address, its drawing of a document, its mail to addresses the owner types, a marketing
  // mail's purpose, and a record rule that also notices rows written around Adminium.
  'automations.webhook',
  'automations.documentRender',
  'automations.fixedAddress',
  'automations.purpose',
  'automations.watch',
  // A document's own options, the change that draws it, and where it goes once drawn.
  'documents.options',
  'documents.trigger',
  'documents.deliver',
  // Whom an issued row is for (ISSUED_TO_FLOOR).
  'documents.issuedTo',
  // What only a file made on an Adminium carries: its report documents, invoice layouts, scheduled reports and payments.
  'reports',
  'invoiceLayouts',
  'scheduledReports',
  'payments',
  // A public entry of such a file: a row replaced, removed or written many at a time, and its own address, pages, rate and reply.
  'publicAccess.put',
  'publicAccess.delete',
  'publicAccess.batch',
  'publicAccess.path',
  'publicAccess.pagination',
  'publicAccess.rateLimit',
  'publicAccess.response',
  // A shopper's lists on a list anyone reads: filters, search, order, a filter through another list, a count; and an
  // entry's own pages from any file, not only one made on an Adminium.
  'publicAccess.filterable',
  'publicAccess.searchable',
  'publicAccess.orderable',
  'publicAccess.via',
  'publicAccess.count',
  // The same words on a member's list, read signed in (claimedBy, visibleWith or holds) (MEMBER_LISTS_FLOOR).
  'publicAccess.memberLists',
  // How many rows one signed-in person makes in an hour and a day (PER_PERSON_FLOOR).
  'publicAccess.perPerson',
  // Rows seen only with a parent the person may read now, its own holds asked too (PARENT_HOLDS_FLOOR).
  'publicAccess.visibleWith.holds',
  // Pictures only signed-in people see (MEMBER_PICTURES_FLOOR).
  'publicAccess.memberPictures',
  'publicAccess.appPagination',
  // A rule's condition that asks an add-on's words about a row the record links to.
  'automations.words',
  // A customer's review of a row, kept by an add-on; the add-on's tables of reviews; an app's role held to its app's rows.
  'table.review',
  // Whether a reviewed row's person proved who they are: a row's own link reviews only a proved one.
  'table.review.proved',
  // A student's go at a quiz: made, moved and scored by the quiz door, its key in Adminium's own store.
  'table.quiz',
  // How a review goes out (checked first, at once with the filter, at once), the site's switch, and a person's own yes.
  'table.review.publish',
  // Whether a row's person was the one signed in when it was made: what `proved` reads.
  'stamp.proved',
  // A staff create finding or making its person by the address typed, as the entry's guests do.
  'publicAccess.identity.staff',
  // A booking's clean-up time, the times a person is away, how "anyone" is given a person, whose hours cap whose, and who the window holds.
  'table.booking.buffer',
  'table.booking.busy',
  'table.booking.anyone',
  'table.booking.hours.within',
  'table.booking.windowFor',
  'table.booking.placedFrom',
  // A review link only the review mails carry; a calendar entry on a booking and on a mail; a public box that says no;
  // a studio's cancel refunded whoever pressed it.
  'outbox.reviewLinks',
  'table.booking.calendar',
  'emailTemplate.calendar',
  'publicAccess.consent.no',
  'payments.refundOnStaff',
  // A move that gives back a sum the app worked out, instead of everything.
  'payments.refundOnAmount',
  'frontend.offline',
  'addOn.pages.offline',
  // A public tick that counts only once the person confirms it by a click in a mail (double opt-in).
  'publicAccess.consent.confirm',
  // Bookings out to, and busy times in from, each person's connected calendar.
  'table.booking.sync',
  'addOn.reviews',
  'appGrants.appColumn',
  // A new row that moves the earlier rows sharing its link on (a proof sent again).
  'states.supersedes',
  // Words of a sample FILE, not of the manifest: an app's rows for an add-on that ship files of their own, and
  // a sample that gives an SVG or a model to a column of product assets. `installFloorWords` cannot see them;
  // the app check reads the sample files and holds the floor to them.
  'sampleData.addOns.assets',
  // An app's sample quiz keys, in a file of their own: kept marked sample in Adminium's store (plan 92, CF22).
  'sampleData.addOns.quizKeys',
  'sampleData.productAssets',
  // A sample that ships a PDF into a column of one download (a help article's manual).
  'sampleData.pdfAssets',
  // A sample row whose link names a row further down the file.
  'sampleData.pointsAhead',
  // A form's reference picker narrowed by another field of the same form (an order line among the chosen order's).
  'form.referenceScope',
  // A form field's help in each language, and a field shown only while another holds a value.
  'form.helpByLocale',
  'form.showWhen',
  // A stamp that never moves its date earlier than the one the column holds.
  'stamp.notEarlier',
  // Other states a new row may be made in (an order made already waiting for its payment).
  'states.starts',
  // A public entry open only while a choice in the settings row holds some values.
  'publicAccess.requireSettingIn',
  // Payable tables in a catalog app's own file, and what a payable says beyond the payments screen's mapping:
  // when a row may be paid, where the customer comes back, who sends the receipt, the columns only a payment fills.
  'payments.appPayables',
  'payments.payableExtras',
  // A timed move that waits while a payment for the row is on its way.
  'states.waitsForPayment',
  // A public create that answers the new row's pay link.
  'publicAccess.pay',
  // A move refused while a payment for the row is on its way.
  'states.noPaymentInFlight',
  // A public entry open only while the app takes payments online for its table (or only while it does not).
  'publicAccess.requirePayments',
  // An outbox producer queued only while payments are on (or off) for the row its message is about.
  'outbox.producerPayments',
  // More than 24 outbox producers (up to 32).
  'outbox.manyProducers',
  // Further plain columns an online payment's move to paid writes (a ticket order's paid_method).
  'payments.statusSet',
  // Where an add-on finds companies and people: its sources, each with its hosts and its key; the contract they answer
  // by; the add-on's tables for what they found; and where a company's details go on an app's companies table.
  'addOn.sources',
  'provides.lead-source',
  'addOn.leads',
  'people.lead',
  // A person's copy on a kept table that is not part of the record, erased with them all the same.
  'people.copyEvenIfKept',
  // A person's copy on a row reached through its parent rows (an order line, through its order).
  'people.copyThroughParents',
  // A record action Adminium's own record page shows on a kind of declared table (a companies table's "Fill in details").
  'addOn.slots.on',
  // Where an app's orders keep what a carrier needs: without it, the engine calls no real carrier for the app.
  'shipping',
  // Where an order's goods are, for a parcel that leaves the shop's country.
  'shipping.customs',
  // The values that leave a line out of a declaration, and the order column that stops one while a refund stands.
  'shipping.customs.lineUnless',
  'shipping.customs.refunded',
  // An add-on whose people each connect their own outside account, and the app's table those people are rows of.
  'addOn.connect.accounts',
  'table.connectedAccounts',
  // An app role that connects, sends a link for or disconnects a row's outside account.
  'roles.accounts',
  // An app's text messages: their templates, a kind sent as a text, the person's mobile, a text a customer is waiting
  // for, a person known by phone, and a public form's own unticked box for texts.
  'textTemplates',
  'outbox.channels',
  'outbox.recipient.phone',
  'outbox.waiting',
  'people.phone',
  'publicAccess.textConsent',
  // The setting an app's automatic texts name the business by (a neutral name for a sensitive practice), the
  // number a text kind goes to when it is the one typed on the row it is about, and a column for each text's reason code.
  'outbox.settings.textName',
  'outbox.recipient.textPhone',
  'outbox.columns.textReason',
  // A rule's step that sends one of those templates as a text.
  'automations.text',
  // A saved copy of the mail that asks a person to confirm marketing texts (double opt-in).
  'instance.textMarketingConfirm',
  // Whether staff read the texts customers send back, and an app role that reads or answers the app's conversations.
  'textReplies',
  'roles.texts',
  // The memberships an app sells: plans paid every period, its members and periods mapped, written by the engine alone.
  'memberships',
  // A public entry open only to a person who holds a membership, or a row of the app's that names them.
  'publicAccess.holds',
  // The holds gate grown for courses: conditions past a value among some (empty, a time come or not gone, a current
  // membership), link tables on the way, drip, requirements beside the sources, a row held through the row it names,
  // gated changes, and files on a gated entry.
  'publicAccess.holds.conditions',
  'publicAccess.holds.requires',
  'publicAccess.holds.via',
  'publicAccess.holds.changes',
  'publicAccess.holds.files',
  // A filter on a time that has come, or not yet gone (released rows).
  'publicAccess.filters.released',
  // More public entries than the 64 an earlier Adminium took.
  'publicAccess.many',
  // An app role that does the front desk's work on the app's members.
  'roles.membershipsManage',
  'roles.holdsEnrol',
  // A school's people: guardians who follow a student while a proved link says so, a company's seats, a live
  // session's code, a person's own calendar feed, one mail to each member of a class.
  'publicAccess.guardians',
  'publicAccess.guardian',
  'publicAccess.seats',
  'publicAccess.sessionCode',
  'publicAccess.calendar',
  'outbox.each',
  'outbox.recipient.bounced',
  // A price add-on's group a person is kept in while a yes/no column says so, and a ledger of more than sixteen actions.
  'adjuster.person.groups.active',
  'ledger.manyActions',
  // A posting given back and posted again when a column it reads changes while it stands.
  'posting.onChange',
  // The give-back's own inputs (`postings[].reverse.map`), and a link handed to an offer as a tag (`adjust.lines[].what`).
  'posting.reverse.map',
  'adjust.what.link-tag',
  // The plan a membership's period is paid for, written by the engine.
  'memberships.periodPlan',
  'memberships.trialPeriods',
  // The legal texts an app shows, kept by Adminium per install, and where an earlier version of the app kept them.
  'legal',
  'legal.import',
  // The points a business has somebody check in its own country.
  'points',
  // An app role that writes and publishes its own install's legal texts and business.
  'roles.legalEdit',
  // The legal texts an order was placed under, kept as a version's id (`rules.legalVersion`).
  'column.legalVersion',
  // The most messages of a kind one install sends in a day; past it they wait to be released.
  'outbox.dailyCap',
  // Messages that wait for the end of the quiet hours.
  'outbox.quiet',
  // A reminder before a member's renewal, led by the days the admin set; a reminder led by more than 14 days.
  'outbox.beforeMemberships',
  'outbox.beforeLong',
  // Blocks every copy of a mail carries, an operator's edited copy too.
  'emailTemplates.mustCarry',
  // A table an app opens to its site, through an entry under the reserved key `site`.
  'publicAccess.site',
  // A look at one row of an entry anyone reads, counted for the Visitors tab ("Product views").
  'publicAccess.counted',
  // "Keep me signed in on this device" (plan 92 LA13).
  'publicAccess.claim.remember',
  // Dated money events on a payable's payments table (plan 92 LA21).
  'payments.events',
  // The payer's country and the service's fee on a payable's payments table (plan 92 LA16).
  'payments.evidence',
  // Plan 92's smaller asks (LEARNING_ASKS_FLOOR): a record class whose rows belong to no person.
  'recordClasses.noPerson',
  'recordClasses.while',
  // A role that grants nothing to a person without a second factor.
  'roles.secondFactor',
  // A membership's withdrawal by what its plan sells: recorded content ends the right at first access.
  'memberships.content',
  // A membership that starts after the withdrawal period (MEMBERSHIP_PEOPLE_FLOOR).
  'memberships.startsAt',
  // A payer who is not the member: a guardian joining for a child (MEMBERSHIP_PEOPLE_FLOOR).
  'memberships.payer',
  // A pause the member makes themself, by the plan's own rules (MEMBERSHIP_PEOPLE_FLOOR).
  'memberships.memberPause',
  // A serious-reason cancel told to the app, by its ref alone (MEMBERSHIP_PEOPLE_FLOOR).
  'memberships.requests',
  'memberships.requestsCounted',
  // A row that must name a person before they may join and pay (START_REQUIRES_FLOOR).
  'memberships.startRequires',
  // A member who leaves with some months' notice once the first term is over, and the day a membership ends (MEMBERSHIP_NOTICE_FLOOR).
  'memberships.noticeMonths',
  'memberships.endsAt',
  // A signed-in person downloads their own data from the customer side.
  'publicAccess.download',
  // A child of a list anyone reads (a published course's outline).
  'publicAccess.visibleWith.open',
  // A row issued when another moves (a certificate when an enrolment completes).
  'issues',
  // A sample's member rows recorded as Adminium's own test memberships.
  'sampleData.memberships',
  // Plan 92's next asks (LEARNING_NEXT_FLOOR): an entry named by the entries that read through it.
  'publicAccess.name',
  // A row held through a row that is itself held through another (a report, its post, the course).
  'publicAccess.holds.viaTwo',
  // A signed-in person enrols free or by a membership credit, Adminium writing the rows.
  'publicAccess.enrol',
  // A link Adminium fills with the one row whose columns match the row's own.
  'rules.linkBy',
  // A formula that shortens a person's name ("Ana S.", "A. S.").
  'formula.shortName',
  // Plan 92's mail asks (LEARNING_MAIL_FLOOR): more than 32 outbox producers.
  'outbox.moreProducers',
  // …and more than 64, up to 96.
  'outbox.mostProducers',
  // One message to each of many on a reminder or by the clock, and a producer by the clock (daily, or weekly).
  'outbox.eachByClock',
  'outbox.every',
  // A mail holds what its reader may read, leaves people out, is not sent with nothing in it; its day and hour in a setting (READER_MAIL_FLOOR).
  'outbox.readsAs',
  'outbox.except',
  'outbox.onlyWithRows',
  'outbox.everySetting',
  'emailTemplates.rowsAsReader',
  // A message to staff, reached through the app's own staff rows.
  'outbox.staff',
  // A guardian invitation that ends.
  'publicAccess.guardians.expires',
  // A minor told by their birth date (FAMILY_FLOOR).
  'publicAccess.guardians.age',
  // A guardian adds a child, a link asked about when the child comes of age, rows for families alone (FAMILY_FLOOR).
  'publicAccess.guardians.adds',
  'publicAccess.guardians.comesOfAge',
  'publicAccess.family',
  // The ways money is recorded by hand (FAMILY_FLOOR).
  'payments.handWays',
  'payments.receipt',
  // A pass read at the door, and a screen's entries held to its staff member's rows (FAMILY_FLOOR).
  'lookUp',
  'publicAccess.ofStaff',
  // Plan 92's review asks (LEARNING_REVIEW_FLOOR): a write the guardian alone makes for a student.
  'publicAccess.guardian.only',
  // The state a guardian link waits in again once an address change took its proofs.
  'publicAccess.guardians.invited',
  // A row whoever's the row a listing's own link points at is (a person, through their class place).
  'belongs.throughVia',
  // A number the server measures between saves, not the browser (time on a lesson).
  'publicAccess.measured',
  // Plan 92's last asks (LEARNING_FINISH_FLOOR): a summary's section of every row its reader reaches.
  'digest.readable',
  // A text formula that chooses between texts (a name in full, or its initials).
  'formula.textIf',
  // A list of files a signed-in person reads back one by one (a learner's on a hand-in).
  'publicAccess.files.list',
  // Plan 92 LA54 (LEARNING_041_FLOOR): an app's reads of an add-on's rows through a person's own app row.
  'publicReads',
  // An add-on's table that lets such a reader see some of its columns, by one link.
  'table.publicRead',
  // Plan 92 LA56 (LEARNING_041_FLOOR): one issued row per distinct key, a month's first day, a total in a range.
  'issues.per',
  'issues.monthOf',
  'rollup.within',
  // An add-on's ledger action an app's sample rows may post into (LEARNING_042_FLOOR).
  'ledger.sample',
  // What a ledger's action tells of its row, and the posting that hears it (ANSWERS_FLOOR).
  'ledger.tells',
  // An action that says which input proves who somebody is (PEOPLE_DATA_FLOOR).
  'ledger.proof',
  // A person's sign-in address kept apart from the one their letters go to (PEOPLE_DATA_FLOOR).
  'people.signIn',
  // Somebody an add-on's row names by their number (PEOPLE_DATA_FLOOR).
  'holders.phone',
  // An add-on's table only a role naming it reaches (PEOPLE_DATA_FLOOR).
  'addOn.access',
  'posting.hears',
  // The enrol door's way in by a membership whose plan opens the course (LEARNING_042_FLOOR).
  'publicAccess.enrol.membership',
  // A part's producer reading the settings of an add-on the app only suggests, and its mail carrying that add-on's
  // document through a link of the part (LEARNING_043_FLOOR).
  'outbox.settingInPart',
  'emailTemplates.attachInPart',
  // A formula comparing two columns of its row, links included (LEARNING_044_FLOOR).
  'formula.same',
  // Whether a staff member has a second factor, a bool Adminium keeps (LEARNING_044_FLOOR).
  'column.secondFactor',
  // A buyer's withdrawal from a purchase, made online (LEARNING_044_FLOOR).
  'payments.withdraw',
  'payments.recordBy',
  // Whose a row of an add-on's table is: a staff column, or `belongs` (ADD_ON_ROWS_FLOOR).
  'addOn.belongs',
  // An add-on whose pages show maps: its install asks whether they are shown (ADD_ON_ROWS_FLOOR).
  'addOn.maps',
  // An app's role held to the person's (or their team's) rows of an add-on's table (ADD_ON_ROWS_FLOOR).
  'roles.tables.own',
  // Pages that say how far a row has come, by a private link, and the mails and texts that carry one (STATUS_PAGES_FLOOR).
  'statusPages',
  // What a status page's reader answers, and what they pay from it (STATUS_PAGES_FLOOR).
  'statusPages.answers',
  'statusPages.pay',
  // Which rows are sales and which are money, for the business's own books; and how a shape's invoice goes there (BOOKS_FLOOR).
  'books',
  'addOn.shapes.books',
  // Gift cards an add-on sells on its own page, sales counted as far as they were paid, and the day a refund was done (BOOKS_CARDS_FLOOR).
  'books.cards',
  'books.takings.unentered',
  'books.takings.refunds.done',
  // Money given back before the sale, that is owed again (BOOKS_EARLY_FLOOR).
  'books.takings.refunds.beforeSale',
  // Value brought over to gift cards from another system (BOOKS_EARLY_FLOOR).
  'books.cards.way.brought',
  // More than one tax rate on an order, and what a refund gave back of each (BOOKS_RATES_FLOOR).
  'books.takings.parts.again',
  'books.takings.parts.back',
  // A tax added up by rate (PERCENT_BY_FLOOR).
  'rollup.percentBy',
  // A credit note of one tax rate, and the lines of its invoice on a credit note (CREDIT_NOTES_FLOOR).
  'addOn.shapes.books.credits.rate',
  'addOn.shapes.books.lines.taxBy',
  'documents.of',
  // An order that says its own tax rate (BOOKS_OWN_RATE_FLOOR).
  'books.takings.ownRate',
  // An app's own invoices, issued as a shape's are (BOOKS_INVOICES_FLOOR).
  'books.invoices',
  // A range of numbers a column refuses, in the app's own words (REFUSED_RANGE_FLOOR).
  'column.validation.not',
  // More than six reads an action of a ledger, and a chain of four (LEDGER_READS_FLOOR).
  'ledger.manyReads',
  'ledger.deepReads',
  // An input that takes a row of any table and may be left empty (LEDGER_READS_FLOOR).
  'ledger.optionalRowInput',
  // A read that asks for some columns, and one of more than 1,000 rows; a column only the ledger's code writes (LEDGER_COLUMNS_FLOOR).
  'ledger.readColumns',
  'ledger.largeReads',
  'column.ledgerOnly',
  'roles.answersNote',
  'outbox.statusLinks',
  'outbox.statusLinks.orWithout',
  // An add-on's create for the address a session proved, and rows seen with a row held in it (HELD_ROWS_FLOOR).
  'publicAccess.heldBy.create',
  // A ledger's action that takes a moment (POSTING_PEOPLE_FLOOR).
  'ledger.timestampInput',
  // Which of an add-on's rows hold the person a posting is about, and the app's copy that names the posting.
  'ledger.holdsPeople',
  // An action whose rows a person may have worked out again (WORKED_OUT_AGAIN_FLOOR).
  'ledger.again',
  // A save from outside that stands though the code failed, and one that needs every row before it worked out (KEPT_ROWS_FLOOR).
  'ledger.unavailable.public',
  'ledger.unavailable.unless',
  'ledger.settledFirst',
  'people.copies.posting',
  // Rows kept because working-time law needs them, on a table and on a record class.
  'table.keep.workingTime',
  'recordClasses.workingTime',
  'publicAccess.visibleWith.heldBy',
  // A move that has two rows exchange what they hold, or hands one a value (EXCHANGE_FLOOR).
  'states.exchange',
  'states.hand',
  // An add-on's shared tablets, used with a PIN (PIN_DOORS_FLOOR).
  'pinDoors',
  // A reminder that is not sent right after the first message (REMINDER_MADE_AT_FLOOR).
  'outbox.beforeMadeAt',
] as const;
export type ManifestWordName = (typeof INSTALL_FLOOR_WORD_NAMES)[number];

/**
 * The words that came after the install floor, each with the first Adminium
 * that reads it. Every other word is read from the install floor on. The
 * release before one of these refuses it as an unknown key, or as a rule it
 * forbids, so a manifest that uses one declares this floor instead.
 */
export const WORD_FLOORS: Readonly<Partial<Record<ManifestWordName, string>>> = {
  'column.addOnLink.default': '0.3.19',
  'roles.writableFrom': '0.3.19',
  // A step an add-on gives to Automations, and a rule that uses one.
  'addOn.steps': '0.3.22',
  // What an add-on tells the assistant: what its tables are, and questions for its pages.
  'addOn.assistant': '0.3.22',
  'automations.addOnStep': '0.3.22',
  // What a template writes when a value is missing: a block tied to a value, a backup after a bar.
  'email.showWhen': '0.3.22',
  'placeholder.backup': '0.3.22',
  // An app with a phone side: the side `mobile`, kind `expo`.
  'frontend.mobile': '0.3.26',
  // Whose a row is: a column that holds a staff member, the ways people belong to a table's rows,
  // a table read by those people alone, and a role whose read, update or delete reaches only some rows.
  'column.staff': '0.3.28',
  'table.belongs': '0.3.28',
  'table.private': '0.3.28',
  // A table only a role naming it reaches, and one whose every open is logged first. Plan 81: the release round sets the real floor.
  'table.access': '0.3.80',
  'table.history': ROW_HISTORY_FLOOR,
  'roles.history': ROW_HISTORY_FLOOR,
  'table.readLog': '0.3.80',
  // A row hung on a private row, reached by a person that private row's own `belongs` names.
  'belongs.throughPrivate': '0.3.35',
  'belongs.near': SPECIAL_FLOOR,
  // A table built on a shape holding its create to a condition on a column the app added.
  'shape.create': '0.3.35',
  // What an app's role may be given of an add-on's table: the add-on's ceiling, cut to at every grant.
  'table.appGrants': '0.3.28',
  'roles.rows': '0.3.28',
  // An action that names several reaches, any one enough (every won deal, or an open one the person is listed on);
  // a listing that counts only while a column of it holds some values, or is empty.
  'rows.several': '0.3.28',
  'listing.while': '0.3.28',
  // A record's button that hands the row to anybody: the one write a role limited to its own rows names a colleague in.
  'states.handOver': '0.3.28',
  // A total that is the newest child row's value, not a sum or a count (a deal's amount from its last sent quote).
  'rollup.latest': '0.3.28',
  // Sample data that brings its own people and teams, and rows that name them.
  'sampleData.people': '0.3.28',
  // An app's starting rows: written once by its install, into tables that are still empty.
  'app.seeds': '0.3.28',
  // A row takes a resource for a time: no two overlap, within the resource's hours.
  'table.occupies': '0.3.28',
  'table.book': BOOK_FLOOR,
  'table.book.usable': BOOK_USABLE_FLOOR,
  'publicAccess.book': BOOK_FLOOR,
  // Two resources in one rule, each under its own lock; the refusal names the one that is taken.
  'table.occupies.two': TIMETABLE_FLOOR,
  // Rows made from weekly slots so many weeks ahead: moved with their slot, left alone where changed by hand, refusals written down.
  'table.timetable': TIMETABLE_FLOOR,
  // Rows no export, search, widget, rule, mail or assistant reads, and one door that writes down who opened whose.
  'table.special': SPECIAL_FLOOR,
  health: SPECIAL_FLOOR,
  'addOn.forms.health': SPECIAL_FLOOR,
  // A running number the app's sample rows may take: the next real row follows them.
  'sequence.sample': '0.3.28',
  // The parts of an app its owner switches on and off, and everything that names one.
  'app.modules': '0.3.28',
  // A role's name in other languages.
  'roles.names': '0.3.28',
  // The app shows maps: its install asks whether they are shown.
  'app.maps': '0.3.28',
  // What an app keeps and for how long. Plan 81: the release round sets the real floor.
  'app.recordClasses': '0.3.80',
  // A rule that tells the person a staff column of its record names.
  'automations.staffRecipient': '0.3.28',
  // A row visited once for each spell it matches.
  'automations.perSpell': '0.3.28',
  // A notice told at once, also in a person's quiet hours.
  'automations.urgent': '0.3.28',
  // A summary for each person, of the rows that are theirs.
  'automations.digest': '0.3.28',
  // A section of a summary: the rows of the people its reader leads, a column added up, a line a person, a sum against a target.
  'digest.reach': '0.3.28',
  'digest.sum': '0.3.28',
  'digest.by': '0.3.28',
  'digest.target': '0.3.28',
  // A section held to the rows of this year, or of the last days, by a date column on the business's calendar.
  'digest.within': '0.3.35',
  // A row a step makes, read by a later step.
  'automations.stepName': '0.3.28',
  // More rules than a manifest could ship before (twelve).
  'automations.many': '0.3.28',
  // A reply that goes to the person a staff column of the row names: a rule's email, an outbox producer's message.
  'automations.replyTo': '0.3.28',
  // A notice to whoever leads a team the person a staff column names is in, and to roles when there is nobody.
  'automations.lead': '0.3.28',
  // A notice to a lead with no roles told when there is none: nobody is, and the run says so (a release before refused it).
  'automations.leadAlone': '0.3.35',
  // A notice or an e-mail to the people a table lists against the record, of them only who can open it when it goes.
  'automations.listed': '0.3.28',
  // A rule's text or its e-mail naming the person a staff column names; a rule's e-mail to a person carrying the record's address.
  'automations.staffName': '0.3.28',
  'automations.recordUrl': '0.3.28',
  // A rule run by a change reads its record as it was before it.
  'automations.was': '0.3.28',
  // An amount of time a condition reads from a column of the app's settings row.
  'automations.settingAmount': '0.3.28',
  // A value a step writes read from a column of the app's settings row; a day so many days after a date of the record, or after now.
  'automations.settingValue': '0.3.28',
  'automations.daysAfter': '0.3.28',
  'automations.settingElse': '0.3.29',
  // When the relay accepted a message, the proof a mail left. Plan 81: the release round sets the real floor.
  'outbox.relayAcceptedAt': '0.3.80',
  'outbox.replyTo': '0.3.28',
  'outbox.onDelete': '0.3.28',
  // A text column in which people are mentioned.
  'column.mentions': '0.3.28',
  // A json column that holds a position on the map, read and checked on every write; one that holds an area.
  'column.place': '0.3.28',
  'column.area': '0.3.28',
  // A foreign key that may name only a row meeting some conditions (a price-list line still offered).
  'column.linkable': '0.3.28',
  // Such a link whose named row must hold what the row written holds (a visit's contact of the visit's deal's company).
  'linkable.same': '0.3.28',
  // A column that holds files a signed-in person uploaded for it: their kinds, their size, how many.
  'column.file': '0.3.28',
  // A board whose columns an app names: the rows of a table, or the values of an enum it picks.
  'config.board': '0.3.28',
  // A board's toolbar: the server's total of every card the reader reaches, and a filter by the person a staff column names.
  'board.toolbar': '0.3.35',
  // A second number or money line on a board's card, with its short label (a deal's weighted value).
  'board.secondAmount': '0.3.35',
  // What a card's days are, after the figure ("12 days in stage").
  'board.daysLabel': '0.3.35',
  // A move refused once a date of its row has passed, for every writer.
  'states.notPast': '0.3.28',
  'states.latest': BOOK_FLOOR,
  // A new child row moves its parent to a state by the parent's own move (a job signed off by the sign-off made on site).
  'states.moveOnCreate': '0.3.30',
  // A column a public write must fill only with some values of another, and may write at no other time.
  'publicAccess.requiresWhen': '0.3.28',
  // Where a table's record opens on the app's own staff side: read by notices, their e-mails and search.
  'frontend.records': '0.3.28',
  // A page kept off the sidebar, and an entry of the app's section that is not a page.
  'nav.offRail': '0.3.28',
  'navLinks': '0.3.28',
  // An app's e-mail that names the person a staff column names (`{{visit.rep_id.name}}`): a release before fails the message.
  'outbox.staffName': '0.3.28',
  // A dashboard card of a part of the app, its column headings in the reader's language, and a link to one screen of the staff side.
  'card.module': '0.3.28',
  'card.columnLabels': '0.3.28',
  'link.staffPath': '0.3.28',
  // When, and by whom, a column may change: from some values, while another holds one, by or never by a person the row names.
  'column.changes': '0.3.35',
  // A change a role's reach leaves to everybody but the person a staff column of the row names (a manager's own target).
  'rows.notBy': '0.3.35',
  // A reach of a child table judged by a staff column of the row it hangs off (a manager's visits of the deals her team owns).
  'rows.via': '0.3.35',
  // A change a role's reach does not count a listing for (a helper on a deal reads it and changes nothing of it).
  'rows.notThrough': '0.3.36',
  // A reach of an add-on's table through the app's own rows that link to it (plan 92, LA18).
  'rows.host': QUIZ_FLOOR,
  'rows.listedWhile': QUIZ_FLOOR,
  // A hand-over that moves the old owner's child rows with the record, in the same write (a deal's booked visits).
  'states.carries': '0.3.35',
  // A removal's reason, and a removed row's history read through a row it linked to; a column whose earlier values only the audit log keeps.
  'table.removal': '0.3.35',
  'column.history': '0.3.35',
  // A number or a time of day kept on one side of another column, an end at most so many days after a start (a release before refuses all but dates).
  'bounds.other': '0.3.35',
  // A new row's moment not before now.
  'bounds.now': '0.3.35',
  // A stamp that is always the server's, on every door, for every writer.
  'stamp.strict': '0.3.35',
  // A stamp beside `requiredWhen`: stamped on a person's save, asked of a brought line (a release before refuses the pair).
  'requiredWhen.stamp': '0.3.35',
  // Each outbox kind's class beside its template, and a rule's e-mail to the record's own address marked marketing or service:
  // from this release on every one says which (see `mail-class.ts`).
  'outbox.classes': '0.3.38',
  'automations.emailClass': '0.3.38',
  // An app's people tables: their address, name, consent and copies, read by e-mail to contacts and a person's data.
  'people': '0.3.38',
  // A table whose rows the law keeps: an erasure leaves them and says why.
  'table.keep': '0.3.38',
  // A stranger's consent tick on a public entry: the row's bool, its purpose, the sentence shown and its version.
  'publicAccess.consent': '0.3.38',
  'publicAccess.documents.when': DOCUMENTS_WHEN_FLOOR,
  // More rules than a manifest could ship before (twenty-four, now thirty-two).
  'automations.more': '0.3.38',
  'automations.upTo64': RULES_ROOM_FLOOR,
  // A release before refuses the manifest: eight was the most.
  'addOns.manySuggested': MANY_SUGGESTED_FLOOR,
  // An add-on's forms, which the engine draws and takes answers for, and a table an app opens to them.
  'addOn.forms': '0.3.40',
  'publicAccess.forms': '0.3.40',
  // An outbox kind sent for a consent purpose (a survey invitation skips a "no" to surveys, even as service mail), and a
  // kind whose template prints a survey's link, filled when it goes.
  'outbox.purposes': '0.3.40',
  'outbox.surveyLinks': '0.3.40',
  // The column of a table opened to forms that a form's fixed "Source" value goes into (an enquiry's "From form").
  'publicAccess.forms.source': '0.3.41',
  // An add-on's live chat, which the engine keeps for a stranger, and a table an app opens to a question left outside hours.
  'addOn.chat': '0.3.64',
  'publicAccess.chat': '0.3.64',
  // An add-on's landing pages, which the engine draws for a stranger and whose publish it seals, and its funnels.
  'addOn.landing': '0.3.65',
  // A step about a person (the rule record, or one link of it): their address, name, language, company, table and key.
  'step.person': '0.3.41',
  // A record input that names its row by a unique column (a survey by its slug), and the rows it may pick (only live ones).
  'step.recordBy': '0.3.41',
  'step.recordWhere': '0.3.41',
  // A line under an input, and under each of a choice's options (the rule editor then draws them as cards).
  'step.help': '0.3.41',
  // The rule record's stored table name and its key, as an add-on's record tab and a survey's invitation keep them.
  'step.recordTokens': '0.3.41',
  // An add-on's entry on each app's key held to that app's rows, a person's copy kept on an add-on's table, and an add-on's
  // rows that expire. The release that reads them is the one that holds an add-on's foreign keys to its own tables
  // (`HOST_REFERENCES_FLOOR` in `schema.ts`, moved with it at the release).
  'publicAccess.appColumn': '0.3.43',
  'publicAccess.heldBy': '0.3.71',
  'publicAccess.forget.copies': '0.3.71',
  'publicAccess.forget.choices': FORGET_CHOICES_FLOOR,
  'addOn.framedPage': '0.3.71',
  'lookup.held': '0.3.71',
  'adjuster.vouchers.held': '0.3.71',
  'adjuster.vouchers.unheld': HELD_ROWS_FLOOR,
  'people.addOnCopies': '0.3.43',
  'table.expire': '0.3.43',
  'table.holders': '0.3.71',
  // The band a number falls in, a date counted in working days, and a formula's ceil and floor: read by the same release.
  'column.band': '0.3.43',
  'stamp.addWorkingDays': '0.3.43',
  'formula.ceilFloor': '0.3.43',
  // A design checked by an add-on inside the save, and an add-on's panel on a record page: read by the same release.
  'table.check': '0.3.43',
  'addOn.checker': '0.3.43',
  'addOn.panels': '0.3.43',
  // A guest's upload into an app's file column, TIFF, and file columns up to 100 MiB: read by the same release.
  'publicAccess.uploads': '0.3.43',
  'file.upload': '0.3.43',
  'file.tiff': '0.3.43',
  'file.large': '0.3.43',
  // A cleaned SVG, a model and a web font in a file column, and an entry's product assets: read by the same release.
  'file.assetKinds': '0.3.43',
  'publicAccess.assets': '0.3.43',
  // A guest's draft changed in place through its own link, a design read by its code inside a session, and a copy of
  // a person's words kept as JSON: read by the same release.
  'publicAccess.ownLink': '0.3.43',
  'publicAccess.sessionRead': '0.3.43',
  'people.copyDetails': '0.3.43',
  // A guest's own draft removed through its own link: read by the same release.
  'publicAccess.ownDelete': '0.3.43',
  // An app role given an add-on's page or panel: a release before refuses the grant as a page the app does not declare.
  'roles.addOnPages': '0.3.44',
  // A length agreement: a release before refuses the key.
  'agrees.length': '0.3.44',
  // A copy reached through the add-on's own links: a release before refuses the key.
  'people.addOnCopyFrom': '0.3.44',
  // A picture from a row's file column in an email: a release before leaves the picture out, or refuses a long name.
  'email.rowPicture': '0.3.45',
  // A release before refuses the actions, the thirteenth grant, and an app's grant it cannot place.
  'roles.addOnActions': '0.3.47',
  'appGrants.more': '0.3.47',
  'roles.privacyPeople': '0.3.47',
  'roles.paymentsRefund': '0.3.60',
  // A release before refuses the grant.
  'roles.shippingGrants': '0.3.72',
  // A release before ignores the key, and the list opens on the columns Adminium picks.
  'config.columns': '0.3.47',
  'addOn.scope': '0.3.49',
  'frontend.instances': '0.3.49',
  // Screens a listed website may frame: a release before refuses the key.
  'frontend.embed': '0.3.71',
  // What a file saved from a dashboard carries, and the fields its tables and mails need: a release before refuses each key.
  'page.envelope': '0.3.49',
  'page.views': '0.3.49',
  'app.provenance': '0.3.49',
  'app.icon': '0.3.49',
  'apps.requires': '0.3.49',
  'instance': '0.3.49',
  'column.time': '0.3.49',
  'column.precision': '0.3.49',
  'column.hidden': '0.3.49',
  'column.yesNo': '0.3.49',
  'column.name': '0.3.49',
  'relation.label': '0.3.49',
  'relation.remove': '0.3.49',
  'relation.noConstraint': '0.3.49',
  'table.exclude': '0.3.49',
  'table.existingCustomers': '0.3.49',
  'table.switchedOff': '0.3.49',
  'table.name': '0.3.49',
  'table.schema': '0.3.49',
  'optionList.description': '0.3.49',
  'email.kind': '0.3.49',
  'email.category': '0.3.49',
  'email.brand': '0.3.49',
  'email.attachments': '0.3.49',
  // A rule's webhook, document, typed addresses, purpose and watch: a release before refuses the keys.
  'automations.webhook': '0.3.49',
  'automations.documentRender': '0.3.49',
  'automations.fixedAddress': '0.3.49',
  'automations.purpose': '0.3.49',
  'automations.watch': '0.3.49',
  // A document's options, trigger and delivery: a release before refuses the keys.
  'documents.options': '0.3.49',
  'documents.trigger': '0.3.49',
  'documents.deliver': '0.3.49',
  'documents.issuedTo': ISSUED_TO_FLOOR,
  // A file's reports, invoice layouts, scheduled reports and payments: a release before refuses the blocks.
  'reports': '0.3.49',
  'invoiceLayouts': '0.3.49',
  'scheduledReports': '0.3.49',
  'payments': '0.3.49',
  // A public entry's wider methods and its own address, pages, rate and reply: a release before refuses them.
  'publicAccess.put': '0.3.49',
  'publicAccess.delete': '0.3.49',
  'publicAccess.batch': '0.3.49',
  'publicAccess.path': '0.3.49',
  'publicAccess.pagination': '0.3.49',
  'publicAccess.rateLimit': '0.3.49',
  'publicAccess.response': '0.3.49',
  // A new row moves the earlier rows sharing its link: a release before refuses the key.
  'states.supersedes': '0.3.50',
  // A release before adds an add-on section with none of its files (its rows that name one are refused), and
  // gives a sample's file to a picture column only.
  'sampleData.addOns.assets': '0.3.51',
  'sampleData.addOns.quizKeys': QUIZ_FLOOR,
  'sampleData.productAssets': '0.3.51',
  'sampleData.pdfAssets': '0.4.0',
  'sampleData.pointsAhead': SAMPLE_AHEAD_FLOOR,
  // A release before drops the key at install, and the picker offers every row.
  'form.referenceScope': '0.3.53',
  'form.helpByLocale': REVIEW_MODERATION_FLOOR,
  'form.showWhen': REVIEW_MODERATION_FLOOR,
  // A release before refuses the key.
  'stamp.notEarlier': '0.3.53',
  // A release before refuses the key (and a new row made outside `initial`), or the value list.
  'states.starts': '0.3.60',
  'publicAccess.requireSettingIn': '0.3.60',
  // A release before refuses payables from any file but a local one, and the keys it does not know.
  'payments.appPayables': '0.3.60',
  'payments.payableExtras': '0.3.60',
  'states.waitsForPayment': '0.3.60',
  'states.noPaymentInFlight': '0.3.62',
  'publicAccess.pay': '0.3.60',
  'publicAccess.requirePayments': '0.3.62',
  'outbox.producerPayments': '0.3.62',
  'outbox.manyProducers': '0.3.62',
  'payments.statusSet': '0.3.62',
  // A release before refuses the keys, and the contract as one it does not know (CONTRACT_UNKNOWN).
  'addOn.sources': '0.3.66',
  'provides.lead-source': '0.3.66',
  'addOn.leads': '0.3.66',
  'people.lead': '0.3.66',
  'people.copyEvenIfKept': '0.3.74',
  // A release before refuses a list as a copy's link.
  'people.copyThroughParents': '0.3.83',
  'addOn.slots.on': '0.3.66',
  'shipping': '0.3.72',
  // A release before refuses the key.
  'shipping.customs': '0.3.74',
  'shipping.customs.lineUnless': '0.3.74',
  'shipping.customs.refunded': '0.3.74',
  'addOn.connect.accounts': '0.3.71',
  'table.connectedAccounts': '0.3.71',
  'roles.accounts': '0.3.71',
  // A release before refuses the keys (and pages from a file not made on an Adminium).
  'publicAccess.filterable': '0.3.68',
  'publicAccess.searchable': '0.3.68',
  'publicAccess.orderable': '0.3.68',
  'publicAccess.via': '0.3.68',
  'publicAccess.count': '0.3.68',
  'publicAccess.memberLists': MEMBER_LISTS_FLOOR,
  'publicAccess.perPerson': PER_PERSON_FLOOR,
  'publicAccess.visibleWith.holds': PARENT_HOLDS_FLOOR,
  'publicAccess.memberPictures': MEMBER_PICTURES_FLOOR,
  'publicAccess.appPagination': '0.3.68',
  'automations.words': '0.3.68',
  'table.review': '0.3.68',
  'table.review.proved': '0.3.70',
  'table.review.publish': REVIEW_MODERATION_FLOOR,
  'stamp.proved': REVIEW_MODERATION_FLOOR,
  'publicAccess.identity.staff': STAFF_PERSON_FLOOR,
  'table.booking.buffer': '0.3.71',
  'recordTab.presence': '0.3.71',
  'table.booking.busy': '0.3.71',
  'table.booking.anyone': '0.3.71',
  'table.booking.hours.within': '0.3.71',
  'table.booking.windowFor': '0.3.71',
  'table.booking.placedFrom': '0.3.71',
  'outbox.reviewLinks': '0.3.71',
  'table.booking.calendar': '0.3.71',
  'emailTemplate.calendar': '0.3.71',
  'publicAccess.consent.no': '0.3.71',
  'payments.refundOnStaff': '0.3.71',
  'payments.refundOnAmount': REFUND_PART_FLOOR,
  'frontend.offline': OFFLINE_FLOOR,
  'addOn.pages.offline': OFFLINE_FLOOR,
  'publicAccess.consent.confirm': CONSENT_CONFIRM_FLOOR,
  'table.booking.sync': '0.3.71',
  // A column that says who a row is about: a hand-over leaves it alone.
  'belongs.identity': LEAVE_MIN,
  // The front desk of a location puts a stand-in on its class; the teacher still neither gives it away nor takes one.
  'belongs.standIn': TIMETABLE_FLOOR,
  // A table of leave requests: counted days, dated lots and the kept tables only Adminium writes.
  'table.leave': LEAVE_MIN,
  // The setting that switches HR's absence-by-team report on, and the Overview's figure by team with it.
  'table.leave.absenceByTeam': LEAVE_TEAM_MIN,
  // A table of tickets: the desk's tables, the kept ones only the desk door writes.
  'table.desk': DESK_MIN,
  // What only some of a desk's staff may do: assign, merge, release held mail, shared replies, reports, settings.
  'roles.desk': DESK_MIN,
  // A key's right to open a desk's requests through its trusted door.
  'roles.deskIntake': DESK_INTAKE_FLOOR,
  // The app's own staff: who the door may invite, roles that follow the data, a link that may not loop.
  staffAccounts: LEAVE_MIN,
  // One file builds each person's rows: the people door's import.
  personImport: LEAVE_MIN,
  'roles.invitedByApp': LEAVE_MIN,
  'roles.followsFrom': LEAVE_MIN,
  'roles.peopleManage': LEAVE_MIN,
  'roles.leaveReport': LEAVE_MIN,
  'changes.notLoop': LEAVE_MIN,
  // A copy that names a person, emptied when its link is, so it never goes on naming them.
  'copy.clearsWithLink': LEAVE_MIN,
  'copy.followsTotal': FOLLOW_TOTALS_FLOOR,
  // A date a followed copy moves, worked out again with it (a checklist task's due date, when its list's date moves).
  'stamp.follows': LEAVE_MIN,
  // A row made from a template gets the template's tasks, in the same write (a joiner's checklist).
  'table.fromTemplate': LEAVE_MIN,
  'table.fromTemplate.lists': TEMPLATE_LISTS_FLOOR,
  // A read-logged table's holders told each morning how many rows run out soon, and the first date (a confidential document's expiry).
  'table.expiryNotice': LEAVE_MIN,
  'addOn.reviews': '0.3.68',
  'appGrants.appColumn': '0.3.68',
  textTemplates: SMS_WORDS_FLOOR,
  'outbox.channels': SMS_WORDS_FLOOR,
  'outbox.recipient.phone': SMS_WORDS_FLOOR,
  'outbox.waiting': SMS_WORDS_FLOOR,
  'outbox.settings.textName': SMS_WORDS_FLOOR,
  'outbox.recipient.textPhone': SMS_WORDS_FLOOR,
  'outbox.columns.textReason': SMS_WORDS_FLOOR,
  'people.phone': SMS_WORDS_FLOOR,
  'publicAccess.textConsent': SMS_WORDS_FLOOR,
  'automations.text': SMS_WORDS_FLOOR,
  'instance.textMarketingConfirm': SMS_WORDS_FLOOR,
  textReplies: SMS_WORDS_FLOOR,
  memberships: MEMBERSHIPS_MIN,
  'publicAccess.holds': MEMBERSHIPS_MIN,
  'publicAccess.holds.conditions': LEARNING_GATES_FLOOR,
  'publicAccess.holds.requires': LEARNING_GATES_FLOOR,
  'publicAccess.holds.via': LEARNING_GATES_FLOOR,
  'publicAccess.holds.changes': LEARNING_GATES_FLOOR,
  'publicAccess.holds.files': LEARNING_GATES_FLOOR,
  'publicAccess.filters.released': LEARNING_GATES_FLOOR,
  'publicAccess.many': LEARNING_GATES_FLOOR,
  'roles.membershipsManage': MEMBERSHIPS_MIN,
  // Who may enrol: make and move the rows a course's gate is held by, outside the public door.
  'roles.holdsEnrol': LEARNING_GATES_FLOOR,
  'publicAccess.guardians': SCHOOL_PEOPLE_FLOOR,
  'publicAccess.guardian': SCHOOL_PEOPLE_FLOOR,
  'publicAccess.seats': SCHOOL_PEOPLE_FLOOR,
  'publicAccess.sessionCode': SCHOOL_PEOPLE_FLOOR,
  'publicAccess.calendar': SCHOOL_PEOPLE_FLOOR,
  'outbox.each': SCHOOL_PEOPLE_FLOOR,
  'outbox.recipient.bounced': SCHOOL_PEOPLE_FLOOR,
  'adjuster.person.groups.active': '0.4.0-rc.14',
  'ledger.manyActions': '0.4.0-rc.14',
  'posting.onChange': '0.4.0-rc.15',
  'posting.reverse.map': BOOK_FLOOR,
  'adjust.what.link-tag': BOOK_FLOOR,
  'table.quiz': QUIZ_FLOOR,
  // Captions and M4A in a file column, and a guest's Office document, zip or recording: a release before refuses the kind.
  'file.mediaKinds': GATED_MEDIA_FLOOR,
  'file.guestKinds': GATED_MEDIA_FLOOR,
  'file.mediaLarge': MEDIA_LARGE_FLOOR,
  'publicAccess.media': GATED_MEDIA_FLOOR,
  'legal.accessibility': GATED_MEDIA_FLOOR,
  'legal.identity.numbers': SELLER_NUMBERS_FLOOR,
  'memberships.periodPlan': '0.4.0-rc.14',
  'memberships.trialPeriods': '0.4.0-rc.14',
  'roles.texts': SMS_WORDS_FLOOR,
  // The legal texts an app shows, kept by Adminium per install; where an earlier version kept them; an app role that writes its own.
  legal: LEGAL_FLOOR,
  points: POINTS_FLOOR,
  'legal.import': LEGAL_FLOOR,
  'roles.legalEdit': LEGAL_FLOOR,
  // The order's legal texts, a producer's daily cap and a mail's must-carry blocks: the same release as the legal texts.
  'column.legalVersion': LEGAL_FLOOR,
  'outbox.dailyCap': LEGAL_FLOOR,
  'outbox.quiet': BOOK_FLOOR,
  'outbox.beforeMemberships': MEMBERSHIPS_MIN,
  'outbox.beforeLong': MEMBERSHIPS_MIN,
  'emailTemplates.mustCarry': LEGAL_FLOOR,
  // A landing pages add-on's pages in the site format: the release that reads and serves it.
  'addOn.landing.format': '0.3.96',
  // A table an app opens to its site: the release that reserved `site` (`SITE_KEY_FLOOR` in `public-access.ts`).
  'publicAccess.site': '0.3.95',
  // The credit of a remix of a site template: the same release as sites.
  'app.remix': '0.3.95',
  // A look at one row of an entry counted (`COUNTED_FLOOR` in `public-access.ts`).
  'publicAccess.counted': '0.3.98',
  // "Keep me signed in on this device" on an emailed-link sign-in (`REMEMBER_FLOOR` in `public-access.ts`).
  'publicAccess.claim.remember': '0.4.0-rc.17',
  'payments.events': '0.4.0-rc.17',
  'payments.evidence': '0.4.0-rc.17',
  'recordClasses.noPerson': LEARNING_ASKS_FLOOR,
  'recordClasses.while': SPECIAL_FLOOR,
  'roles.secondFactor': LEARNING_ASKS_FLOOR,
  'memberships.content': LEARNING_ASKS_FLOOR,
  'memberships.startsAt': MEMBERSHIP_PEOPLE_FLOOR,
  'memberships.payer': MEMBERSHIP_PEOPLE_FLOOR,
  'memberships.memberPause': MEMBERSHIP_PEOPLE_FLOOR,
  'memberships.requests': MEMBERSHIP_PEOPLE_FLOOR,
  'memberships.requestsCounted': FAMILY_FLOOR,
  'memberships.startRequires': START_REQUIRES_FLOOR,
  'memberships.noticeMonths': MEMBERSHIP_NOTICE_FLOOR,
  'memberships.endsAt': MEMBERSHIP_NOTICE_FLOOR,
  'publicAccess.download': LEARNING_ASKS_FLOOR,
  'publicAccess.visibleWith.open': LEARNING_ASKS_FLOOR,
  issues: LEARNING_ASKS_FLOOR,
  'sampleData.memberships': LEARNING_ASKS_FLOOR,
  'publicAccess.name': LEARNING_NEXT_FLOOR,
  'publicAccess.holds.viaTwo': LEARNING_NEXT_FLOOR,
  'publicAccess.enrol': LEARNING_NEXT_FLOOR,
  'rules.linkBy': LEARNING_NEXT_FLOOR,
  'formula.shortName': LEARNING_NEXT_FLOOR,
  'outbox.moreProducers': LEARNING_MAIL_FLOOR,
  'outbox.mostProducers': TIMETABLE_FLOOR,
  'outbox.eachByClock': LEARNING_MAIL_FLOOR,
  'outbox.every': LEARNING_MAIL_FLOOR,
  'outbox.readsAs': READER_MAIL_FLOOR,
  'outbox.except': READER_MAIL_FLOOR,
  'outbox.onlyWithRows': READER_MAIL_FLOOR,
  'outbox.everySetting': READER_MAIL_FLOOR,
  'emailTemplates.rowsAsReader': READER_MAIL_FLOOR,
  'outbox.staff': LEARNING_MAIL_FLOOR,
  'publicAccess.guardians.expires': LEARNING_MAIL_FLOOR,
  'publicAccess.guardians.age': FAMILY_FLOOR,
  'publicAccess.guardians.adds': FAMILY_FLOOR,
  'publicAccess.guardians.comesOfAge': FAMILY_FLOOR,
  'publicAccess.family': FAMILY_FLOOR,
  'payments.handWays': FAMILY_FLOOR,
  'payments.receipt': FAMILY_FLOOR,
  lookUp: FAMILY_FLOOR,
  'publicAccess.ofStaff': FAMILY_FLOOR,
  'publicAccess.guardian.only': LEARNING_REVIEW_FLOOR,
  'publicAccess.guardians.invited': LEARNING_REVIEW_FLOOR,
  'belongs.throughVia': LEARNING_REVIEW_FLOOR,
  'publicAccess.measured': LEARNING_REVIEW_FLOOR,
  'digest.readable': LEARNING_FINISH_FLOOR,
  'formula.textIf': LEARNING_FINISH_FLOOR,
  'publicAccess.files.list': LEARNING_FINISH_FLOOR,
  publicReads: LEARNING_041_FLOOR,
  'table.publicRead': LEARNING_041_FLOOR,
  'issues.per': LEARNING_041_FLOOR,
  'issues.monthOf': LEARNING_041_FLOOR,
  'rollup.within': LEARNING_041_FLOOR,
  'ledger.sample': LEARNING_042_FLOOR,
  'ledger.tells': ANSWERS_FLOOR,
  'ledger.proof': PEOPLE_DATA_FLOOR,
  'people.signIn': PEOPLE_DATA_FLOOR,
  'holders.phone': PEOPLE_DATA_FLOOR,
  'addOn.access': PEOPLE_DATA_FLOOR,
  'posting.hears': ANSWERS_FLOOR,
  'publicAccess.enrol.membership': LEARNING_042_FLOOR,
  'outbox.settingInPart': LEARNING_043_FLOOR,
  'emailTemplates.attachInPart': LEARNING_043_FLOOR,
  'formula.same': LEARNING_044_FLOOR,
  'column.secondFactor': LEARNING_044_FLOOR,
  'payments.withdraw': LEARNING_044_FLOOR,
  'payments.recordBy': RECORD_BY_FLOOR,
  'addOn.belongs': ADD_ON_ROWS_FLOOR,
  'addOn.maps': ADD_ON_ROWS_FLOOR,
  'roles.tables.own': ADD_ON_ROWS_FLOOR,
  statusPages: STATUS_PAGES_FLOOR,
  'statusPages.answers': STATUS_PAGES_FLOOR,
  'statusPages.pay': STATUS_PAGES_FLOOR,
  books: BOOKS_FLOOR,
  'addOn.shapes.books': BOOKS_FLOOR,
  'books.cards': BOOKS_CARDS_FLOOR,
  'books.takings.unentered': BOOKS_CARDS_FLOOR,
  'books.takings.refunds.done': BOOKS_CARDS_FLOOR,
  'books.takings.refunds.beforeSale': BOOKS_EARLY_FLOOR,
  'books.cards.way.brought': BOOKS_EARLY_FLOOR,
  'books.takings.parts.again': BOOKS_RATES_FLOOR,
  'books.takings.parts.back': BOOKS_RATES_FLOOR,
  'rollup.percentBy': PERCENT_BY_FLOOR,
  'addOn.shapes.books.credits.rate': CREDIT_NOTES_FLOOR,
  'addOn.shapes.books.lines.taxBy': CREDIT_NOTES_FLOOR,
  'documents.of': CREDIT_NOTES_FLOOR,
  'books.takings.ownRate': BOOKS_OWN_RATE_FLOOR,
  'books.invoices': BOOKS_INVOICES_FLOOR,
  'column.validation.not': REFUSED_RANGE_FLOOR,
  'ledger.manyReads': LEDGER_READS_FLOOR,
  'ledger.deepReads': LEDGER_READS_FLOOR,
  'ledger.optionalRowInput': LEDGER_READS_FLOOR,
  'ledger.readColumns': LEDGER_COLUMNS_FLOOR,
  'ledger.largeReads': LEDGER_COLUMNS_FLOOR,
  'column.ledgerOnly': LEDGER_COLUMNS_FLOOR,
  'roles.answersNote': STATUS_PAGES_FLOOR,
  'outbox.statusLinks': STATUS_PAGES_FLOOR,
  'outbox.statusLinks.orWithout': STATUS_PAGES_FLOOR,
  'publicAccess.heldBy.create': HELD_ROWS_FLOOR,
  'ledger.timestampInput': POSTING_PEOPLE_FLOOR,
  'ledger.holdsPeople': POSTING_PEOPLE_FLOOR,
  'ledger.again': WORKED_OUT_AGAIN_FLOOR,
  'ledger.unavailable.public': KEPT_ROWS_FLOOR,
  'ledger.unavailable.unless': KEPT_ROWS_FLOOR,
  'ledger.settledFirst': KEPT_ROWS_FLOOR,
  'people.copies.posting': POSTING_PEOPLE_FLOOR,
  'table.keep.workingTime': POSTING_PEOPLE_FLOOR,
  'recordClasses.workingTime': POSTING_PEOPLE_FLOOR,
  'publicAccess.visibleWith.heldBy': HELD_ROWS_FLOOR,
  'states.exchange': EXCHANGE_FLOOR,
  'states.hand': EXCHANGE_FLOOR,
  pinDoors: PIN_DOORS_FLOOR,
  'outbox.beforeMadeAt': REMINDER_MADE_AT_FLOOR,
};

/** The kinds of file a column takes from the release that cleans SVG and reads models and fonts whole (`ASSET_FILE_KINDS`). */
const ASSET_KINDS: ReadonlySet<string> = new Set(['svg', 'glb', 'stl', '3mf', 'woff2']);
/** The file kinds `file.mediaKinds` names (the schema's `MEDIA_FILE_KINDS`, said again here so the files import nothing of each other). */
const MEDIA_KINDS: ReadonlySet<string> = new Set(['m4a', 'vtt']);
/** The guest kinds `file.guestKinds` names (the schema's `LATER_UPLOAD_KINDS`). */
const GUEST_LATER_KINDS: ReadonlySet<string> = new Set(['office', 'zip', 'mp3', 'm4a', 'wav', 'ogg']);

/** Whether a formula, at any depth, rounds up or down (`ceil`, `floor`). */
function roundsUpOrDown(node: unknown): boolean {
  if (Array.isArray(node)) return node.some(roundsUpOrDown);
  if (!isDoc(node)) return false;
  return Object.entries(node).some(([key, value]) => key === 'ceil' || key === 'floor' || roundsUpOrDown(value));
}

/** Every word of `document` that needs the install floor, in document order. */
export function installFloorWords(document: unknown): ManifestWord[] {
  if (!isDoc(document)) return [];
  const out: ManifestWord[] = [];
  const addOn = document['kind'] === 'add-on';
  const schema = isDoc(document['requiredSchema']) ? document['requiredSchema'] : {};

  if (addOn) {
    for (const block of ADD_ON_INSTALL_BLOCKS) {
      if (document[block] !== undefined) out.push({ word: block, path: block });
    }
    if (schema['prefixed'] === true) out.push({ word: 'requiredSchema.prefixed', path: 'requiredSchema.prefixed' });
    const block = isDoc(document['addOn']) ? document['addOn'] : {};
    if (block['settingsTable'] !== undefined) out.push({ word: 'addOn.settingsTable', path: 'addOn.settingsTable' });
    if (block['framedPage'] !== undefined) out.push({ word: 'addOn.framedPage', path: 'addOn.framedPage' });
    if (block['ledgers'] !== undefined) out.push({ word: 'addOn.ledgers', path: 'addOn.ledgers' });
    if (block['adjuster'] !== undefined) out.push({ word: 'addOn.adjuster', path: 'addOn.adjuster' });
    if (isDoc(block['adjuster']) && isDoc(block['adjuster']['vouchers']) && block['adjuster']['vouchers']['held'] !== undefined) out.push({ word: 'adjuster.vouchers.held', path: 'addOn.adjuster.vouchers.held' });
    if (isDoc(block['adjuster']) && isDoc(block['adjuster']['vouchers']) && block['adjuster']['vouchers']['unheld'] !== undefined) out.push({ word: 'adjuster.vouchers.unheld', path: 'addOn.adjuster.vouchers.unheld' });
    if (isDoc(block['adjuster']) && isDoc(block['adjuster']['person']) && isDoc(block['adjuster']['person']['groups']) && block['adjuster']['person']['groups']['active'] !== undefined) {
      out.push({ word: 'adjuster.person.groups.active', path: 'addOn.adjuster.person.groups.active' });
    }
    if (Array.isArray(block['ledgers'])) {
      block['ledgers'].forEach((ledger: unknown, index) => {
        if (isDoc(ledger) && isDoc(ledger['actions']) && Object.keys(ledger['actions']).length > 16) out.push({ word: 'ledger.manyActions', path: `addOn.ledgers.${String(index)}.actions` });
      });
    }
    if (block['checker'] !== undefined) out.push({ word: 'addOn.checker', path: 'addOn.checker' });
    if (block['panels'] !== undefined) out.push({ word: 'addOn.panels', path: 'addOn.panels' });
    list(block['pages']).forEach((page, p) => {
      if (isDoc(page) && page['offline'] !== undefined) out.push({ word: 'addOn.pages.offline', path: `addOn.pages.${String(p)}.offline` });
    });
    if (block['words'] !== undefined) out.push({ word: 'addOn.words', path: 'addOn.words' });
    if (block['recordTabs'] !== undefined) out.push({ word: 'addOn.recordTabs', path: 'addOn.recordTabs' });
    if (Array.isArray(block['recordTabs'])) {
      block['recordTabs'].forEach((tab: unknown, index) => {
        if (isDoc(tab) && tab['presence'] !== undefined) out.push({ word: 'recordTab.presence', path: `addOn.recordTabs.${String(index)}.presence` });
      });
    }
    // Pages that also need the data kit.
    if (block['hostApi'] === 2) out.push({ word: 'addOn.hostApi.2', path: 'addOn.hostApi' });
    if (block['lookUp'] !== undefined) out.push({ word: 'addOn.lookUp', path: 'addOn.lookUp' });
    if (block['steps'] !== undefined) out.push({ word: 'addOn.steps', path: 'addOn.steps' });
    if (block['assistant'] !== undefined) out.push({ word: 'addOn.assistant', path: 'addOn.assistant' });
    if (block['forms'] !== undefined) out.push({ word: 'addOn.forms', path: 'addOn.forms' });
    if (isDoc(block['forms']) && block['forms']['health'] !== undefined) out.push({ word: 'addOn.forms.health', path: 'addOn.forms.health' });
    if (block['chat'] !== undefined) out.push({ word: 'addOn.chat', path: 'addOn.chat' });
    if (block['landing'] !== undefined) out.push({ word: 'addOn.landing', path: 'addOn.landing' });
    if (isDoc(block['landing']) && block['landing']['format'] !== undefined) out.push({ word: 'addOn.landing.format', path: 'addOn.landing.format' });
    if (block['reviews'] !== undefined) out.push({ word: 'addOn.reviews', path: 'addOn.reviews' });
    if (block['scope'] !== undefined) out.push({ word: 'addOn.scope', path: 'addOn.scope' });
    if (block['sources'] !== undefined) out.push({ word: 'addOn.sources', path: 'addOn.sources' });
    if (isDoc(block['connect']) && block['connect']['accounts'] !== undefined) out.push({ word: 'addOn.connect.accounts', path: 'addOn.connect.accounts' });
    if (block['leads'] !== undefined) out.push({ word: 'addOn.leads', path: 'addOn.leads' });
    // A fill the generated record page draws: the kind of table it acts on, and its words and icon.
    list(block['slots']).forEach((fill, f) => {
      if (isDoc(fill) && (fill['on'] !== undefined || fill['label'] !== undefined || fill['labels'] !== undefined || fill['icon'] !== undefined)) {
        out.push({ word: 'addOn.slots.on', path: `addOn.slots.${String(f)}.on` });
      }
    });
    // A contract named after the release that knows it: an older one would call it unknown, not name the release.
    list(block['provides']).forEach((entry, p) => {
      if (isDoc(entry) && entry['contract'] === 'lead-source') out.push({ word: 'provides.lead-source', path: `addOn.provides.${String(p)}.contract` });
    });
    // A step's person, its record named by a column and filtered, a choice's help line, and the record's own table and key.
    list(block['steps']).forEach((step, s) => {
      if (!isDoc(step)) return;
      const at = `addOn.steps.${String(s)}`;
      list(step['inputs']).forEach((input, i) => {
        if (!isDoc(input)) return;
        if (input['kind'] === 'person') out.push({ word: 'step.person', path: `${at}.inputs.${String(i)}.kind` });
        if (input['by'] !== undefined) out.push({ word: 'step.recordBy', path: `${at}.inputs.${String(i)}.by` });
        if (input['where'] !== undefined) out.push({ word: 'step.recordWhere', path: `${at}.inputs.${String(i)}.where` });
        if (input['help'] !== undefined) out.push({ word: 'step.help', path: `${at}.inputs.${String(i)}.help` });
        if (list(input['options']).some((option) => isDoc(option) && option['help'] !== undefined)) out.push({ word: 'step.help', path: `${at}.inputs.${String(i)}.options` });
      });
      const writes = isDoc(step['writes']) && isDoc(step['writes']['values']) ? step['writes']['values'] : {};
      for (const [column, value] of Object.entries(writes)) {
        if (isDoc(value) && value['person'] !== undefined) out.push({ word: 'step.person', path: `${at}.writes.values.${column}` });
        if (isDoc(value) && (value['token'] === 'recordTable' || value['token'] === 'recordKey')) out.push({ word: 'step.recordTokens', path: `${at}.writes.values.${column}` });
      }
    });
    // Its link key opening a row as the row's own link; a read for a session of the app's own sign-in.
    list(document['publicAccess']).forEach((entry, e) => {
      if (!isDoc(entry)) return;
      if (isDoc(entry['claim']) && entry['claim']['own'] === true) out.push({ word: 'publicAccess.ownLink', path: `publicAccess.${String(e)}.claim.own` });
      if (Array.isArray(entry['methods']) && entry['methods'].includes('DELETE')) out.push({ word: 'publicAccess.ownDelete', path: `publicAccess.${String(e)}.methods` });
      if (entry['level'] !== undefined && entry['claim'] === undefined && entry['claimedBy'] === undefined && entry['visibleWith'] === undefined) {
        out.push({ word: 'publicAccess.sessionRead', path: `publicAccess.${String(e)}.level` });
      }
    });
    // An amount Adminium decides for a ledger's action (what a card may pay).
    list(block['ledgers']).forEach((ledger, l) => {
      for (const [name, action] of Object.entries(isDoc(ledger) && isDoc(ledger['actions']) ? ledger['actions'] : {})) {
        if (isDoc(action) && action['decides'] !== undefined) out.push({ word: 'ledger.decides', path: `addOn.ledgers.${String(l)}.actions.${name}.decides` });
        // An action an app's sample rows may post into (LEARNING_042_FLOOR).
        if (isDoc(action) && action['sample'] !== undefined) out.push({ word: 'ledger.sample', path: `addOn.ledgers.${String(l)}.actions.${name}.sample` });
        if (isDoc(action) && isDoc(action['inputs']) && Object.values(action['inputs']).includes('timestamp?')) out.push({ word: 'ledger.timestampInput', path: `addOn.ledgers.${String(l)}.actions.${name}.inputs` });
        if (isDoc(action) && action['holdsPeople'] !== undefined) out.push({ word: 'ledger.holdsPeople', path: `addOn.ledgers.${String(l)}.actions.${name}.holdsPeople` });
        if (isDoc(action) && action['again'] !== undefined) out.push({ word: 'ledger.again', path: `addOn.ledgers.${String(l)}.actions.${name}.again` });
        if (isDoc(action) && action['proof'] !== undefined) out.push({ word: 'ledger.proof', path: `addOn.ledgers.${String(l)}.actions.${name}.proof` });
        if (isDoc(action) && isDoc(action['unavailable']) && action['unavailable']['public'] !== undefined) out.push({ word: 'ledger.unavailable.public', path: `addOn.ledgers.${String(l)}.actions.${name}.unavailable.public` });
        if (isDoc(action) && isDoc(action['unavailable']) && isDoc(action['unavailable']['allow']) && action['unavailable']['allow']['unless'] !== undefined) out.push({ word: 'ledger.unavailable.unless', path: `addOn.ledgers.${String(l)}.actions.${name}.unavailable.allow.unless` });
        if (isDoc(action)) {
          list(action['reads']).forEach((read, r) => {
            const at = `addOn.ledgers.${String(l)}.actions.${name}.reads.${String(r)}`;
            if (isDoc(read) && read['columns'] !== undefined) out.push({ word: 'ledger.readColumns', path: `${at}.columns` });
            if (isDoc(read) && typeof read['limit'] === 'number' && read['limit'] > LEDGER_READ_ROWS_EARLIER) out.push({ word: 'ledger.largeReads', path: `${at}.limit` });
          });
        }
        if (isDoc(action) && list(action['reads']).length > 6) out.push({ word: 'ledger.manyReads', path: `addOn.ledgers.${String(l)}.actions.${name}.reads` });
        if (isDoc(action) && readsDeep(list(action['reads'])) > 3) out.push({ word: 'ledger.deepReads', path: `addOn.ledgers.${String(l)}.actions.${name}.reads` });
        if (isDoc(action) && isDoc(action['inputs']) && Object.values(action['inputs']).includes('rowRef?')) out.push({ word: 'ledger.optionalRowInput', path: `addOn.ledgers.${String(l)}.actions.${name}.inputs` });
        if (isDoc(action) && action['settledFirst'] !== undefined) out.push({ word: 'ledger.settledFirst', path: `addOn.ledgers.${String(l)}.actions.${name}.settledFirst` });
        if (isDoc(action) && action['tells'] !== undefined) out.push({ word: 'ledger.tells', path: `addOn.ledgers.${String(l)}.actions.${name}.tells` });
      }
    });
  } else {
    // An app has always had the other blocks: these two it has only since the install floor.
    if (document['automations'] !== undefined) out.push({ word: 'automations', path: 'automations' });
    if (isDoc(document['sampleData']) && document['sampleData']['addOns'] !== undefined) out.push({ word: 'sampleData.addOns', path: 'sampleData.addOns' });
    if (isDoc(document['sampleData']) && isDoc(document['sampleData']['addOns'])) {
      for (const [key, section] of Object.entries(document['sampleData']['addOns'])) {
        if (isDoc(section) && section['quizKeys'] !== undefined) out.push({ word: 'sampleData.addOns.quizKeys', path: `sampleData.addOns.${key}.quizKeys` });
      }
    }
    for (const key of ['people', 'teams'] as const) {
      if (isDoc(document['sampleData']) && document['sampleData'][key] !== undefined) out.push({ word: 'sampleData.people', path: `sampleData.${key}` });
    }
    if (document['modules'] !== undefined) out.push({ word: 'app.modules', path: 'modules' });
    if (document['maps'] !== undefined) out.push({ word: 'app.maps', path: 'maps' });
    if (document['recordClasses'] !== undefined) out.push({ word: 'app.recordClasses', path: 'recordClasses' });
    // Starting rows: a release before the floor takes the block and writes none of it.
    if (document['seeds'] !== undefined) out.push({ word: 'app.seeds', path: 'seeds' });
    // A phone side: a server that does not know the side refuses the whole manifest.
    list(document['frontends']).forEach((frontend, f) => {
      if (isDoc(frontend) && frontend['side'] === 'mobile') out.push({ word: 'frontend.mobile', path: `frontends.${String(f)}.side` });
      // Where a record opens on the side: a release before the floor refuses the key.
      if (isDoc(frontend) && frontend['records'] !== undefined) out.push({ word: 'frontend.records', path: `frontends.${String(f)}.records` });
      // A side that serves every install of its app.
      if (isDoc(frontend) && frontend['instances'] !== undefined) out.push({ word: 'frontend.instances', path: `frontends.${String(f)}.instances` });
      if (isDoc(frontend) && frontend['embed'] !== undefined) out.push({ word: 'frontend.embed', path: `frontends.${String(f)}.embed` });
      if (isDoc(frontend) && frontend['offline'] !== undefined) out.push({ word: 'frontend.offline', path: `frontends.${String(f)}.offline` });
    });
    // An entry of the app's section that is not a page.
    if (document['navLinks'] !== undefined) out.push({ word: 'navLinks', path: 'navLinks' });
    // A role's grant of a page that is not one of the app's own: an add-on's page or panel.
    const ownPages = new Set(list(document['pages']).flatMap((page) => (isDoc(page) && typeof page['ref'] === 'string' ? [page['ref']] : [])));
    list(document['roles']).forEach((role, r) => {
      list(isDoc(role) ? role['permissions'] : undefined).forEach((grant, g) => {
        const ref = typeof grant === 'string' ? /^page:@([a-z][a-z0-9-]*):view$/.exec(grant)?.[1] : undefined;
        if (ref !== undefined && !ownPages.has(ref)) out.push({ word: 'roles.addOnPages', path: `roles.${String(r)}.permissions.${String(g)}` });
        if (grant === 'privacy:@:people') out.push({ word: 'roles.privacyPeople', path: `roles.${String(r)}.permissions.${String(g)}` });
        if (grant === 'payments:@:refund') out.push({ word: 'roles.paymentsRefund', path: `roles.${String(r)}.permissions.${String(g)}` });
        if (typeof grant === 'string' && /^shipping:@:(book|cancel|customs)$/.test(grant)) out.push({ word: 'roles.shippingGrants', path: `roles.${String(r)}.permissions.${String(g)}` });
        if (typeof grant === 'string' && grant.startsWith('accounts:@:')) out.push({ word: 'roles.accounts', path: `roles.${String(r)}.permissions.${String(g)}` });
        if (grant === 'people:@:manage') out.push({ word: 'roles.peopleManage', path: `roles.${String(r)}.permissions.${String(g)}` });
        if (grant === 'leave:@:report') out.push({ word: 'roles.leaveReport', path: `roles.${String(r)}.permissions.${String(g)}` });
        if (typeof grant === 'string' && /^desk:@:(assign|merge|release|macros|reports|settings)$/.test(grant)) out.push({ word: 'roles.desk', path: `roles.${String(r)}.permissions.${String(g)}` });
        if (grant === 'desk:@:intake') out.push({ word: 'roles.deskIntake', path: `roles.${String(r)}.permissions.${String(g)}` });
        if (grant === 'memberships:@:manage') out.push({ word: 'roles.membershipsManage', path: `roles.${String(r)}.permissions.${String(g)}` });
        if (grant === 'answers:@:note') out.push({ word: 'roles.answersNote', path: `roles.${String(r)}.permissions.${String(g)}` });
        if (grant === 'holds:@:enrol') out.push({ word: 'roles.holdsEnrol', path: `roles.${String(r)}.permissions.${String(g)}` });
        if (grant === LEGAL_EDIT_GRANT) out.push({ word: 'roles.legalEdit', path: `roles.${String(r)}.permissions.${String(g)}` });
        if (typeof grant === 'string' && /^texts:@:(read|reply)$/.test(grant)) out.push({ word: 'roles.texts', path: `roles.${String(r)}.permissions.${String(g)}` });
      });
    });
    // What only a file made on an Adminium carries.
    for (const block of ['reports', 'invoiceLayouts', 'scheduledReports', 'payments'] as const) {
      if (document[block] !== undefined) out.push({ word: block, path: block });
    }
    // Payables any app carries, and what a payable says beyond the payments screen's mapping.
    const local = isDoc(document['publisher']) && document['publisher']['id'] === 'local';
    const payables = isDoc(document['payments']) ? list(document['payments']['payables']) : [];
    if (isDoc(document['payments']) && document['payments']['handWays'] !== undefined) out.push({ word: 'payments.handWays', path: 'payments.handWays' });
    if (!local && payables.length > 0) out.push({ word: 'payments.appPayables', path: 'payments.payables' });
    const EXTRAS = ['shape', 'payableWhen', 'returnTo', 'receipt', 'onlyOnline', 'instantOnly', 'refunds', 'refundOn'];
    const PAYMENT_EXTRAS = ['paidAt', 'provider', 'approvalCode', 'last4', 'currency', 'refundedElsewhere', 'tip'];
    payables.forEach((payable, p) => {
      if (!isDoc(payable)) return;
      const payments = isDoc(payable['payments']) ? payable['payments'] : null;
      const status = isDoc(payable['status']) ? payable['status'] : null;
      const extra =
        EXTRAS.some((key) => payable[key] !== undefined) ||
        (isDoc(payable['currency']) && payable['currency']['setting'] !== undefined) ||
        (status !== null && (status['from'] !== undefined || status['refundedFrom'] !== undefined)) ||
        (payments !== null && payments['kind'] === 'table' && (payments['date'] === undefined || PAYMENT_EXTRAS.some((key) => payments[key] !== undefined)));
      if (extra) out.push({ word: 'payments.payableExtras', path: `payments.payables.${String(p)}` });
      if (status !== null && status['set'] !== undefined) out.push({ word: 'payments.statusSet', path: `payments.payables.${String(p)}.status.set` });
      if (payments !== null && payments['events'] !== undefined) out.push({ word: 'payments.events', path: `payments.payables.${String(p)}.payments.events` });
      if (payments !== null && (payments['country'] !== undefined || payments['fee'] !== undefined)) out.push({ word: 'payments.evidence', path: `payments.payables.${String(p)}.payments` });
      if (payments !== null && payments['receipt'] !== undefined) out.push({ word: 'payments.receipt', path: `payments.payables.${String(p)}.payments.receipt` });
      const refundOn = isDoc(payable['refundOn']) ? payable['refundOn'] : null;
      if (refundOn !== null && refundOn['amount'] !== undefined) out.push({ word: 'payments.refundOnAmount', path: `payments.payables.${String(p)}.refundOn.amount` });
      if (refundOn !== null && ((isDoc(refundOn['before']) && refundOn['before']['binds'] !== undefined) || list(refundOn['moves']).some((move) => isDoc(move) && list(move['by']).includes('staff')))) {
        out.push({ word: 'payments.refundOnStaff', path: `payments.payables.${String(p)}.refundOn` });
      }
      // A buyer withdraws from the purchase online (LEARNING_044_FLOOR).
      if (payable['recordBy'] !== undefined) out.push({ word: 'payments.recordBy', path: `payments.payables.${String(p)}.recordBy` });
      if (payable['withdraw'] !== undefined) out.push({ word: 'payments.withdraw', path: `payments.payables.${String(p)}.withdraw` });
    });
    // A row removed through a public entry of an app (an add-on's own link says `publicAccess.ownDelete`).
    list(document['publicAccess']).forEach((entry, e) => {
      if (isDoc(entry) && Array.isArray(entry['methods']) && entry['methods'].includes('DELETE')) out.push({ word: 'publicAccess.delete', path: `publicAccess.${String(e)}.methods` });
    });
    // The app's people tables.
    if (document['people'] !== undefined) out.push({ word: 'people', path: 'people' });
    list(document['people']).forEach((entry, e) => {
      list(isDoc(entry) ? entry['copies'] : undefined).forEach((copy, c) => {
        if (isDoc(copy) && copy['addOn'] !== undefined) out.push({ word: 'people.addOnCopies', path: `people.${String(e)}.copies.${String(c)}.addOn` });
        if (isDoc(copy) && copy['posting'] !== undefined) out.push({ word: 'people.copies.posting', path: `people.${String(e)}.copies.${String(c)}.posting` });
        if (isDoc(copy) && copy['holds'] === 'details') out.push({ word: 'people.copyDetails', path: `people.${String(e)}.copies.${String(c)}.holds` });
        if (isDoc(copy) && copy['from'] !== undefined) out.push({ word: 'people.addOnCopyFrom', path: `people.${String(e)}.copies.${String(c)}.from` });
        if (isDoc(copy) && copy['evenIfKept'] !== undefined) out.push({ word: 'people.copyEvenIfKept', path: `people.${String(e)}.copies.${String(c)}.evenIfKept` });
        if (isDoc(copy) && Array.isArray(copy['via'])) out.push({ word: 'people.copyThroughParents', path: `people.${String(e)}.copies.${String(c)}.via` });
      });
      if (isDoc(entry) && entry['lead'] !== undefined) out.push({ word: 'people.lead', path: `people.${String(e)}.lead` });
      if (isDoc(entry) && entry['phone'] !== undefined) out.push({ word: 'people.phone', path: `people.${String(e)}.phone` });
      if (isDoc(entry) && entry['signIn'] !== undefined) out.push({ word: 'people.signIn', path: `people.${String(e)}.signIn` });
    });
    if (document['shipping'] !== undefined) out.push({ word: 'shipping', path: 'shipping' });
    if (isDoc(document['shipping'])) {
      list(document['shipping']['orders']).forEach((order, o) => {
        if (!isDoc(order) || order['customs'] === undefined) return;
        out.push({ word: 'shipping.customs', path: `shipping.orders.${String(o)}.customs` });
        const customs = order['customs'];
        if (isDoc(customs) && isDoc(customs['lines']) && customs['lines']['unless'] !== undefined) out.push({ word: 'shipping.customs.lineUnless', path: `shipping.orders.${String(o)}.customs.lines.unless` });
        if (isDoc(customs) && customs['refunded'] !== undefined) out.push({ word: 'shipping.customs.refunded', path: `shipping.orders.${String(o)}.customs.refunded` });
      });
    }
  }

  if (list(document['publicAccess']).length > PUBLIC_ENTRIES_EARLIER_MAX) out.push({ word: 'publicAccess.many', path: 'publicAccess' });
  // An agreement on a text's length, on an entry or on its child rows (two levels).
  list(document['publicAccess']).forEach((entry, e) => {
    if (isDoc(entry) && entry['pay'] !== undefined) out.push({ word: 'publicAccess.pay', path: `publicAccess.${String(e)}.pay` });
    if (isDoc(entry) && isDoc(entry['consent']) && entry['consent']['means'] !== undefined) out.push({ word: 'publicAccess.consent.no', path: `publicAccess.${String(e)}.consent.means` });
    if (isDoc(entry) && isDoc(entry['consent']) && entry['consent']['confirm'] !== undefined) out.push({ word: 'publicAccess.consent.confirm', path: `publicAccess.${String(e)}.consent.confirm` });
    if (isDoc(entry) && isDoc(entry['identity']) && entry['identity']['staff'] === true) out.push({ word: 'publicAccess.identity.staff', path: `publicAccess.${String(e)}.identity.staff` });
    if (isDoc(entry) && entry['textConsent'] !== undefined) out.push({ word: 'publicAccess.textConsent', path: `publicAccess.${String(e)}.textConsent` });
    if (isDoc(entry) && entry['requirePayments'] !== undefined) out.push({ word: 'publicAccess.requirePayments', path: `publicAccess.${String(e)}.requirePayments` });
    if (isDoc(entry) && entry['holds'] !== undefined) out.push({ word: 'publicAccess.holds', path: `publicAccess.${String(e)}.holds` });
    if (isDoc(entry) && entry['guardians'] !== undefined) out.push({ word: 'publicAccess.guardians', path: `publicAccess.${String(e)}.guardians` });
    if (isDoc(entry) && entry['guardian'] !== undefined) out.push({ word: 'publicAccess.guardian', path: `publicAccess.${String(e)}.guardian` });
    if (isDoc(entry) && entry['seats'] !== undefined) out.push({ word: 'publicAccess.seats', path: `publicAccess.${String(e)}.seats` });
    if (isDoc(entry) && entry['calendar'] !== undefined) out.push({ word: 'publicAccess.calendar', path: `publicAccess.${String(e)}.calendar` });
    if (isDoc(entry) && entry['book'] !== undefined) out.push({ word: 'publicAccess.book', path: `publicAccess.${String(e)}.book` });
    if (isDoc(entry) && entry['sessionCode'] !== undefined) out.push({ word: 'publicAccess.sessionCode', path: `publicAccess.${String(e)}.sessionCode` });
    if (isDoc(entry) && isDoc(entry['holds'])) holdsWords(entry['holds'], entry, `publicAccess.${String(e)}`, out);
    list(isDoc(entry) ? entry['filters'] : undefined).forEach((filter, f) => {
      if (isDoc(filter) && (filter['op'] === 'not-after-now' || filter['op'] === 'not-before-now')) out.push({ word: 'publicAccess.filters.released', path: `publicAccess.${String(e)}.filters.${String(f)}` });
    });
    // A choice in the settings row that must hold one of some values.
    list(isDoc(entry) ? entry['requireSetting'] : undefined).forEach((setting, r) => {
      if (isDoc(setting) && setting['in'] !== undefined) out.push({ word: 'publicAccess.requireSettingIn', path: `publicAccess.${String(e)}.requireSetting.${String(r)}.in` });
    });
    const lengths = (holder: unknown, at: string): void => {
      if (!isDoc(holder)) return;
      list(holder['agrees']).forEach((agree, a) => {
        if (isDoc(agree) && agree['length'] !== undefined) out.push({ word: 'agrees.length', path: `${at}.agrees.${String(a)}.length` });
      });
      for (const [name, child] of Object.entries(isDoc(holder['children']) ? holder['children'] : {})) lengths(child, `${at}.children.${name}`);
    };
    lengths(entry, `publicAccess.${String(e)}`);
  });

  const named = (one: unknown): one is Record<string, unknown> & { ref: string } => isDoc(one) && typeof one['ref'] === 'string';
  const followTables = list(schema['tables']).filter(named).map((one): FollowTable => ({ ref: one.ref, columns: list(one['columns']).filter(named) }));
  list(schema['tables']).forEach((table, t) => {
    if (!isDoc(table)) return;
    const at = `requiredSchema.tables.${String(t)}`;
    if (table['indexes'] !== undefined) out.push({ word: 'table.indexes', path: `${at}.indexes` });
    if (table['postings'] !== undefined) out.push({ word: 'table.postings', path: `${at}.postings` });
    list(table['postings']).forEach((posting, p) => {
      if (isDoc(posting) && posting['onChange'] !== undefined) out.push({ word: 'posting.onChange', path: `${at}.postings.${String(p)}.onChange` });
      if (isDoc(posting) && posting['hears'] !== undefined) out.push({ word: 'posting.hears', path: `${at}.postings.${String(p)}.hears` });
      if (isDoc(posting) && isDoc(posting['reverse']) && posting['reverse']['map'] !== undefined) out.push({ word: 'posting.reverse.map', path: `${at}.postings.${String(p)}.reverse.map` });
    });
    if (table['adjust'] !== undefined) out.push({ word: 'table.adjust', path: `${at}.adjust` });
    if (isDoc(table['adjust'])) {
      list(table['adjust']['lines']).forEach((part, p) => {
        if (!isDoc(part)) return;
        // A part is a child table's lines, or the row itself.
        const of = typeof part['table'] === 'string' ? list(schema['tables']).find((one) => isDoc(one) && one['ref'] === part['table']) : table;
        const links = new Set(list(isDoc(of) ? of['columns'] : undefined).flatMap((column) => (isDoc(column) && (column['type'] === 'fk' || (isDoc(column['rules']) && column['rules']['addOnLink'] !== undefined)) ? [column['ref']] : [])));
        list(part['what']).forEach((what, w) => {
          if (isDoc(what) && what['as'] === 'tag' && links.has(what['column'])) out.push({ word: 'adjust.what.link-tag', path: `${at}.adjust.lines.${String(p)}.what.${String(w)}` });
        });
      });
    }
    if (table['check'] !== undefined) out.push({ word: 'table.check', path: `${at}.check` });
    if (table['review'] !== undefined) out.push({ word: 'table.review', path: `${at}.review` });
    if (table['quiz'] !== undefined) out.push({ word: 'table.quiz', path: `${at}.quiz` });
    if (isDoc(table['review']) && table['review']['proved'] !== undefined) out.push({ word: 'table.review.proved', path: `${at}.review.proved` });
    if (isDoc(table['review']) && table['review']['publish'] !== undefined) out.push({ word: 'table.review.publish', path: `${at}.review.publish` });
    if (isDoc(table['booking'])) {
      const booking = table['booking'];
      for (const [name, word] of [['buffer', 'table.booking.buffer'], ['busy', 'table.booking.busy'], ['anyone', 'table.booking.anyone'], ['windowFor', 'table.booking.windowFor'], ['sync', 'table.booking.sync'], ['placedFrom', 'table.booking.placedFrom']] as const) {
        if (booking[name] !== undefined) out.push({ word, path: `${at}.booking.${name}` });
      }
      if (isDoc(booking['hours']) && isDoc(booking['hours']['own']) && booking['hours']['own']['within'] !== undefined) out.push({ word: 'table.booking.hours.within', path: `${at}.booking.hours.own.within` });
    }
    if (isDoc(table['booking']) && table['booking']['calendar'] !== undefined) out.push({ word: 'table.booking.calendar', path: `${at}.booking.calendar` });
    if (table['belongs'] !== undefined) out.push({ word: 'table.belongs', path: `${at}.belongs` });
    list(table['belongs']).forEach((way, w) => {
      if (isDoc(way) && isDoc(way['through']) && way['through']['while'] !== undefined) out.push({ word: 'listing.while', path: `${at}.belongs.${String(w)}.through.while` });
      if (isDoc(way) && isDoc(way['through']) && way['through']['near'] !== undefined) out.push({ word: 'belongs.near', path: `${at}.belongs.${String(w)}.through.near` });
      if (isDoc(way) && way['standIn'] !== undefined) out.push({ word: 'belongs.standIn', path: `${at}.belongs.${String(w)}.standIn` });
      if (isDoc(way) && way['identity'] !== undefined) out.push({ word: 'belongs.identity', path: `${at}.belongs.${String(w)}.identity` });
    });
    if (table['private'] !== undefined) out.push({ word: 'table.private', path: `${at}.private` });
    if (table['access'] !== undefined) out.push({ word: 'table.access', path: `${at}.access` });
    if (table['history'] !== undefined) out.push({ word: 'table.history', path: `${at}.history` });
    if (table['readLog'] !== undefined) out.push({ word: 'table.readLog', path: `${at}.readLog` });
    if (table['fromTemplate'] !== undefined) out.push({ word: 'table.fromTemplate', path: `${at}.fromTemplate` });
    if (Array.isArray(table['fromTemplate'])) out.push({ word: 'table.fromTemplate.lists', path: `${at}.fromTemplate` });
    if (table['expiryNotice'] !== undefined) out.push({ word: 'table.expiryNotice', path: `${at}.expiryNotice` });
    list(table['belongs']).forEach((way, w) => {
      if (!isDoc(way) || typeof way['column'] !== 'string' || way['person'] === undefined) return;
      const link = list(table['columns']).find((column) => isDoc(column) && column['ref'] === way['column']);
      const target = isDoc(link) ? link['references'] : undefined;
      const parent = list(schema['tables']).find((other) => isDoc(other) && other['ref'] === target);
      if (isDoc(parent) && parent['private'] !== undefined) out.push({ word: 'belongs.throughPrivate', path: `${at}.belongs.${String(w)}.person` });
    });
    if (table['builtOn'] !== undefined && isDoc(table['states']) && table['states']['create'] !== undefined) out.push({ word: 'shape.create', path: `${at}.states.create` });
    if (table['connectedAccounts'] !== undefined) out.push({ word: 'table.connectedAccounts', path: `${at}.connectedAccounts` });
    if (table['appGrants'] !== undefined) out.push({ word: 'table.appGrants', path: `${at}.appGrants` });
    if (isDoc(table['appGrants']) && table['appGrants']['appColumn'] !== undefined) out.push({ word: 'appGrants.appColumn', path: `${at}.appGrants.appColumn` });
    if (isDoc(table['appGrants'])) {
      const actions = list(table['appGrants']['actions']);
      // A table a ledger's code writes, by the add-on's own ledgers.
      const byLedger = addOn && isDoc(document['addOn']) && list(document['addOn']['ledgers']).some((ledger) => isDoc(ledger) && isDoc(ledger['writes']) && Object.prototype.hasOwnProperty.call(ledger['writes'], table['ref'] as string));
      if (actions.includes('read_pii') || actions.includes('delete') || (byLedger && (actions.includes('create') || actions.includes('update')))) out.push({ word: 'appGrants.more', path: `${at}.appGrants.actions` });
    }
    if (table['book'] !== undefined) out.push({ word: 'table.book', path: `${at}.book` });
    if (isDoc(table['book']) && isDoc(table['book']['spot']) && table['book']['spot']['usable'] !== undefined) out.push({ word: 'table.book.usable', path: `${at}.book.spot.usable` });
    if (table['occupies'] !== undefined) out.push({ word: 'table.occupies', path: `${at}.occupies` });
    if (isDoc(table['occupies']) && Array.isArray(table['occupies']['resource'])) out.push({ word: 'table.occupies.two', path: `${at}.occupies.resource` });
    if (table['timetable'] !== undefined) out.push({ word: 'table.timetable', path: `${at}.timetable` });
    if (table['special'] !== undefined) out.push({ word: 'table.special', path: `${at}.special` });
    if (table['leave'] !== undefined) out.push({ word: 'table.leave', path: `${at}.leave` });
    if (isDoc(table['leave']) && table['leave']['absenceByTeam'] !== undefined) out.push({ word: 'table.leave.absenceByTeam', path: `${at}.leave.absenceByTeam` });
    if (table['desk'] !== undefined) out.push({ word: 'table.desk', path: `${at}.desk` });
    if (table['removal'] !== undefined) out.push({ word: 'table.removal', path: `${at}.removal` });
    if (table['keep'] !== undefined) out.push({ word: 'table.keep', path: `${at}.keep` });
    if (isDoc(table['keep']) && table['keep']['law'] === 'working-time') out.push({ word: 'table.keep.workingTime', path: `${at}.keep.law` });
    if (table['expire'] !== undefined) out.push({ word: 'table.expire', path: `${at}.expire` });
    if (table['holders'] !== undefined) out.push({ word: 'table.holders', path: `${at}.holders` });
    if (isDoc(table['holders'])) {
      list(table['holders']['people']).forEach((one, p) => {
        if (isDoc(one) && one['phone'] !== undefined) out.push({ word: 'holders.phone', path: `${at}.holders.people.${String(p)}.phone` });
      });
    }
    if (isDoc(table['states']) && table['states']['actions'] !== undefined) out.push({ word: 'states.actions', path: `${at}.states.actions` });
    list(isDoc(table['states']) ? table['states']['actions'] : undefined).forEach((action, a) => {
      if (isDoc(action) && action['handOver'] !== undefined) out.push({ word: 'states.handOver', path: `${at}.states.actions.${String(a)}.handOver` });
      if (isDoc(action) && action['carries'] !== undefined) out.push({ word: 'states.carries', path: `${at}.states.actions.${String(a)}.carries` });
    });
    if (isDoc(table['states'])) {
      for (const [from, moves] of Object.entries(isDoc(table['states']['moves']) ? table['states']['moves'] : {})) {
        list(moves).forEach((move, m) => {
          if (isDoc(move) && move['planned'] === true) out.push({ word: 'states.planned', path: `${at}.states.moves.${from}.${String(m)}.planned` });
          if (isDoc(move) && isDoc(move['requires']) && move['requires']['notPast'] !== undefined) out.push({ word: 'states.notPast', path: `${at}.states.moves.${from}.${String(m)}.requires.notPast` });
          const time = isDoc(move) && isDoc(move['requires']) && isDoc(move['requires']['time']) ? move['requires']['time'] : {};
          for (const bound of ['after', 'before']) if (isDoc(time[bound]) && time[bound]['latest'] !== undefined) out.push({ word: 'states.latest', path: `${at}.states.moves.${from}.${String(m)}.requires.time.${bound}.latest` });
          if (isDoc(move) && isDoc(move['requires']) && move['requires']['noPaymentInFlight'] !== undefined) out.push({ word: 'states.noPaymentInFlight', path: `${at}.states.moves.${from}.${String(m)}.requires.noPaymentInFlight` });
        });
      }
      for (const [child, rule] of Object.entries(isDoc(table['states']['children']) ? table['states']['children'] : {})) {
        if (isDoc(rule) && rule['moveOnCreate'] !== undefined) out.push({ word: 'states.moveOnCreate', path: `${at}.states.children.${child}.moveOnCreate` });
      }
      if (table['states']['supersedes'] !== undefined) out.push({ word: 'states.supersedes', path: `${at}.states.supersedes` });
      list(table['states']['effects']).forEach((effect, e) => {
        for (const form of ['exchange', 'hand'] as const) if (isDoc(effect) && effect[form] !== undefined) out.push({ word: `states.${form}`, path: `${at}.states.effects.${String(e)}.${form}` });
      });
      if (table['states']['starts'] !== undefined) out.push({ word: 'states.starts', path: `${at}.states.starts` });
      list(table['states']['timed']).forEach((rule, r) => {
        if (isDoc(rule) && rule['waitsForPayment'] !== undefined) out.push({ word: 'states.waitsForPayment', path: `${at}.states.timed.${String(r)}.waitsForPayment` });
      });
    }
    const own = followTables.find((one) => one.ref === table['ref']);
    const followed = own === undefined ? [] : followedTotals(followTables, own);
    list(table['columns']).forEach((column, c) => {
      const rules = isDoc(column) && isDoc(column['rules']) ? column['rules'] : null;
      if (rules === null) return;
      const here = `${at}.columns.${String(c)}.rules`;
      if (rules['addOnLink'] !== undefined) out.push({ word: 'column.addOnLink', path: `${here}.addOnLink` });
      // A link filled from the settings row when nobody chooses one.
      if (rules['addOnLink'] !== undefined && rules['default'] !== undefined) out.push({ word: 'column.addOnLink.default', path: `${here}.default` });
      if (rules['tableRef'] !== undefined) out.push({ word: 'column.tableRef', path: `${here}.tableRef` });
      if (rules['legalVersion'] !== undefined) out.push({ word: 'column.legalVersion', path: `${here}.legalVersion` });
      if (rules['staff'] !== undefined) out.push({ word: 'column.staff', path: `${here}.staff` });
      if (rules['mentions'] !== undefined) out.push({ word: 'column.mentions', path: `${here}.mentions` });
      if (rules['place'] !== undefined) out.push({ word: 'column.place', path: `${here}.place` });
      if (rules['area'] !== undefined) out.push({ word: 'column.area', path: `${here}.area` });
      if (rules['linkable'] !== undefined) out.push({ word: 'column.linkable', path: `${here}.linkable` });
      if (isDoc(rules['linkable']) && rules['linkable']['same'] !== undefined) out.push({ word: 'linkable.same', path: `${here}.linkable.same` });
      if (rules['file'] !== undefined) out.push({ word: 'column.file', path: `${here}.file` });
      const file = isDoc(rules['file']) ? rules['file'] : null;
      if (file !== null && file['upload'] !== undefined) out.push({ word: 'file.upload', path: `${here}.file.upload` });
      if (file !== null && list(file['accept']).includes('tiff')) out.push({ word: 'file.tiff', path: `${here}.file.accept` });
      if (file !== null && typeof file['maxBytes'] === 'number' && file['maxBytes'] > FILE_COLUMN_EARLIER_MAX_BYTES) out.push({ word: 'file.large', path: `${here}.file.maxBytes` });
      if (isDoc(rules['file']) && list(rules['file']['accept']).some((kind) => typeof kind === 'string' && ASSET_KINDS.has(kind))) out.push({ word: 'file.assetKinds', path: `${here}.file.accept` });
      if (file !== null && list(file['accept']).some((kind) => typeof kind === 'string' && MEDIA_KINDS.has(kind))) out.push({ word: 'file.mediaKinds', path: `${here}.file.accept` });
      if (file !== null && typeof file['maxBytes'] === 'number' && file['maxBytes'] > FILE_COLUMN_EARLIER_MEDIA_BYTES) out.push({ word: 'file.mediaLarge', path: `${here}.file.maxBytes` });
      if (file !== null && isDoc(file['upload']) && list(file['upload']['kinds']).some((kind) => typeof kind === 'string' && GUEST_LATER_KINDS.has(kind))) out.push({ word: 'file.guestKinds', path: `${here}.file.upload.kinds` });
      if (rules['changes'] !== undefined) out.push({ word: 'column.changes', path: `${here}.changes` });
      if (rules['history'] !== undefined) out.push({ word: 'column.history', path: `${here}.history` });
      for (const key of ['announce', 'plainText', 'customerKey', 'codeLast4'] as const) {
        if (rules[key] !== undefined) out.push({ word: `column.${key}`, path: `${here}.${key}` });
      }
      // Whether a staff member has a second factor, kept by Adminium (LEARNING_044_FLOOR).
      if (isDoc(rules['validation']) && rules['validation']['not'] !== undefined) out.push({ word: 'column.validation.not', path: `${here}.validation.not` });
      if (rules['ledgerOnly'] !== undefined) out.push({ word: 'column.ledgerOnly', path: `${here}.ledgerOnly` });
      if (rules['secondFactor'] !== undefined) out.push({ word: 'column.secondFactor', path: `${here}.secondFactor` });
      if (isDoc(rules['code']) && rules['code']['givenByLedger'] !== undefined) out.push({ word: 'code.givenByLedger', path: `${here}.code.givenByLedger` });
      if (isDoc(rules['lookup']) && rules['lookup']['held'] !== undefined) out.push({ word: 'lookup.held', path: `${here}.lookup.held` });
      if (isDoc(rules['rollup']) && rules['rollup']['capUnless'] !== undefined) out.push({ word: 'rollup.capUnless', path: `${here}.rollup.capUnless` });
      if (isDoc(rules['sequence']) && rules['sequence']['sample'] !== undefined) out.push({ word: 'sequence.sample', path: `${here}.sequence.sample` });
      if (isDoc(rules['rollup']) && rules['rollup']['latest'] !== undefined) out.push({ word: 'rollup.latest', path: `${here}.rollup.latest` });
      // A total between two of its row's dates (plan 92 LA56, LEARNING_041_FLOOR).
      if (isDoc(rules['rollup']) && rules['rollup']['percentBy'] !== undefined) out.push({ word: 'rollup.percentBy', path: `${here}.rollup.percentBy` });
      if (isDoc(rules['rollup']) && rules['rollup']['within'] !== undefined) out.push({ word: 'rollup.within', path: `${here}.rollup.within` });
      if (isDoc(rules['lookup']) && isDoc(rules['lookup']['table'])) out.push({ word: 'column.addOnLink', path: `${here}.lookup.table` });
      // A bound on a column that is no date, or a span of days: only dates were kept within dates before.
      const type = isDoc(column) ? column['type'] : undefined;
      for (const side of ['notBefore', 'notAfter'] as const) {
        const bound = rules[side];
        if (bound === 'now') out.push({ word: 'bounds.now', path: `${here}.${side}` });
        else if (bound !== undefined && ((type !== 'date' && type !== 'timestamptz') || (isDoc(bound) && bound['days'] !== undefined))) out.push({ word: 'bounds.other', path: `${here}.${side}` });
      }
      if (isDoc(rules['stamp']) && rules['stamp']['strict'] !== undefined) out.push({ word: 'stamp.strict', path: `${here}.stamp.strict` });
      if (isDoc(rules['stamp']) && rules['stamp']['notEarlier'] !== undefined) out.push({ word: 'stamp.notEarlier', path: `${here}.stamp.notEarlier` });
      if (rules['band'] !== undefined) out.push({ word: 'column.band', path: `${here}.band` });
      if (list(rules['changes']).some((guard) => isDoc(guard) && guard['notLoop'] !== undefined)) out.push({ word: 'changes.notLoop', path: `${here}.changes` });
      if (isDoc(rules['copy']) && rules['copy']['clearsWithLink'] !== undefined) out.push({ word: 'copy.clearsWithLink', path: `${here}.copy.clearsWithLink` });
      const total = followed.find((one) => isDoc(column) && one.column === column['ref']);
      if (total !== undefined) out.push({ word: 'copy.followsTotal', path: `${here}.copy.follow` });
      if (isDoc(rules['stamp']) && rules['stamp']['follows'] !== undefined) out.push({ word: 'stamp.follows', path: `${here}.stamp.follows` });
      if (isDoc(rules['stamp']) && isDoc(rules['stamp']['set']) && rules['stamp']['set']['addWorkingDays'] !== undefined) {
        out.push({ word: 'stamp.addWorkingDays', path: `${here}.stamp.set.addWorkingDays` });
      }
      if (isDoc(rules['stamp']) && isDoc(rules['stamp']['set']) && rules['stamp']['set']['proved'] !== undefined) out.push({ word: 'stamp.proved', path: `${here}.stamp.set.proved` });
      if (rules['formula'] !== undefined && roundsUpOrDown(rules['formula'])) out.push({ word: 'formula.ceilFloor', path: `${here}.formula` });
      if (rules['stamp'] !== undefined && rules['requiredWhen'] !== undefined) out.push({ word: 'requiredWhen.stamp', path: `${here}.requiredWhen` });
    });
  });

  if (document['points'] !== undefined) out.push({ word: 'points', path: 'points' });
  if (document['legal'] !== undefined) out.push({ word: 'legal', path: 'legal' });
  if (isDoc(document['legal']) && document['legal']['import'] !== undefined) out.push({ word: 'legal.import', path: 'legal.import' });
  if (isDoc(document['legal'])) {
    const legal = document['legal'];
    const named = [...list(legal['kinds']), ...list(legal['whenEu'])].includes('accessibility');
    const imported = isDoc(legal['import']) && [legal['import']['settings'], legal['import']['versions']].some((from) => isDoc(from) && isDoc(from['columns']) && from['columns']['accessibility'] !== undefined);
    if (named || imported) out.push({ word: 'legal.accessibility', path: 'legal.kinds' });
    if (isDoc(legal['identity']) && (legal['identity']['taxNumber'] !== undefined || legal['identity']['vatId'] !== undefined)) out.push({ word: 'legal.identity.numbers', path: 'legal.identity' });
  }
  if (document['staffAccounts'] !== undefined) out.push({ word: 'staffAccounts', path: 'staffAccounts' });
  if (document['personImport'] !== undefined) out.push({ word: 'personImport', path: 'personImport' });
  list(document['roles']).forEach((role, r) => {
    if (!isDoc(role)) return;
    if (role['invitedByApp'] !== undefined) out.push({ word: 'roles.invitedByApp', path: `roles.${String(r)}.invitedByApp` });
    if (role['followsFrom'] !== undefined) out.push({ word: 'roles.followsFrom', path: `roles.${String(r)}.followsFrom` });
    if (role['tables'] !== undefined) out.push({ word: 'roles.tables', path: `roles.${String(r)}.tables` });
    if (role['names'] !== undefined) out.push({ word: 'roles.names', path: `roles.${String(r)}.names` });
    // An update that reaches a row only while one of its columns holds some value.
    for (const [ref, limit] of Object.entries(isDoc(role['limits']) ? role['limits'] : {})) {
      if (isDoc(limit) && limit['writableFrom'] !== undefined) out.push({ word: 'roles.writableFrom', path: `roles.${String(r)}.limits.${ref}.writableFrom` });
      // A read, an update or a delete that reaches only some rows.
      if (isDoc(limit) && limit['rows'] !== undefined) out.push({ word: 'roles.rows', path: `roles.${String(r)}.limits.${ref}.rows` });
      for (const [action, reach] of Object.entries(isDoc(limit) && isDoc(limit['rows']) ? limit['rows'] : {})) {
        if (Array.isArray(reach)) out.push({ word: 'rows.several', path: `roles.${String(r)}.limits.${ref}.rows.${action}` });
        if ((Array.isArray(reach) ? reach : [reach]).some((one) => isDoc(one) && one['notBy'] !== undefined)) out.push({ word: 'rows.notBy', path: `roles.${String(r)}.limits.${ref}.rows.${action}` });
        if ((Array.isArray(reach) ? reach : [reach]).some((one) => isDoc(one) && one['via'] !== undefined)) out.push({ word: 'rows.via', path: `roles.${String(r)}.limits.${ref}.rows.${action}` });
        if ((Array.isArray(reach) ? reach : [reach]).some((one) => isDoc(one) && one['notThrough'] !== undefined)) out.push({ word: 'rows.notThrough', path: `roles.${String(r)}.limits.${ref}.rows.${action}` });
        if ((Array.isArray(reach) ? reach : [reach]).some((one) => isDoc(one) && one['listedWhile'] !== undefined)) out.push({ word: 'rows.listedWhile', path: `roles.${String(r)}.limits.${ref}.rows.${action}` });
      }
    }
    if (list(role['tables']).length > 12) out.push({ word: 'roles.addOnActions', path: `roles.${String(r)}.tables` });
    list(role['tables']).forEach((grant, g) => {
      if (isDoc(grant) && (list(grant['actions']).includes('read_pii') || list(grant['actions']).includes('delete'))) out.push({ word: 'roles.addOnActions', path: `roles.${String(r)}.tables.${String(g)}.actions` });
      if (isDoc(grant) && list(grant['actions']).includes('history')) out.push({ word: 'roles.history', path: `roles.${String(r)}.tables.${String(g)}.actions` });
      if (isDoc(grant) && isDoc(grant['limit']) && grant['limit']['writableFrom'] !== undefined) {
        out.push({ word: 'roles.writableFrom', path: `roles.${String(r)}.tables.${String(g)}.limit.writableFrom` });
      }
      if (isDoc(grant) && isDoc(grant['limit']) && grant['limit']['rows'] !== undefined) {
        out.push({ word: 'roles.rows', path: `roles.${String(r)}.tables.${String(g)}.limit.rows` });
        for (const [action, reach] of Object.entries(isDoc(grant['limit']['rows']) ? grant['limit']['rows'] : {})) {
          if (Array.isArray(reach)) out.push({ word: 'rows.several', path: `roles.${String(r)}.tables.${String(g)}.limit.rows.${action}` });
          if ((Array.isArray(reach) ? reach : [reach]).some((one) => isDoc(one) && one['notBy'] !== undefined)) out.push({ word: 'rows.notBy', path: `roles.${String(r)}.tables.${String(g)}.limit.rows.${action}` });
          if ((Array.isArray(reach) ? reach : [reach]).some((one) => isDoc(one) && one['via'] !== undefined)) out.push({ word: 'rows.via', path: `roles.${String(r)}.tables.${String(g)}.limit.rows.${action}` });
          if ((Array.isArray(reach) ? reach : [reach]).some((one) => isDoc(one) && one['notThrough'] !== undefined)) out.push({ word: 'rows.notThrough', path: `roles.${String(r)}.tables.${String(g)}.limit.rows.${action}` });
          if ((Array.isArray(reach) ? reach : [reach]).some((one) => isDoc(one) && one['host'] !== undefined)) out.push({ word: 'rows.host', path: `roles.${String(r)}.tables.${String(g)}.limit.rows.${action}` });
        }
      }
    });
  });
  // The fields a dashboard's tables are described with: on a column, on a link, on a table.
  if (document['provenance'] !== undefined) out.push({ word: 'app.provenance', path: 'provenance' });
  if (document['icon'] !== undefined) out.push({ word: 'app.icon', path: 'icon' });
  if (document['remix'] !== undefined) out.push({ word: 'app.remix', path: 'remix' });
  if (isDoc(document['apps']) && document['apps']['requires'] !== undefined) out.push({ word: 'apps.requires', path: 'apps.requires' });
  if (document['instance'] !== undefined) out.push({ word: 'instance', path: 'instance' });
  if (isDoc(document['instance'])) {
    list(document['instance']['systemEmails']).forEach((email, e) => {
      if (isDoc(email) && email['key'] === 'text-marketing-confirm') out.push({ word: 'instance.textMarketingConfirm', path: `instance.systemEmails.${String(e)}.key` });
    });
  }
  list(schema['tables']).forEach((table, t) => {
    if (!isDoc(table)) return;
    const at = `requiredSchema.tables.${String(t)}`;
    for (const key of ['exclude', 'existingCustomers', 'switchedOff', 'name', 'schema'] as const) {
      if (table[key] !== undefined) out.push({ word: `table.${key}`, path: `${at}.${key}` });
    }
    list(table['columns']).forEach((column, c) => {
      if (!isDoc(column)) return;
      const here = `${at}.columns.${String(c)}`;
      if (column['type'] === 'time') out.push({ word: 'column.time', path: `${here}.type` });
      if (typeof column['ref'] === 'string' && !/^[a-z][a-z0-9_]*$/.test(column['ref'])) out.push({ word: 'column.name', path: `${here}.ref` });
      for (const key of ['precision', 'hidden', 'yesNo'] as const) {
        if (column[key] !== undefined) out.push({ word: `column.${key}`, path: `${here}.${key}` });
      }
      const relation = isDoc(column['relation']) ? column['relation'] : {};
      if (relation['label'] !== undefined) out.push({ word: 'relation.label', path: `${here}.relation.label` });
      if (relation['remove'] !== undefined) out.push({ word: 'relation.remove', path: `${here}.relation.remove` });
      if (relation['constraint'] !== undefined) out.push({ word: 'relation.noConstraint', path: `${here}.relation.constraint` });
    });
  });
  for (const [name, optionList] of Object.entries(isDoc(document['optionLists']) ? document['optionLists'] : {})) {
    list(isDoc(optionList) ? optionList['values'] : undefined).forEach((value, v) => {
      if (isDoc(value) && value['description'] !== undefined) out.push({ word: 'optionList.description', path: `optionLists.${name}.values.${String(v)}.description` });
    });
  }
  list(document['emailTemplates']).forEach((template, t) => {
    if (isDoc(template) && template['calendar'] !== undefined) out.push({ word: 'emailTemplate.calendar', path: `emailTemplates.${String(t)}.calendar` });
    if (isDoc(template) && template['mustCarry'] !== undefined) out.push({ word: 'emailTemplates.mustCarry', path: `emailTemplates.${String(t)}.mustCarry` });
    for (const key of ['kind', 'category', 'brand', 'attachments'] as const) {
      if (isDoc(template) && template[key] !== undefined) out.push({ word: `email.${key}`, path: `emailTemplates.${String(t)}.${key}` });
    }
  });
  // A dashboard's second toolbar link, a ranking's named pair, a record page's tab words, a list's bulk action, a board's columns.
  list(document['pages']).forEach((page, p) => {
    if (isDoc(page) && page['envelope'] !== undefined) out.push({ word: 'page.envelope', path: `pages.${String(p)}.envelope` });
    if (isDoc(page) && page['views'] !== undefined) out.push({ word: 'page.views', path: `pages.${String(p)}.views` });
    const config = isDoc(page) && isDoc(page['config']) ? page['config'] : {};
    const here = `pages.${String(p)}.config`;
    // A page kept off the sidebar.
    if (isDoc(page) && isDoc(page['nav']) && page['nav']['offRail'] !== undefined) out.push({ word: 'nav.offRail', path: `pages.${String(p)}.nav.offRail` });
    const toolbar = isDoc(config['layout']) && isDoc(config['layout']['toolbar']) ? config['layout']['toolbar'] : {};
    if (toolbar['links'] !== undefined) out.push({ word: 'toolbar.links', path: `${here}.layout.toolbar.links` });
    if (config['tabs'] !== undefined) out.push({ word: 'config.tabs', path: `${here}.tabs` });
    if (config['bulk'] !== undefined) out.push({ word: 'config.bulk', path: `${here}.bulk` });
    if (config['columns'] !== undefined) out.push({ word: 'config.columns', path: `${here}.columns` });
    if (config['board'] !== undefined) out.push({ word: 'config.board', path: `${here}.board` });
    // A reference picker narrowed by another field of its form.
    const form = isDoc(config['form']) ? config['form'] : {};
    list(form['sections']).forEach((section, si) => {
      list(isDoc(section) ? section['fields'] : undefined).forEach((field, fi) => {
        if (isDoc(field) && isDoc(field['reference']) && field['reference']['scope'] !== undefined) {
          out.push({ word: 'form.referenceScope', path: `${here}.form.sections.${String(si)}.fields.${String(fi)}.reference.scope` });
        }
        if (isDoc(field) && isDoc(field['help'])) out.push({ word: 'form.helpByLocale', path: `${here}.form.sections.${String(si)}.fields.${String(fi)}.help` });
        if (isDoc(field) && field['showWhen'] !== undefined) out.push({ word: 'form.showWhen', path: `${here}.form.sections.${String(si)}.fields.${String(fi)}.showWhen` });
      });
    });
    const board = isDoc(config['board']) ? config['board'] : {};
    const boardCard = isDoc(board['card']) ? board['card'] : {};
    if (board['toolbar'] !== undefined) out.push({ word: 'board.toolbar', path: `${here}.board.toolbar` });
    if (boardCard['secondAmount'] !== undefined) out.push({ word: 'board.secondAmount', path: `${here}.board.card.secondAmount` });
    if (isDoc(boardCard['daysSince']) && (boardCard['daysSince']['label'] !== undefined || boardCard['daysSince']['labels'] !== undefined)) out.push({ word: 'board.daysLabel', path: `${here}.board.card.daysSince.label` });
    // A link to one screen of the app's staff side (`@staff/approvals`): on the toolbar, or a card's.
    const staffPath = (href: unknown): boolean => typeof href === 'string' && href.startsWith('@staff/');
    if (staffPath(isDoc(toolbar['link']) ? toolbar['link']['href'] : undefined)) out.push({ word: 'link.staffPath', path: `${here}.layout.toolbar.link.href` });
    list(toolbar['links']).forEach((link, l) => {
      if (isDoc(link) && staffPath(link['href'])) out.push({ word: 'link.staffPath', path: `${here}.layout.toolbar.links.${String(l)}.href` });
    });
    list(isDoc(config['layout']) ? config['layout']['items'] : undefined).forEach((item, i) => {
      if (!isDoc(item)) return;
      const at = `${here}.layout.items.${String(i)}`;
      if (item['module'] !== undefined) out.push({ word: 'card.module', path: `${at}.module` });
      const card = isDoc(item['config']) ? item['config'] : {};
      if (staffPath(card['href'])) out.push({ word: 'link.staffPath', path: `${at}.config.href` });
      list(card['columns']).forEach((column, c) => {
        if (isDoc(column) && column['labels'] !== undefined) out.push({ word: 'card.columnLabels', path: `${at}.config.columns.${String(c)}.labels` });
      });
    });
  });
  // An email block sent only with, or without, a variable; an add-on's links into its app; rows found by a table-and-row pair.
  const outbox = isDoc(document['outbox']) ? document['outbox'] : {};
  if (isDoc(outbox['columns']) && outbox['columns']['relayAcceptedAt'] !== undefined) out.push({ word: 'outbox.relayAcceptedAt', path: 'outbox.columns.relayAcceptedAt' });
  if (isDoc(outbox['pages']) && outbox['pages']['app'] !== undefined) out.push({ word: 'outbox.pages.app', path: 'outbox.pages.app' });
  if (outbox['classes'] !== undefined) out.push({ word: 'outbox.classes', path: 'outbox.classes' });
  if (outbox['purposes'] !== undefined) out.push({ word: 'outbox.purposes', path: 'outbox.purposes' });
  if (outbox['surveyLinks'] !== undefined) out.push({ word: 'outbox.surveyLinks', path: 'outbox.surveyLinks' });
  if (outbox['reviewLinks'] !== undefined) out.push({ word: 'outbox.reviewLinks', path: 'outbox.reviewLinks' });
  if (document['textTemplates'] !== undefined) out.push({ word: 'textTemplates', path: 'textTemplates' });
  if (document['textReplies'] !== undefined) out.push({ word: 'textReplies', path: 'textReplies' });
  if (document['memberships'] !== undefined) out.push({ word: 'memberships', path: 'memberships' });
  if (Array.isArray(document['memberships'])) {
    document['memberships'].forEach((entry: unknown, index) => {
      if (isDoc(entry) && isDoc(entry['periods']) && entry['periods']['plan'] !== undefined) out.push({ word: 'memberships.periodPlan', path: `memberships.${String(index)}.periods.plan` });
      if (isDoc(entry) && isDoc(entry['periods']) && entry['periods']['trials'] !== undefined) out.push({ word: 'memberships.trialPeriods', path: `memberships.${String(index)}.periods.trials` });
    });
  }
  if (outbox['channels'] !== undefined) out.push({ word: 'outbox.channels', path: 'outbox.channels' });
  if (outbox['waiting'] !== undefined) out.push({ word: 'outbox.waiting', path: 'outbox.waiting' });
  if (isDoc(outbox['settings']) && outbox['settings']['textName'] !== undefined) out.push({ word: 'outbox.settings.textName', path: 'outbox.settings.textName' });
  if (isDoc(outbox['recipient']) && outbox['recipient']['textPhone'] !== undefined) out.push({ word: 'outbox.recipient.textPhone', path: 'outbox.recipient.textPhone' });
  if (isDoc(outbox['columns']) && outbox['columns']['textReason'] !== undefined) out.push({ word: 'outbox.columns.textReason', path: 'outbox.columns.textReason' });
  if (isDoc(outbox['recipient']) && outbox['recipient']['phone'] !== undefined) out.push({ word: 'outbox.recipient.phone', path: 'outbox.recipient.phone' });
  if (isDoc(outbox['recipient']) && outbox['recipient']['bounced'] !== undefined) out.push({ word: 'outbox.recipient.bounced', path: 'outbox.recipient.bounced' });
  if (isDoc(outbox['recipient']) && isDoc(outbox['recipient']['fallback']) && outbox['recipient']['fallback']['phone'] !== undefined) out.push({ word: 'outbox.recipient.phone', path: 'outbox.recipient.fallback.phone' });
  if (list(outbox['producers']).length > OUTBOX_PRODUCERS_BEFORE) out.push({ word: 'outbox.manyProducers', path: 'outbox.producers' });
  if (list(outbox['producers']).length > OUTBOX_PRODUCERS_LATER) out.push({ word: 'outbox.mostProducers', path: 'outbox.producers' });
  if (list(outbox['producers']).length > OUTBOX_PRODUCERS_EARLIER) out.push({ word: 'outbox.moreProducers', path: 'outbox.producers' });
  list(outbox['producers']).forEach((producer, p) => {
    if (isDoc(producer) && producer['payments'] !== undefined) out.push({ word: 'outbox.producerPayments', path: `outbox.producers.${String(p)}.payments` });
    if (isDoc(producer) && producer['quiet'] !== undefined) out.push({ word: 'outbox.quiet', path: `outbox.producers.${String(p)}.quiet` });
    if (isDoc(producer) && producer['dailyCap'] !== undefined) out.push({ word: 'outbox.dailyCap', path: `outbox.producers.${String(p)}.dailyCap` });
    if (isDoc(producer) && producer['each'] !== undefined) out.push({ word: 'outbox.each', path: `outbox.producers.${String(p)}.each` });
    // One message to each of many on a reminder, and a producer by the clock (plan 92 LA41).
    if (isDoc(producer) && producer['each'] !== undefined && (producer['before'] !== undefined || producer['every'] !== undefined)) out.push({ word: 'outbox.eachByClock', path: `outbox.producers.${String(p)}.each` });
    if (isDoc(producer) && producer['every'] !== undefined) out.push({ word: 'outbox.every', path: `outbox.producers.${String(p)}.every` });
    for (const word of ['readsAs', 'except', 'onlyWithRows'] as const) if (isDoc(producer) && producer[word] !== undefined) out.push({ word: `outbox.${word}`, path: `outbox.producers.${String(p)}.${word}` });
    if (isDoc(producer) && isDoc(producer['every']) && (isDoc(producer['every']['day']) || isDoc(producer['every']['at']))) out.push({ word: 'outbox.everySetting', path: `outbox.producers.${String(p)}.every` });
    // To staff through the app's own staff rows (plan 92 LA42).
    if (isDoc(producer) && producer['staff'] !== undefined) out.push({ word: 'outbox.staff', path: `outbox.producers.${String(p)}.staff` });
    const before = isDoc(producer) && isDoc(producer['before']) && isDoc(producer['before']['lead']) ? producer['before']['lead'] : null;
    if (before !== null && before['memberships'] !== undefined) out.push({ word: 'outbox.beforeMemberships', path: `outbox.producers.${String(p)}.before.lead.memberships` });
    if (before !== null && typeof before['max'] === 'number' && before['max'] > BEFORE_LEAD_MAX_EARLIER) out.push({ word: 'outbox.beforeLong', path: `outbox.producers.${String(p)}.before.lead.max` });
    if (isDoc(producer) && isDoc(producer['before']) && producer['before']['madeAt'] !== undefined) out.push({ word: 'outbox.beforeMadeAt', path: `outbox.producers.${String(p)}.before.madeAt` });
    if (isDoc(producer) && producer['replyTo'] !== undefined) out.push({ word: 'outbox.replyTo', path: `outbox.producers.${String(p)}.replyTo` });
    // A message about a row that was removed.
    if (isDoc(producer) && producer['onDelete'] !== undefined) out.push({ word: 'outbox.onDelete', path: `outbox.producers.${String(p)}.onDelete` });
  });
  list(document['emailTemplates']).forEach((template, t) => {
    for (const [locale, content] of Object.entries(isDoc(template) && isDoc(template['locales']) ? template['locales'] : {})) {
      list(isDoc(content) ? content['blocks'] : undefined).forEach((block, b) => {
        const data = isDoc(block) && isDoc(block['data']) ? block['data'] : {};
        const here = `emailTemplates.${String(t)}.locales.${locale}.blocks.${String(b)}.data`;
        if (isDoc(block) && block['showWhen'] !== undefined) out.push({ word: 'email.showWhen', path: `emailTemplates.${String(t)}.locales.${locale}.blocks.${String(b)}.showWhen` });
        for (const mark of ['onlyWith', 'onlyWithout'] as const) if (data[mark] !== undefined) out.push({ word: `email.${mark}`, path: `${here}.${mark}` });
        if (isDoc(data['from']) && data['from']['addOn'] !== undefined) out.push({ word: 'rows.pair', path: `${here}.from` });
        if (isDoc(data['from']) && data['from']['entry'] !== undefined) out.push({ word: 'emailTemplates.rowsAsReader', path: `${here}.from` });
        if (isDoc(block) && block['block'] === 'email.image' && typeof data['fileId'] === 'string' && data['fileId'].includes('{{')) out.push({ word: 'email.rowPicture', path: `${here}.fileId` });
      });
    }
  });
  // A placeholder that says its own backup (`{{name|words}}`): in a template, or in a rule's own texts.
  for (const part of ['emailTemplates', 'automations'] as const) {
    list(document[part]).forEach((entry, e) => {
      if (placeholdersIn(JSON.stringify(entry ?? null)).some((placeholder) => placeholder.backup !== undefined)) out.push({ word: 'placeholder.backup', path: `${part}.${String(e)}` });
    });
  }
  // The staff columns of the manifest's tables, by name, and the templates each rule's e-mails send.
  const staffRefs = new Set(
    list(isDoc(document['requiredSchema']) ? document['requiredSchema']['tables'] : undefined).flatMap((table) =>
      list(isDoc(table) ? table['columns'] : undefined).flatMap((column) => (isDoc(column) && isDoc(column['rules']) && column['rules']['staff'] === true && typeof column['ref'] === 'string' ? [column['ref']] : [])),
    ),
  );
  const ruleTemplates = (rule: unknown): string[] => {
    const out: string[] = [];
    const walk = (nodes: unknown): void => {
      for (const node of list(nodes)) {
        if (!isDoc(node)) continue;
        if (isDoc(node['action']) && node['action']['kind'] === 'email' && typeof node['action']['templateKey'] === 'string') out.push(node['action']['templateKey']);
        for (const branch of list(node['branches'])) walk(isDoc(branch) ? branch['nodes'] : undefined);
      }
    };
    walk(isDoc(rule) && isDoc(rule['graph']) ? rule['graph']['nodes'] : undefined);
    return out;
  };
  /** Whether a rule holds an amount of time read from a setting, anywhere in it. */
  const holdsSettingAmount = (value: unknown): boolean =>
    Array.isArray(value) ? value.some(holdsSettingAmount) : isDoc(value) && ((value['amount'] !== undefined && value['unit'] !== undefined && value['setting'] !== undefined) || Object.values(value).some(holdsSettingAmount));
  // More rules than a manifest could ship before.
  if (list(document['automations']).length > 12) out.push({ word: 'automations.many', path: 'automations' });
  if (list(document['automations']).length > 24) out.push({ word: 'automations.more', path: 'automations' });
  list(document['publicAccess']).forEach((entry, e) => {
    if (!isDoc(entry)) return;
    list(entry['documents']).forEach((one, d) => {
      if (isDoc(one)) out.push({ word: 'publicAccess.documents.when', path: `publicAccess.${String(e)}.documents.${String(d)}.when` });
    });
  });
  if (list(document['automations']).length > 32) out.push({ word: 'automations.upTo64', path: 'automations' });
  if (isDoc(document['addOns']) && list(document['addOns']['suggests']).length > SUGGESTS_EARLIER_MAX) out.push({ word: 'addOns.manySuggested', path: 'addOns.suggests' });
  // A rule that uses a step an add-on gives.
  list(document['automations']).forEach((rule, r) => {
    const steps = (nodes: unknown, at: string): void => {
      list(nodes).forEach((node, n) => {
        if (!isDoc(node)) return;
        if (isDoc(node['action']) && node['action']['kind'] === 'add-on.step') out.push({ word: 'automations.addOnStep', path: `${at}.${String(n)}.action` });
        const action = isDoc(node['action']) ? node['action'] : {};
        const to = isDoc(action['to']) ? action['to'] : {};
        if ((action['kind'] === 'notification' && to['column'] !== undefined) || (action['kind'] === 'email' && to['kind'] === 'staff')) out.push({ word: 'automations.staffRecipient', path: `${at}.${String(n)}.action.to` });
        if (action['kind'] === 'email' && action['replyTo'] !== undefined) out.push({ word: 'automations.replyTo', path: `${at}.${String(n)}.action.replyTo` });
        if (action['kind'] === 'email' && action['class'] !== undefined) out.push({ word: 'automations.emailClass', path: `${at}.${String(n)}.action.class` });
        if (action['kind'] === 'notification' && (to['lead'] !== undefined || to['else'] !== undefined)) out.push({ word: 'automations.lead', path: `${at}.${String(n)}.action.to` });
        if (action['kind'] === 'notification' && to['lead'] === true && to['else'] === undefined) out.push({ word: 'automations.leadAlone', path: `${at}.${String(n)}.action.to` });
        if ((action['kind'] === 'notification' && to['listed'] !== undefined) || (action['kind'] === 'email' && to['kind'] === 'listed')) out.push({ word: 'automations.listed', path: `${at}.${String(n)}.action.to` });
        if (action['urgent'] !== undefined) out.push({ word: 'automations.urgent', path: `${at}.${String(n)}.action.urgent` });
        if (action['kind'] === 'digest') out.push({ word: 'automations.digest', path: `${at}.${String(n)}.action` });
        if (action['kind'] === 'digest') {
          list(action['sections']).forEach((section, s) => {
            for (const key of ['reach', 'sum', 'by', 'target', 'within'] as const) {
              if (isDoc(section) && section[key] !== undefined) out.push({ word: `digest.${key}`, path: `${at}.${String(n)}.action.sections.${String(s)}.${key}` });
            }
            if (isDoc(section) && section['reach'] === 'readable') out.push({ word: 'digest.readable', path: `${at}.${String(n)}.action.sections.${String(s)}.reach` });
          });
        }
        if (action['kind'] === 'record.create' && action['name'] !== undefined) out.push({ word: 'automations.stepName', path: `${at}.${String(n)}.action.name` });
        if (action['kind'] === 'webhook') out.push({ word: 'automations.webhook', path: `${at}.${String(n)}.action` });
        if (action['kind'] === 'document.render') out.push({ word: 'automations.documentRender', path: `${at}.${String(n)}.action` });
        if (action['kind'] === 'text') out.push({ word: 'automations.text', path: `${at}.${String(n)}.action` });
        if (action['kind'] === 'email' && to['kind'] === 'fixed') out.push({ word: 'automations.fixedAddress', path: `${at}.${String(n)}.action.to` });
        if (action['kind'] === 'email' && action['purpose'] !== undefined) out.push({ word: 'automations.purpose', path: `${at}.${String(n)}.action.purpose` });
        // A value read from the settings row, a day so many days on.
        for (const [ref, value] of Object.entries(isDoc(action['values']) ? action['values'] : {})) {
          if (isDoc(value) && value['setting'] !== undefined) out.push({ word: 'automations.settingValue', path: `${at}.${String(n)}.action.values.${ref}` });
          if (isDoc(value) && value['setting'] !== undefined && value['else'] !== undefined) out.push({ word: 'automations.settingElse', path: `${at}.${String(n)}.action.values.${ref}` });
          if (isDoc(value) && value['daysAfter'] !== undefined) out.push({ word: 'automations.daysAfter', path: `${at}.${String(n)}.action.values.${ref}` });
        }
        // A condition or branch step that asks an add-on's words.
        if (isDoc(node['condition']) && isDoc(node['condition']['left']) && node['condition']['left']['words'] !== undefined) out.push({ word: 'automations.words', path: `${at}.${String(n)}.condition.left.words` });
        list(node['branches']).forEach((branch, b) => steps(isDoc(branch) ? branch['nodes'] : undefined, `${at}.${String(n)}.branches.${String(b)}.nodes`));
      });
    };
    steps(isDoc(rule) && isDoc(rule['graph']) ? rule['graph']['nodes'] : undefined, `automations.${String(r)}.graph.nodes`);
    // What a rule reads in its own texts and in the templates its e-mails send: a person's name by a staff column, the record's address.
    const read = [JSON.stringify(rule ?? null), ...ruleTemplates(rule).map((key) => JSON.stringify(list(document['emailTemplates']).find((template) => isDoc(template) && template['key'] === key) ?? null))];
    const names = read.flatMap((text) => placeholdersIn(text).map((placeholder) => placeholder.name));
    if (names.some((name) => name.endsWith('.name') && staffRefs.has(name.split('.').at(-2) ?? ''))) out.push({ word: 'automations.staffName', path: `automations.${String(r)}` });
    if (names.includes('recordUrl')) out.push({ word: 'automations.recordUrl', path: `automations.${String(r)}` });
    if (names.some((name) => name.startsWith('was.'))) out.push({ word: 'automations.was', path: `automations.${String(r)}` });
    if (holdsSettingAmount(rule)) out.push({ word: 'automations.settingAmount', path: `automations.${String(r)}` });
    const forEach = isDoc(rule) && isDoc(rule['trigger']) && isDoc(rule['trigger']['forEach']) ? rule['trigger']['forEach'] : {};
    if (forEach['once'] === 'per-spell') out.push({ word: 'automations.perSpell', path: `automations.${String(r)}.trigger.forEach.once` });
    if (isDoc(rule) && isDoc(rule['trigger']) && rule['trigger']['watch'] !== undefined) out.push({ word: 'automations.watch', path: `automations.${String(r)}.trigger.watch` });
  });
  // An app's e-mail that names the person a staff column names: a template the outbox sends reading `<…>.<staff column>.name`.
  const outboxTemplates = new Set(Object.values(isDoc(outbox['kinds']) ? outbox['kinds'] : {}).filter((key): key is string => typeof key === 'string'));
  list(document['emailTemplates']).forEach((template, t) => {
    if (!isDoc(template) || typeof template['key'] !== 'string' || !outboxTemplates.has(template['key'])) return;
    const names = placeholdersIn(JSON.stringify(template)).map((placeholder) => placeholder.name);
    if (names.some((name) => name.endsWith('.name') && name.split('.').length >= 3 && staffRefs.has(name.split('.').at(-2) ?? ''))) out.push({ word: 'outbox.staffName', path: `emailTemplates.${String(t)}` });
  });
  list(document['documents']).forEach((entry, d) => {
    for (const key of ['options', 'trigger', 'deliver', 'issuedTo'] as const) {
      if (isDoc(entry) && entry[key] !== undefined) out.push({ word: `documents.${key}`, path: `documents.${String(d)}.${key}` });
    }
    for (const [slot, source] of Object.entries(isDoc(entry) && isDoc(entry['mapping']) ? entry['mapping'] : {})) {
      const sources = isDoc(source) ? [...(isDoc(source['collection']) ? [source['collection']] : []), ...list(source['collections'])] : [];
      if (sources.some((one) => isDoc(one) && one['addOn'] !== undefined)) out.push({ word: 'rows.pair', path: `documents.${String(d)}.mapping.${slot}` });
      if (sources.some((one) => isDoc(one) && one['of'] !== undefined)) out.push({ word: 'documents.of', path: `documents.${String(d)}.mapping.${slot}` });
    }
  });

  list(document['publicAccess']).forEach((entry, e) => {
    if (isDoc(entry) && isDoc(entry['unlockBy']) && entry['unlockBy']['self'] === true) {
      out.push({ word: 'unlockBy.self', path: `publicAccess.${String(e)}.unlockBy` });
    }
    if (isDoc(entry) && entry['words'] !== undefined) out.push({ word: 'availability.words', path: `publicAccess.${String(e)}.words` });
    if (isDoc(entry) && entry['requiresWhen'] !== undefined) out.push({ word: 'publicAccess.requiresWhen', path: `publicAccess.${String(e)}.requiresWhen` });
    if (isDoc(entry) && entry['consent'] !== undefined) out.push({ word: 'publicAccess.consent', path: `publicAccess.${String(e)}.consent` });
    if (isDoc(entry) && entry['key'] === 'forms') out.push({ word: 'publicAccess.forms', path: `publicAccess.${String(e)}.key` });
    if (isDoc(entry) && entry['key'] === 'chat') out.push({ word: 'publicAccess.chat', path: `publicAccess.${String(e)}.key` });
    if (isDoc(entry) && entry['key'] === 'site') out.push({ word: 'publicAccess.site', path: `publicAccess.${String(e)}.key` });
    if (isDoc(entry) && entry['counted'] !== undefined) out.push({ word: 'publicAccess.counted', path: `publicAccess.${String(e)}.counted` });
    if (isDoc(entry) && isDoc(entry['claim']) && entry['claim']['remember'] !== undefined) out.push({ word: 'publicAccess.claim.remember', path: `publicAccess.${String(e)}.claim.remember` });
    if (isDoc(entry) && entry['source'] !== undefined) out.push({ word: 'publicAccess.forms.source', path: `publicAccess.${String(e)}.source` });
    if (isDoc(entry) && entry['appColumn'] !== undefined) out.push({ word: 'publicAccess.appColumn', path: `publicAccess.${String(e)}.appColumn` });
    if (isDoc(entry) && entry['heldBy'] !== undefined) out.push({ word: 'publicAccess.heldBy', path: `publicAccess.${String(e)}.heldBy` });
    if (isDoc(entry) && entry['heldBy'] !== undefined && list(entry['methods']).some((method) => method !== 'GET')) out.push({ word: 'publicAccess.heldBy.create', path: `publicAccess.${String(e)}.heldBy` });
    if (seenWithHeld(document, entry)) out.push({ word: 'publicAccess.visibleWith.heldBy', path: `publicAccess.${String(e)}.visibleWith` });
    if (isDoc(entry) && isDoc(entry['forget']) && entry['forget']['copies'] !== undefined) out.push({ word: 'publicAccess.forget.copies', path: `publicAccess.${String(e)}.forget.copies` });
    if (isDoc(entry) && isDoc(entry['forget']) && entry['forget']['choices'] !== undefined) out.push({ word: 'publicAccess.forget.choices', path: `publicAccess.${String(e)}.forget.choices` });
    // A guest's uploads, on the entry or on any level of its child rows.
    const uploadsIn = (node: unknown, path: string): void => {
      if (!isDoc(node)) return;
      if (node['uploads'] !== undefined) out.push({ word: 'publicAccess.uploads', path: `${path}.uploads` });
      for (const [name, child] of Object.entries(isDoc(node['children']) ? node['children'] : {})) uploadsIn(child, `${path}.children.${name}`);
    };
    uploadsIn(entry, `publicAccess.${String(e)}`);
    if (isDoc(entry) && entry['assets'] !== undefined) out.push({ word: 'publicAccess.assets', path: `publicAccess.${String(e)}.assets` });
    if (isDoc(entry) && entry['media'] !== undefined) out.push({ word: 'publicAccess.media', path: `publicAccess.${String(e)}.media` });
    // The wider methods and the endpoint's own address, pages, rate and reply.
    if (isDoc(entry) && Array.isArray(entry['methods'])) {
      if (entry['methods'].includes('PUT')) out.push({ word: 'publicAccess.put', path: `publicAccess.${String(e)}.methods` });
      if (entry['methods'].includes('BATCH')) out.push({ word: 'publicAccess.batch', path: `publicAccess.${String(e)}.methods` });
    }
    for (const [key, word] of [['path', 'publicAccess.path'], ['pagination', 'publicAccess.pagination'], ['rateLimit', 'publicAccess.rateLimit'], ['response', 'publicAccess.response']] as const) {
      if (isDoc(entry) && entry[key] !== undefined) out.push({ word, path: `publicAccess.${String(e)}.${key}` });
    }
    if (isDoc(entry) && entry['pictures'] !== undefined && entry['level'] === 'verified') out.push({ word: 'publicAccess.memberPictures', path: `publicAccess.${String(e)}.pictures` });
    if (isDoc(entry) && isDoc(entry['visibleWith']) && entry['visibleWith']['holds'] !== undefined) out.push({ word: 'publicAccess.visibleWith.holds', path: `publicAccess.${String(e)}.visibleWith.holds` });
    if (isDoc(entry) && entry['perPerson'] !== undefined) out.push({ word: 'publicAccess.perPerson', path: `publicAccess.${String(e)}.perPerson` });
    // A shopper's lists, and pages said by a file not made on an Adminium.
    for (const key of ['filterable', 'searchable', 'orderable', 'via', 'count'] as const) {
      if (isDoc(entry) && entry[key] !== undefined) out.push({ word: `publicAccess.${key}`, path: `publicAccess.${String(e)}.${key}` });
    }
    // The same words on an entry that asks who its reader is: an older Adminium refuses them there.
    if (isDoc(entry) && MEMBER_LIST_KEYS.some((key) => entry[key] !== undefined) && SIGNED_IN_KEYS.some((key) => entry[key] !== undefined)) {
      out.push({ word: 'publicAccess.memberLists', path: `publicAccess.${String(e)}` });
    }
    const publisher = isDoc(document['publisher']) ? document['publisher']['id'] : undefined;
    if (isDoc(entry) && entry['pagination'] !== undefined && publisher !== 'local') {
      out.push({ word: 'publicAccess.appPagination', path: `publicAccess.${String(e)}.pagination` });
    }
  });
  learningAsksWords(document, out);
  if (document['kind'] !== 'add-on') learning043Words(document, out);
  learningNextWords(document, out);
  addOnRowWords(document, out);
  if (document['books'] !== undefined) out.push({ word: 'books', path: 'books' });
  if (isDoc(document['books'])) {
    if (document['books']['invoices'] !== undefined) out.push({ word: 'books.invoices', path: 'books.invoices' });
    const cards = document['books']['cards'];
    if (cards !== undefined) out.push({ word: 'books.cards', path: 'books.cards' });
    if (isDoc(cards) && isDoc(cards['way']) && cards['way']['brought'] !== undefined) out.push({ word: 'books.cards.way.brought', path: 'books.cards.way.brought' });
    list(document['books']['takings']).forEach((entry, e) => {
      if (!isDoc(entry)) return;
      if (entry['unentered'] !== undefined) out.push({ word: 'books.takings.unentered', path: `books.takings.${String(e)}.unentered` });
      if (isDoc(entry['refunds']) && entry['refunds']['done'] !== undefined) out.push({ word: 'books.takings.refunds.done', path: `books.takings.${String(e)}.refunds.done` });
      if (isDoc(entry['refunds']) && entry['refunds']['beforeSale'] !== undefined) out.push({ word: 'books.takings.refunds.beforeSale', path: `books.takings.${String(e)}.refunds.beforeSale` });
      if (entry['ownRate'] !== undefined) out.push({ word: 'books.takings.ownRate', path: `books.takings.${String(e)}.ownRate` });
      const kinds = new Set<unknown>();
      list(entry['parts']).forEach((part, p) => {
        if (!isDoc(part)) return;
        if (kinds.has(part['as'])) out.push({ word: 'books.takings.parts.again', path: `books.takings.${String(e)}.parts.${String(p)}` });
        kinds.add(part['as']);
        if (part['back'] !== undefined) out.push({ word: 'books.takings.parts.back', path: `books.takings.${String(e)}.parts.${String(p)}.back` });
      });
    });
  }
  if (isDoc(document['addOn'])) {
    list(document['addOn']['shapes']).forEach((shape, s) => {
      if (!isDoc(shape)) return;
      if (shape['books'] !== undefined) out.push({ word: 'addOn.shapes.books', path: `addOn.shapes.${String(s)}.books` });
      if (isDoc(shape['books']) && isDoc(shape['books']['credits']) && shape['books']['credits']['rate'] !== undefined) out.push({ word: 'addOn.shapes.books.credits.rate', path: `addOn.shapes.${String(s)}.books.credits.rate` });
      const invoice = isDoc(shape['books']) ? shape['books']['document'] : undefined;
      if (isDoc(invoice) && isDoc(invoice['lines']) && invoice['lines']['taxBy'] !== undefined) out.push({ word: 'addOn.shapes.books.lines.taxBy', path: `addOn.shapes.${String(s)}.books.document.lines.taxBy` });
      list(shape['documentProfiles']).forEach((profile, p) => {
        for (const [slot, source] of Object.entries(isDoc(profile) && isDoc(profile['mapping']) ? profile['mapping'] : {})) {
          const sources = isDoc(source) ? [...(isDoc(source['collection']) ? [source['collection']] : []), ...list(source['collections'])] : [];
          if (sources.some((one) => isDoc(one) && one['of'] !== undefined)) out.push({ word: 'documents.of', path: `addOn.shapes.${String(s)}.documentProfiles.${String(p)}.mapping.${slot}` });
        }
      });
    });
  }
  if (document['statusPages'] !== undefined) out.push({ word: 'statusPages', path: 'statusPages' });
  list(document['statusPages']).forEach((page, p) => {
    for (const key of ['answers', 'pay'] as const) if (isDoc(page) && page[key] !== undefined) out.push({ word: `statusPages.${key}`, path: `statusPages.${String(p)}.${key}` });
  });
  if (isDoc(document['outbox']) && document['outbox']['statusLinks'] !== undefined) {
    out.push({ word: 'outbox.statusLinks', path: 'outbox.statusLinks' });
    list(document['outbox']['statusLinks']).forEach((entry, i) => {
      if (isDoc(entry) && entry['orWithout'] !== undefined) out.push({ word: 'outbox.statusLinks.orWithout', path: `outbox.statusLinks.${String(i)}.orWithout` });
    });
  }
  return out;
}

/** Whose a row of an add-on's table is, said by the add-on, and asked by an app's role ({@link ADD_ON_ROWS_FLOOR}). */
function addOnRowWords(document: Doc, out: ManifestWord[]): void {
  const schema = isDoc(document['requiredSchema']) ? document['requiredSchema'] : {};
  if (document['kind'] === 'add-on') {
    if (document['pinDoors'] !== undefined) out.push({ word: 'pinDoors', path: 'pinDoors' });
    if (document['maps'] !== undefined) out.push({ word: 'addOn.maps', path: 'maps' });
    list(schema['tables']).forEach((table, t) => {
      if (!isDoc(table)) return;
      if (table['access'] !== undefined) out.push({ word: 'addOn.access', path: `requiredSchema.tables.${String(t)}.access` });
      if (table['belongs'] !== undefined) out.push({ word: 'addOn.belongs', path: `requiredSchema.tables.${String(t)}.belongs` });
      list(table['columns']).forEach((column, c) => {
        if (isDoc(column) && isDoc(column['rules']) && column['rules']['staff'] !== undefined) out.push({ word: 'addOn.belongs', path: `requiredSchema.tables.${String(t)}.columns.${String(c)}.rules.staff` });
      });
    });
  }
  list(document['roles']).forEach((role, r) => {
    list(isDoc(role) ? role['tables'] : undefined).forEach((grant, g) => {
      const rows = isDoc(grant) && isDoc(grant['limit']) && isDoc(grant['limit']['rows']) ? grant['limit']['rows'] : {};
      for (const [action, written] of Object.entries(rows)) {
        // Through the app's own rows (`host`), people are judged on the app's tables: a word of its own.
        const people = (Array.isArray(written) ? written : [written]).some((reach) => isDoc(reach) && reach['host'] === undefined && (reach['reach'] !== 'all' || reach['unowned'] !== undefined || reach['by'] !== undefined || reach['notBy'] !== undefined));
        if (people) out.push({ word: 'roles.tables.own', path: `roles.${String(r)}.tables.${String(g)}.limit.rows.${action}` });
      }
    });
  });
}
