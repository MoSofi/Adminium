// SPDX-License-Identifier: MIT
/**
 * GUARDIANS — A PERSON WHO FOLLOWS ANOTHER, READ-ONLY, WHILE A LINK SAYS SO.
 *
 * A school's guardian is a claimed person like any other (one `people` table).
 * What they may see of a student comes from a link row of the app's, and the
 * key's identity entry names it:
 *
 * ```json
 * "guardians": {
 *   "table": "guardian_links",
 *   "guardian": "guardian_id",
 *   "student": "student_id",
 *   "state": { "column": "state", "active": "active", "ended": "ended" },
 *   "proofs": { "guardian": "guardian_proved_at", "student": "student_accepted_at", "office": "office_confirmed_at" },
 *   "ended": "ended_at",
 *   "endedBy": "ended_by",
 *   "minor": "minor"
 * }
 * ```
 *
 * `minor` may name a birth date instead (`{ "born": "born_on", "age": 18 }`): then Adminium judges it each time, and a
 * minor buys nothing.
 *
 * A link reaches the student only while it is in the active state, not ended,
 * and holds two proofs: the guardian proved their mailbox (Adminium stamps it
 * when a verified session of the guardian's says so), and either the adult
 * student accepted in their own account, or the office confirmed with a check
 * made outside the app (a code on a letter, a meeting). Paying, being named,
 * an import or a staff edit never makes a link active: the guardian's and
 * the student's proofs are written by Adminium alone, and a move to the
 * active state without both proofs is refused by every door.
 *
 * An entry the guardian may read for a linked student says `guardian: true`.
 * It answers the student's rows to a verified session of the guardian that
 * names the student (`x-adminium-public-for`), never the guardian's own, and
 * nothing at all for a link that is not active. A write for the student (an
 * absence note, an approval) says which methods and the column the guardian's
 * own key is stamped in. An entry opened by holding (a lesson) never answers
 * a guardian: a guardian's session holds no course.
 */
import { z } from 'zod';

import { refSchema, scalarSchema, settingRefSchema, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';

/** The ages a person may start to decide for themself at, as a manifest and a setting may say it. */
export const MINOR_AGES = { least: 13, most: 25 } as const;
const minorAge = z.number().int().min(MINOR_AGES.least).max(MINOR_AGES.most);

/**
 * Who is a minor. A yes/no column the app keeps, or a birth date and the age it stops at, judged by Adminium each time it
 * is asked, on the business's own calendar. With a birth date a person who gave none is neither a minor nor of age, and
 * every door that sells refuses both: a minor sends for their guardian, the other gives their date of birth first.
 * `setting`: a column of the app's settings row that says the age instead; outside 13 to 25, `age` holds.
 * `once`: the person writes their birth date themself while none is kept (a guardian does for a child of theirs), and
 * never again; staff change it afterwards. From Adminium 0.4.9.
 */
export const minorSchema = z.union([refSchema, z.object({ born: refSchema, age: minorAge, setting: settingRefSchema.optional(), once: z.literal(true).optional() }).strict()]);

const fixed = z.record(refSchema, scalarSchema);

/**
 * A guardian adds a child of theirs, by a name and a birth date: a person with no address, whom nobody can sign in as,
 * and a link that reaches from the start, proved by `proofs.made`, which this door alone writes. `person` and `link` are
 * values the app wants on each. `most`: how many children one guardian may have added (8 unless said).
 *
 * `login`: from an age, the guardian may invite the child to a sign-in of their own: the address is theirs only once
 * they open the mail Adminium sends to it. `invites`: a guardian names somebody by address, as a second guardian of a
 * child of theirs or as a child who has an account; the link waits for that person's own yes and the office's check, and
 * nothing said back tells whether the address is known. `invites.person`: values for a person nobody has a row for yet.
 */
export const addsSchema = z
  .object({
    name: refSchema,
    person: fixed.optional(),
    link: fixed.optional(),
    most: z.number().int().min(1).max(20).optional(),
    login: z.object({ age: minorAge, setting: settingRefSchema.optional() }).strict().optional(),
    invites: z.object({ person: fixed.optional() }).strict().optional(),
  })
  .strict();

/**
 * On the day a child is of age (`minor`), Adminium stamps `asked` on each link that reaches them, so the app can write to
 * them. Their own yes from then on keeps the link; without it the link ends after `days`, said by `endedBy` in the column
 * that says who ended it. A link they or the office agreed to once they were of age is not asked about.
 */
export const comesOfAgeSchema = z.object({ asked: refSchema, days: z.number().int().min(1).max(60), endedBy: z.string().min(1).max(64).optional() }).strict();

export const guardiansSchema = z
  .object({
    /** The link table: one row per guardian and student. */
    table: refSchema,
    /** Its column naming the guardian, and the one naming the student: both foreign keys to the identity's table. */
    guardian: refSchema,
    student: refSchema,
    /**
     * The link's state column, the value that reaches, and the value a link ends in. `invited`: the value a link
     * waits in before it reaches; an active link whose proofs an address change took goes back to it (without it,
     * such a link ends). From Adminium 0.4.0-rc.19.
     */
    state: z.object({ column: refSchema, active: z.string().min(1).max(64), ended: z.string().min(1).max(64), invited: z.string().min(1).max(64).optional() }).strict(),
    /** Timestamps: the guardian's mailbox proved, the adult student's accept, the office's outside check. */
    /** `made`: the moment a guardian added this child themself (`adds`): Adminium's own proof beside the other three. From Adminium 0.4.9. */
    proofs: z.object({ guardian: refSchema, student: refSchema, office: refSchema, made: refSchema.optional() }).strict(),
    /** A timestamp Adminium writes when a link is ended through its doors. */
    ended: refSchema.optional(),
    /** A choice column saying who ended it: Adminium writes `student` or `guardian`. */
    endedBy: refSchema.optional(),
    /** Who is a minor: they neither accept nor end a link (the office does), and, judged by their birth date, buy nothing. */
    minor: minorSchema.optional(),
    /**
     * When an invitation ends: a moment of the link the app fills (a stamp, two weeks after it was
     * made). Past it, a link not yet active is proved, accepted and confirmed by nobody: the office invites again.
     * A link already active keeps reaching. From Adminium 0.4.0-rc.19.
     */
    expires: refSchema.optional(),
    /** What a family does for itself, through Adminium's doors (see {@link addsSchema}). From Adminium 0.4.9. */
    adds: addsSchema.optional(),
    /** A child who comes of age is asked whether the link goes on (see {@link comesOfAgeSchema}). From Adminium 0.4.9. */
    comesOfAge: comesOfAgeSchema.optional(),
  })
  .strict();
export type Guardians = z.infer<typeof guardiansSchema>;

/** The methods a guardian may write through for a linked student. */
export const GUARDIAN_WRITES = ['POST', 'PATCH'] as const;

export const guardianEntrySchema = z.union([
  z.literal(true),
  z
    .object({
      /** The writes a guardian makes for the student. */
      writes: z.array(z.enum(GUARDIAN_WRITES)).min(1).max(2),
      /** A column holding the guardian's own key on what they write (`sent_by_guardian`): Adminium fills it. */
      stamp: refSchema,
      /**
       * The writes are the guardian's alone: the student the row is about reads it and never makes these writes
       * themselves (a minor's purchase waits for a guardian's yes, never their own). From Adminium 0.4.0-rc.19.
       */
      only: z.literal(true).optional(),
    })
    .strict(),
]);
export type GuardianEntry = z.infer<typeof guardianEntrySchema>;

/** The header a guardian's request names the student in. */
export const GUARDIAN_FOR_HEADER = 'x-adminium-public-for';

interface GuardianEntryShape {
  table: string;
  methods: readonly string[];
  key?: string | undefined;
  claim?: unknown;
  claimedBy?: { table: string; column: string; optional?: true | undefined } | undefined;
  visibleWith?: { table: string; via: string; entry?: string | undefined } | undefined;
  name?: string | undefined;
  writable?: readonly string[] | undefined;
  defaults?: Readonly<Record<string, unknown>> | undefined;
  writableValues?: Readonly<Record<string, unknown>> | undefined;
  guardians?: Guardians | undefined;
  guardian?: GuardianEntry | undefined;
  level?: string | undefined;
  holds?: unknown;
  heldBy?: unknown;
  consent?: unknown;
  textConsent?: unknown;
  identity?: unknown;
  newLink?: unknown;
  forget?: unknown;
  pay?: unknown;
  unlockBy?: unknown;
  uploads?: unknown;
  family?: unknown;
  shareLink?: unknown;
  children?: unknown;
  documents?: unknown;
  appColumn?: unknown;
}

/** Words an entry a guardian reads through never carries: each would make the guardian the student somewhere else. */
const NOT_WITH_GUARDIAN = ['holds', 'heldBy', 'consent', 'textConsent', 'identity', 'newLink', 'forget', 'pay', 'unlockBy', 'uploads', 'shareLink', 'children', 'documents', 'appColumn'] as const;

const TIMESTAMPS = ['timestamptz', 'timestamp', 'datetime'];

/** Everything wrong with `guardians` on an identity entry, and `guardian` on the entries of its key. */
export function guardianIssues(entries: readonly GuardianEntryShape[], index: TableIndex): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const keyOf = (entry: GuardianEntryShape) => entry.key ?? 'customer';
  /** The identity table of each key that has guardians, and the entry that says so. */
  const byKey = new Map<string, { table: string; at: number; guardians: Guardians }>();
  entries.forEach((entry, i) => {
    const g = entry.guardians;
    if (g === undefined) return;
    const at = (...rest: (string | number)[]) => ['publicAccess', i, 'guardians', ...rest];
    const claim = entry.claim as { by?: unknown } | undefined;
    if (claim === undefined || claim.by === 'token') {
      out.push({ path: at(), message: 'guardians are named on the entry a person signs in through (a claim by details or by an emailed link), never on a row\'s own link' });
      return;
    }
    if (byKey.has(keyOf(entry))) {
      out.push({ path: at(), message: `the key "${keyOf(entry)}" already names its guardians on publicAccess ${String(byKey.get(keyOf(entry))!.at)}` });
      return;
    }
    byKey.set(keyOf(entry), { table: entry.table, at: i, guardians: g });
    if (index.table(g.table) === undefined) {
      out.push({ path: at('table'), message: `"${g.table}" is not a table of the app` });
      return;
    }
    const column = (ref: string, path: (string | number)[], ok: (c: ColumnShape) => boolean, what: string, table = g.table) => {
      const found = index.column(table, ref);
      if (found === undefined) out.push({ path: at(...path), message: `"${table}.${ref}" is not a column` });
      else if (!ok(found)) out.push({ path: at(...path), message: `"${table}.${ref}" is ${what}` });
      return found;
    };
    const personLink = (c: ColumnShape) => (c.type === 'fk' || c.type === 'int' || c.type === 'bigint' || c.type === 'text' || c.type === 'uuid') && (c.references === undefined || c.references === entry.table);
    column(g.guardian, ['guardian'], personLink, `a link to "${entry.table}", the people who sign in here`);
    column(g.student, ['student'], personLink, `a link to "${entry.table}", the people who sign in here`);
    if (g.guardian === g.student) out.push({ path: at('student'), message: 'the guardian and the student are two columns' });
    const state = column(g.state.column, ['state', 'column'], (c) => c.type === 'enum', 'a choice of states');
    for (const value of [g.state.active, g.state.ended, ...(g.state.invited === undefined ? [] : [g.state.invited])] as const) {
      if (state !== undefined && state.type === 'enum' && !(state.enum ?? []).includes(value)) out.push({ path: at('state'), message: `"${value}" is not one of "${g.state.column}"'s values` });
    }
    if (g.state.active === g.state.ended) out.push({ path: at('state'), message: 'a link that reaches and one that ended are two states' });
    if (g.state.invited !== undefined && (g.state.invited === g.state.active || g.state.invited === g.state.ended)) {
      out.push({ path: at('state', 'invited'), message: 'a link waiting to be proved is in a state of its own: neither the one that reaches nor the one that ended' });
    }
    const stamps = [g.proofs.guardian, g.proofs.student, g.proofs.office, ...(g.proofs.made === undefined ? [] : [g.proofs.made]), ...(g.comesOfAge === undefined ? [] : [g.comesOfAge.asked]), ...(g.ended === undefined ? [] : [g.ended])];
    if (new Set(stamps).size !== stamps.length) out.push({ path: at('proofs'), message: 'each proof, and the end, is a column of its own' });
    for (const [name, ref] of Object.entries(g.proofs)) if (ref !== undefined) column(ref, ['proofs', name], (c) => TIMESTAMPS.includes(c.type) && c.nullable === true, 'a moment that may be empty');
    if (g.ended !== undefined) column(g.ended, ['ended'], (c) => TIMESTAMPS.includes(c.type) && c.nullable === true, 'a moment that may be empty');
    if (g.endedBy !== undefined) {
      column(g.endedBy, ['endedBy'], (c) => c.type === 'enum' && ['student', 'guardian'].every((value) => (c.enum ?? []).includes(value)), 'a choice offering "student" and "guardian"');
    }
    if (typeof g.minor === 'string') column(g.minor, ['minor'], (c) => c.type === 'bool', 'a yes/no', entry.table);
    else if (g.minor !== undefined) {
      const { born, setting } = g.minor;
      column(born, ['minor', 'born'], (c) => c.type === 'date' && c.nullable === true, 'a day that may be empty', entry.table);
      if (setting !== undefined) column(setting.column, ['minor', 'setting'], (c) => c.type === 'int', 'a whole number', setting.table);
      // Who may buy hangs on it: written once through Adminium's door, or by staff, never through an entry a browser changes rows by.
      entries.forEach((other, e) => {
        if (other.table !== entry.table || !other.methods.some((method) => method !== 'GET' && method !== 'POST')) return;
        const writes = [...(other.writable ?? []), ...Object.keys(other.defaults ?? {}), ...Object.keys(other.writableValues ?? {})];
        if (writes.includes(born)) out.push({ path: ['publicAccess', e, 'writable'], message: `"${entry.table}.${born}" says who may buy: a person gives it once through Adminium's door (guardians.minor.once), and staff change it` });
      });
    }
    const born = typeof g.minor === 'object' ? g.minor.born : undefined;
    if (g.adds !== undefined) {
      const { adds } = g;
      if (born === undefined) out.push({ path: at('adds'), message: 'a child is added with a birth date: `minor` names it (`{ "born": …, "age": 18 }`)' });
      if (g.proofs.made === undefined) out.push({ path: at('proofs'), message: '`adds` needs `proofs.made`: the moment a guardian added the child, which keeps such a link apart from one the office checked' });
      const email = claim['email' as keyof typeof claim] as unknown;
      if (typeof email !== 'string') out.push({ path: at('adds'), message: 'the people of this key sign in by an address: `claim.email` names it' });
      else column(email, ['adds'], (c) => c.type === 'text' && c.nullable === true, 'an address that may be empty (a child has none)', entry.table);
      column(adds.name, ['adds', 'name'], (c) => c.type === 'text', 'a text', entry.table);
      const own = new Set<string>([adds.name, ...(born === undefined ? [] : [born]), ...(typeof email === 'string' ? [email] : [])]);
      const links = new Set<string>([g.guardian, g.student, g.state.column, ...stamps]);
      const says = (values: Record<string, unknown> | undefined, path: (string | number)[], table: string, taken: ReadonlySet<string>) => {
        for (const [ref, value] of Object.entries(values ?? {})) {
          const found = column(ref, [...path, ref], (c) => c.role !== 'pk' && c.type !== 'fk', 'a column of its own', table);
          if (taken.has(ref)) out.push({ path: at(...path, ref), message: `"${table}.${ref}" is Adminium's to fill here` });
          if (found?.type === 'enum' && !(found.enum ?? []).includes(String(value))) out.push({ path: at(...path, ref), message: `"${String(value)}" is not one of "${ref}"'s values` });
        }
      };
      says(adds.person, ['adds', 'person'], entry.table, own);
      says(adds.link, ['adds', 'link'], g.table, links);
      says(adds.invites?.person, ['adds', 'invites', 'person'], entry.table, own);
      if (adds.login?.setting !== undefined) column(adds.login.setting.column, ['adds', 'login', 'setting'], (c) => c.type === 'int', 'a whole number', adds.login.setting.table);
      if (adds.login !== undefined && typeof g.minor === 'object' && adds.login.age > g.minor.age) out.push({ path: at('adds', 'login', 'age'), message: 'a child has a sign-in of their own from an age below the one they are of age at' });
      if (adds.invites !== undefined && g.state.invited === undefined) out.push({ path: at('adds', 'invites'), message: 'an invitation waits in a state of its own: `state.invited` names it' });
    } else if (g.proofs.made !== undefined) out.push({ path: at('proofs', 'made'), message: 'only a child a guardian added has this proof: say `adds`, or leave it out' });
    if (g.comesOfAge !== undefined) {
      if (born === undefined) out.push({ path: at('comesOfAge'), message: 'a child comes of age by a birth date: `minor` names it' });
      column(g.comesOfAge.asked, ['comesOfAge', 'asked'], (c) => TIMESTAMPS.includes(c.type) && c.nullable === true, 'a moment that may be empty');
      const { endedBy } = g.comesOfAge;
      if (endedBy !== undefined) {
        if (g.endedBy === undefined) out.push({ path: at('comesOfAge', 'endedBy'), message: '`endedBy` names the column that says who ended a link' });
        else column(g.endedBy, ['comesOfAge', 'endedBy'], (c) => (c.enum ?? []).includes(endedBy), `a choice offering "${endedBy}"`);
      }
    }
    if (g.expires !== undefined) column(g.expires, ['expires'], (c) => TIMESTAMPS.includes(c.type) && c.nullable === true, 'a moment that may be empty');
  });

  entries.forEach((entry, i) => {
    const at = (...rest: (string | number)[]) => ['publicAccess', i, ...rest];
    if (entry.family === true) {
      if (!byKey.has(keyOf(entry))) out.push({ path: at('family'), message: `the key "${keyOf(entry)}" names no guardians on its identity entry` });
      if (entry.methods.some((method) => method !== 'GET')) out.push({ path: at('family'), message: 'an entry for families only reads' });
      if (entry.level !== 'verified' || entry.claim !== undefined || entry.claimedBy !== undefined || entry.visibleWith !== undefined || entry.guardian !== undefined) {
        out.push({ path: at('family'), message: 'rows shown to families belong to nobody: the entry says `"level": "verified"`, and no claim, claimedBy, visibleWith or guardian' });
      }
    }
    // A child's rows are read through a parent anybody reads, or one that is theirs: a family is asked about at the entry itself alone.
    const above = entry.visibleWith;
    if (above !== undefined) {
      const parents = entries.filter((other) => keyOf(other) === keyOf(entry) && other.table === above.table && (above.entry === undefined || other.name === above.entry));
      if (parents.length === 1 && parents[0]!.family === true) out.push({ path: at('visibleWith'), message: `"${above.table}" is read here as rows for families, and nothing is seen with them: give "${entry.table}" its own \`family\`` });
    }
    // A link row is made by staff and moved only by Adminium's doors: no browser writes one.
    for (const [key, held] of byKey) {
      if (entry.table === held.guardians.table && entry.methods.some((method) => method !== 'GET')) {
        out.push({ path: at('methods'), message: `"${entry.table}" holds the guardian links of key "${key}" (publicAccess ${String(held.at)}): no public entry writes them; Adminium's guardian doors and staff do` });
      }
    }
    const g = entry.guardian;
    if (g === undefined) return;
    const held = byKey.get(keyOf(entry));
    if (held === undefined) {
      out.push({ path: at('guardian'), message: `the key "${keyOf(entry)}" names no guardians on its identity entry` });
      return;
    }
    // The guardian reads the student's own rows, so the entry must be a person's own: claimed by that identity, or seen with a parent that is.
    const own = entry.claimedBy !== undefined ? entry.claimedBy.table === held.table && entry.claimedBy.optional !== true : entry.visibleWith !== undefined;
    if (!own) out.push({ path: at('guardian'), message: `a guardian reads a student's own rows: the entry is claimed by "${held.table}" (claimedBy), or seen with a parent that is` });
    if (entry.claim !== undefined || entry.guardians !== undefined) out.push({ path: at('guardian'), message: 'the entry a person signs in through is never read for someone else' });
    for (const word of NOT_WITH_GUARDIAN) {
      if (entry[word] !== undefined) out.push({ path: at('guardian'), message: `a guardian never reads through an entry with "${word}": it would make them the student there (a guardian's session holds no course and gives no consent)` });
    }
    if (g === true) return;
    for (const method of g.writes) {
      if (!entry.methods.includes(method)) out.push({ path: at('guardian', 'writes'), message: `${method} is not one of the entry's methods` });
    }
    // Writes the guardian alone makes: the entry offers the student nothing else that writes (no other door to the same rows).
    if (g.only === true) {
      const other = entry.methods.filter((method) => method !== 'GET' && !(g.writes as readonly string[]).includes(method));
      if (other.length > 0) out.push({ path: at('guardian', 'only'), message: `the writes are the guardian's alone, so the entry takes GET and ${g.writes.join(' and ')} only, not ${other.join(', ')}` });
    }
    if (g.writes.includes('POST') && entry.claimedBy === undefined) out.push({ path: at('guardian', 'writes'), message: 'a guardian creates only rows claimed by the student (claimedBy)' });
    const stamp = index.column(entry.table, g.stamp);
    if (stamp === undefined) out.push({ path: at('guardian', 'stamp'), message: `"${entry.table}.${g.stamp}" is not a column` });
    else {
      const ok = (stamp.type === 'fk' && stamp.references === held.table) || ['int', 'bigint', 'text', 'uuid'].includes(stamp.type);
      if (!ok || stamp.nullable !== true) out.push({ path: at('guardian', 'stamp'), message: `"${entry.table}.${g.stamp}" holds a guardian's key (a link to "${held.table}" that may be empty)` });
    }
    const writes = [...(entry.writable ?? []), ...Object.keys(entry.defaults ?? {}), ...Object.keys(entry.writableValues ?? {})];
    if (writes.includes(g.stamp)) out.push({ path: at('guardian', 'stamp'), message: `"${g.stamp}" is Adminium's to fill: no browser writes it` });
    if (entry.claimedBy !== undefined && g.stamp === entry.claimedBy.column) out.push({ path: at('guardian', 'stamp'), message: 'the guardian is stamped in a column of their own, never the student\'s' });
  });
  return out;
}

/** The link tables guardians are named on, with the columns only Adminium writes (the guardian's and the student's proofs). */
export function guardianLinkTables(entries: readonly { guardians?: Guardians | undefined; table: string }[]): Map<string, { identity: string; guardians: Guardians }> {
  const out = new Map<string, { identity: string; guardians: Guardians }>();
  for (const entry of entries) if (entry.guardians !== undefined && !out.has(entry.guardians.table)) out.set(entry.guardians.table, { identity: entry.table, guardians: entry.guardians });
  return out;
}
