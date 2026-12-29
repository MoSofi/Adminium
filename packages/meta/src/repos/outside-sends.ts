// SPDX-License-Identifier: MIT
/**
 * outsideSendsRepo — things sent to an outside service exactly once (wave
 * 0280). Only `apps/server/src/outside-sends` calls this.
 *
 * EVERY MOVE NAMES WHERE IT COMES FROM. A send changes state by an update that
 * asks for the state and the claim it expects, and answers whether it did. A
 * sender whose claim ran out changes nothing, whatever it still believes.
 *
 * TWO RULES THE STORE ITSELF KEEPS. A create is written down before it is
 * asked for ({@link startPut}), and is refused for a send that already has a
 * document outside. And a send that is `sent` never moves again: only what the
 * nightly look saw of it (`drift`) does. The one exception is a file nobody
 * has given away yet ({@link unfile}): it never left this server.
 *
 * `putAt` means one thing: a create was asked for and nobody knows how it
 * ended. While it stands a send may be neither left out nor approved anew.
 */
import { createHash } from 'node:crypto';

import { sql, type ExpressionBuilder, type SelectQueryBuilder, type Selectable, type Updateable } from 'kysely';
import { z } from 'zod';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import type { AdminiumBooksFilesTable, AdminiumOutsideChannelsTable, AdminiumOutsideSendsTable, MetaDB } from '../schema/tables.js';
import { affected, isDuplicateKeyError, packJson, readJsonOrNull } from './util.js';

export const OUTSIDE_SEND_STATES = ['prepared', 'approved', 'looking', 'putting', 'unsure', 'sent', 'needs-you', 'closed-month', 'left-out'] as const;
export type OutsideSendState = (typeof OUTSIDE_SEND_STATES)[number];

/** Holds that end by themselves once the cause is gone. */
export const OUTSIDE_PASSING_HOLDS = ['sign-in', 'setup', 'permission', 'company', 'setting', 'switched-off'] as const;
/** Holds only a person ends: each says that going on could post something wrong. */
export const OUTSIDE_PERSON_HOLDS = ['copied', 'restored', 'away', 'stopped', 'paused'] as const;
export type OutsideHold = (typeof OUTSIDE_PASSING_HOLDS)[number] | (typeof OUTSIDE_PERSON_HOLDS)[number];

export type OutsideDrift = 'changed' | 'void' | 'gone' | 'twice' | 'app';
/** `put`: created by us. `found`: there already. `hand`: a person said so. `file`: written into a file. */
export type OutsideHow = 'put' | 'found' | 'hand' | 'file';

export interface OutsideChannel {
  id: string;
  kind: string;
  remoteKey: string;
  remoteName: string;
  manifestId: string | null;
  accountId: string | null;
  mark: string;
  instanceId: string;
  origin: string | null;
  startDay: string;
  state: 'open' | 'closed';
  hold: OutsideHold | null;
  holdSince: number | null;
  holdToldAt: number | null;
  /** The number of the document outside that is the reason. */
  holdAbout: string | null;
  trouble: string | null;
  troubleSince: number | null;
  troubleToldAt: number | null;
  notBefore: number;
  lease: string | null;
  leaseUntil: number | null;
  tickedAt: number | null;
  /** After a time without ticks: since when it cannot be found out what went on outside. */
  awaySince: number | null;
  sentAt: number | null;
  lookedAt: number | null;
  lookToldAt: number | null;
  /** What its kind wrote down of the last comparison, for it alone to read. */
  compared: string | null;
  createdBy: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface OutsideSend {
  id: string;
  channelId: string;
  kind: string;
  source: string;
  number: string;
  day: string;
  /** Another day than its own, chosen by a person: its month is closed. */
  asDay: string | null;
  currency: string;
  total: number;
  tax: number | null;
  mark: string;
  bodyHash: string;
  state: OutsideSendState;
  approvedBy: string | null;
  approvedAt: number | null;
  needsId: string | null;
  correctsId: string | null;
  nextAt: number;
  tries: number;
  claim: string | null;
  claimUntil: number | null;
  putAt: number | null;
  puts: number;
  /** How often the place refused to make it: one that goes after that is another request. */
  keyTurn: number;
  code: string | null;
  part: string | null;
  ref: string | null;
  /** The numbers of the orders it is stuck for: at most {@link BLAMED_MOST}. */
  blamed: readonly string[];
  remoteId: string | null;
  remoteVersion: string | null;
  /** The page of the document outside: its own, or the one that has its number. */
  remoteUrl: string | null;
  how: OutsideHow | null;
  sentAt: number | null;
  drift: OutsideDrift | null;
  driftAt: number | null;
  /** What was found changed outside: the same for the same change, whenever it is looked at. */
  driftAs: string | null;
  /** The change outside that a person has seen: it is not shown again. */
  driftSeen: string | null;
  driftSeenBy: string | null;
  driftSeenAt: number | null;
  lookedAt: number | null;
  toldAt: number | null;
  reason: string | null;
  settledBy: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface OutsidePart {
  connectionId: string;
  tableName: string;
  rowKey: string;
  /** Which matter about the row this send is, at most 16 characters. `whole` unless said. */
  aspect?: string;
  /** What of the row it books, so a later change can be booked as a difference. */
  figures?: PartFigures | null;
  /** Whose matter the row is: a payment stays that order's in here, also once it is moved or deleted. */
  owner?: string | null;
}

/** Whole minor units by line. The names are the rules' own (`sales`, `cards`), never a person's. */
export const partFiguresSchema = z.record(z.string().regex(/^[a-z0-9][a-z0-9_.:-]{0,39}$/), z.union([z.number().int(), z.array(z.number().int()).max(8)]));
export type PartFigures = z.infer<typeof partFiguresSchema>;

/** A row's part, and where the send it is in stands. */
export interface BookedPart extends Required<OutsidePart> {
  sendId: string;
  /** What that send is of. */
  source: string;
  state: OutsideSendState;
  code: string | null;
  /** A person's own words, where one left it out. */
  reason: string | null;
}

/** Why a send waits for a person. `ref`: the id of an account, a tax code or a document outside. */
export interface OutsideStuck {
  code: string;
  part?: string | null;
  ref?: string | null;
  /** The numbers of the orders to blame. */
  names?: readonly string[] | undefined;
}

/** So many of them are kept: more than are ever named, so that a sentence can say that there are more. */
export const BLAMED_MOST = 6;
const blamedOf = (names: readonly string[] | undefined): string | null => {
  // eslint-disable-next-line no-control-regex -- control characters are exactly what goes.
  const plain = [...new Set((names ?? []).map((one) => one.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 64)))].filter((one) => one !== '');
  return plain.length === 0 ? null : plain.slice(0, BLAMED_MOST).join('\n');
};

/** The figures of a send, as its document has them now. */
export interface OutsideFigures {
  number: string;
  day: string;
  currency: string;
  total: number;
  tax: number | null;
  bodyHash: string;
}

export interface PrepareInput extends OutsideFigures {
  channelId: string;
  kind: string;
  source: string;
  mark: string;
  parts: readonly OutsidePart[];
  /** `approved`: by itself, no person has to press Send. `left-out`: written down, and never sent. */
  as: 'prepared' | 'approved' | 'left-out' | OutsideStuck;
  /** With `left-out`: why. */
  code?: string;
  needsId?: string | null;
  correctsId?: string | null;
}

/** `known`: this source has its send. `row-taken`: a row of it is in another send, so this one waits for a person. */
export type Prepared = { made: true; id: string } | { made: false; why: 'known' } | { made: false; why: 'row-taken'; id: string };

/** What a waiting send's rows say now. */
export interface OutsideRewrite {
  /** The digest it had when it was read: another writer's change is not overwritten. */
  was: string;
  figures: OutsideFigures;
  parts: readonly OutsidePart[];
  needsId?: string | null;
  correctsId?: string | null;
}

/** `moved-on`: it is no longer waiting, or changed meanwhile. */
export type Rewritten = 'done' | 'moved-on' | 'row-taken';

/** A file as it was made. */
export interface FileToKeep {
  channelId: string;
  service: string;
  name: string;
  fromDay: string;
  toDay: string;
  kinds: string;
  part: number;
  bytes: Uint8Array;
  lineCount: number;
  notes: readonly { code: string; ref: string | null }[];
  madeBy: string;
}

/** Sends that are stuck for `code` (and, where it is named, for this `ref`): what they waited for was seen to at `since`. */
export interface OutsideSeenTo {
  code: string;
  ref?: string;
  since: number;
}

/** What ends a claim, or moves a send while its claim is held. */
export type OutsideMove =
  | { to: 'sent'; how: OutsideHow; remoteId: string; remoteVersion: string | null; remoteUrl?: string | null | undefined }
  /** `remoteId`: there is a document outside, and it is not as it should be. */
  | { to: 'needs-you'; code: string; part?: string | null; ref?: string | null; names?: readonly string[] | undefined; remoteId?: string | null; remoteVersion?: string | null; remoteUrl?: string | null | undefined; unknown?: boolean }
  | { to: 'closed-month' }
  /** Nothing was created: again later. */
  | { to: 'approved'; nextAt: number; tried: boolean; code: string | null }
  /** A create is out there without an answer: look later. */
  | { to: 'unsure'; nextAt: number; code: string }
  /** What a person approved is not what would go now. */
  | { to: 'prepared' }
  | { to: 'left-out'; code: string };

const num = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));

function channelOf(row: Selectable<AdminiumOutsideChannelsTable>): OutsideChannel {
  return {
    ...row,
    state: row.state as OutsideChannel['state'],
    hold: row.hold as OutsideHold | null,
    holdSince: num(row.holdSince),
    holdToldAt: num(row.holdToldAt),
    troubleSince: num(row.troubleSince),
    troubleToldAt: num(row.troubleToldAt),
    notBefore: Number(row.notBefore),
    leaseUntil: num(row.leaseUntil),
    tickedAt: num(row.tickedAt),
    awaySince: num(row.awaySince),
    sentAt: num(row.sentAt),
    lookedAt: num(row.lookedAt),
    lookToldAt: num(row.lookToldAt),
    createdAt: Number(row.createdAt),
    updatedAt: Number(row.updatedAt),
  };
}

function sendOf(row: Selectable<AdminiumOutsideSendsTable>): OutsideSend {
  return {
    ...row,
    state: row.state as OutsideSendState,
    how: row.how as OutsideHow | null,
    drift: row.drift as OutsideDrift | null,
    total: Number(row.total),
    tax: num(row.tax),
    approvedAt: num(row.approvedAt),
    nextAt: Number(row.nextAt),
    claimUntil: num(row.claimUntil),
    putAt: num(row.putAt),
    keyTurn: row.keyTurn ?? 0,
    sentAt: num(row.sentAt),
    blamed: row.blamed === null ? [] : row.blamed.split('\n'),
    driftAt: num(row.driftAt),
    driftSeenAt: num(row.driftSeenAt),
    lookedAt: num(row.lookedAt),
    toldAt: num(row.toldAt),
    createdAt: Number(row.createdAt),
    updatedAt: Number(row.updatedAt),
  };
}

const partRow = (channelId: string, sendId: string, part: OutsidePart) => ({ id: newId('oup'), channelId, sendId, connectionId: part.connectionId, tableName: part.tableName, rowKey: part.rowKey, aspect: part.aspect ?? 'whole', figures: part.figures == null ? null : packJson(partFiguresSchema.parse(part.figures)), owner: part.owner ?? null });

const BOOKED = ['p.connectionId', 'p.tableName', 'p.rowKey', 'p.aspect', 'p.figures', 'p.owner', 'p.sendId', 's.source', 's.state', 's.code', 's.reason'] as const;
const bookedPartOf = <T extends { state: string; figures: unknown }>(row: T) => ({ ...row, state: row.state as OutsideSendState, figures: readJsonOrNull<PartFigures>(row.figures as never) });

const NO_CODE = { code: null, part: null, ref: null, blamed: null } as const;

/** Left out because it is older than the start: what hangs on it goes the same way, and nobody is asked. */
export const OUTSIDE_BEFORE_START = 'before-start';
/** Taken out of another send by a person. */
export const OUTSIDE_APART = 'apart';

/** The row of a send nobody has seen before. */
function newRow({ parts: _parts, as, code, needsId, correctsId, ...rest }: PrepareInput, at: number): Selectable<AdminiumOutsideSendsTable> {
  return {
    id: newId('ous'),
    ...rest,
    asDay: null,
    state: typeof as === 'object' ? 'needs-you' : as,
    approvedBy: null,
    approvedAt: as === 'approved' ? at : null,
    needsId: needsId ?? null,
    correctsId: correctsId ?? null,
    nextAt: at,
    tries: 0,
    claim: null,
    claimUntil: null,
    putAt: null,
    puts: 0,
    keyTurn: null,
    ...(typeof as === 'object' ? { code: as.code, part: as.part ?? null, ref: as.ref ?? null, blamed: blamedOf(as.names) } : { ...NO_CODE, code: code ?? null }),
    remoteId: null,
    remoteVersion: null,
    remoteUrl: null,
    how: null,
    sentAt: null,
    drift: null,
    driftAt: null,
    driftAs: null,
    driftSeen: null,
    driftSeenBy: null,
    driftSeenAt: null,
    lookedAt: null,
    toldAt: null,
    reason: null,
    settledBy: null,
    createdAt: at,
    updatedAt: at,
  };
}

/** A file that was taken back, and what stood in it. */
export interface FileTakenBack {
  file: Selectable<AdminiumBooksFilesTable>;
  stood: readonly { id: string; remoteId: string | null; bodyHash: string; sentAt: number | null; lookedAt: number | null; drift: string | null; driftAt: number | null; toldAt: number | null }[];
}

/** A day has thousands of rows: many in one statement, and everything else has a turn between two. */
async function writeParts(trx: MetaDb['db'], channelId: string, id: string, parts: readonly OutsidePart[]): Promise<void> {
  for (let at = 0; at < parts.length; at += 200) {
    await trx.insertInto('adminium_outside_parts').values(parts.slice(at, at + 200).map((part) => partRow(channelId, id, part))).execute();
    await new Promise((resolve) => setImmediate(resolve));
  }
}

const NO_HOLD = { hold: null, holdSince: null, holdToldAt: null, holdAbout: null } as const;
const NO_TROUBLE = { trouble: null, troubleSince: null, troubleToldAt: null, notBefore: 0 } as const;

class RestartRefused extends Error {}

const notUnder =
  (codes: readonly string[]) =>
  (eb: ExpressionBuilder<MetaDB, 'adminium_outside_sends'>) =>
    eb.or([eb('state', '!=', 'left-out'), eb('code', 'is', null), eb('code', 'not in', [...codes])]);

/** So many entries' parts are read at once: a day of a busy shop has a thousand. */
const ENTRIES_AT_ONCE = 7;

export function outsideSendsRepo(meta: MetaDb) {
  const { db } = meta;

  async function channel(id: string): Promise<OutsideChannel | null> {
    const row = await db.selectFrom('adminium_outside_channels').selectAll().where('id', '=', id).executeTakeFirst();
    return row === undefined ? null : channelOf(row);
  }

  async function send(id: string): Promise<OutsideSend | null> {
    const row = await db.selectFrom('adminium_outside_sends').selectAll().where('id', '=', id).executeTakeFirst();
    return row === undefined ? null : sendOf(row);
  }

  /** The cause is gone. Ends no hold that asks for a person. */
  async function endPassingHold(id: string, at: number): Promise<void> {
    await db
      .updateTable('adminium_outside_channels')
      .set({ ...NO_HOLD, updatedAt: at })
      .where('id', '=', id)
      .where('hold', 'in', [...OUTSIDE_PASSING_HOLDS])
      .execute();
  }

  /** Brings a waiting send and its rows to `to.figures`, both or neither. */
  async function rewrite(id: string, channelId: string, from: readonly OutsideSendState[], to: OutsideRewrite, change: Updateable<AdminiumOutsideSendsTable>): Promise<Rewritten> {
    try {
      return await db.transaction().execute(async (trx) => {
        const done = await trx
          .updateTable('adminium_outside_sends')
          .set({ ...to.figures, ...change, remoteUrl: null, needsId: to.needsId ?? null, correctsId: to.correctsId ?? null })
          .where('id', '=', id)
          .where('state', 'in', [...from])
          .where('bodyHash', '=', to.was)
          .where('remoteId', 'is', null)
          .where('putAt', 'is', null)
          .executeTakeFirst();
        if (affected(done.numUpdatedRows) !== 1) return 'moved-on';
        await trx.deleteFrom('adminium_outside_parts').where('sendId', '=', id).execute();
        await writeParts(trx, channelId, id, to.parts);
        return 'done';
      });
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      return 'row-taken';
    }
  }

  /** Makes a waiting send wait for a person. Told anew only when the reason is another one. */
  async function stick(id: string, why: OutsideStuck, at: number): Promise<void> {
    const to = { code: why.code, part: why.part ?? null, ref: why.ref ?? null };
    const now = await send(id);
    if (now === null) return;
    const same = now.state === 'needs-you' && now.code === to.code && now.part === to.part && now.ref === to.ref;
    await db
      .updateTable('adminium_outside_sends')
      .set({ state: 'needs-you', ...to, blamed: blamedOf(why.names), updatedAt: at, ...(same ? {} : { toldAt: null }) })
      .where('id', '=', id)
      .where('state', 'in', ['prepared', 'needs-you'])
      .where('remoteId', 'is', null)
      .where('putAt', 'is', null)
      .execute();
  }

  const sends = (channelId: string) => db.selectFrom('adminium_outside_sends').selectAll().where('channelId', '=', channelId);

  const stuckFor = <O>(from: SelectQueryBuilder<MetaDB, 'adminium_outside_sends', O>, what: readonly OutsideSeenTo[]) =>
    from
      .where('state', '=', 'needs-you')
      .where('remoteId', 'is', null)
      .where('putAt', 'is', null)
      .where((eb) => eb.or(what.map((one) => eb.and([eb('code', '=', one.code), eb('updatedAt', '<', one.since), ...(one.ref === undefined ? [] : [eb('ref', '=', one.ref)])]))));

  /** The columns a move writes. */
  function written(move: OutsideMove, at: number): Updateable<AdminiumOutsideSendsTable> {
    switch (move.to) {
      case 'sent':
        return { state: 'sent', how: move.how, remoteId: move.remoteId, remoteVersion: move.remoteVersion, remoteUrl: move.remoteUrl ?? null, sentAt: at, putAt: null, tries: 0, ...NO_CODE };
      case 'needs-you':
        return {
          state: 'needs-you',
          code: move.code,
          part: move.part ?? null,
          ref: move.ref ?? null,
          blamed: blamedOf(move.names),
          remoteId: move.remoteId ?? null,
          remoteVersion: move.remoteVersion ?? null,
          remoteUrl: move.remoteUrl ?? null,
          toldAt: null,
          // Three creates and never an answer: a person decides, and it stays unknown until one looked.
          ...(move.unknown === true ? {} : { putAt: null }),
        };
      case 'closed-month':
        return { state: 'closed-month', putAt: null, toldAt: null, ...NO_CODE };
      case 'approved':
        return { state: 'approved', putAt: null, nextAt: move.nextAt, code: move.code };
      case 'unsure':
        return { state: 'unsure', nextAt: move.nextAt, code: move.code };
      case 'prepared':
        return { state: 'prepared', putAt: null, approvedBy: null, approvedAt: null, ...NO_CODE };
      case 'left-out':
        return { state: 'left-out', putAt: null, ...NO_CODE, code: move.code };
    }
  }

  return {
    // ─── Channels ───────────────────────────────────────────────────────────

    channel,

    /**
     * Opens the line to a place, or opens the one it had again: the same row,
     * with the same mark and start day, so nothing sent before is forgotten.
     * A hold that asks for a person stays, and so does the server it was
     * opened from: signing in is not the word that this server may go on. Nor
     * does it hide how long the line stood still, closed or open.
     */
    async openChannel(
      input: { kind: string; remoteKey: string; remoteName: string; manifestId: string | null; accountId: string | null; mark: string; instanceId: string; origin: string | null; startDay: string; createdBy: string | null },
      at: number,
    ): Promise<OutsideChannel> {
      const again = async (): Promise<OutsideChannel | null> => {
        const row = await db.selectFrom('adminium_outside_channels').select('id').where('kind', '=', input.kind).where('remoteKey', '=', input.remoteKey).executeTakeFirst();
        if (row === undefined) return null;
        // One that was closed is not one that stood still, where nobody can be asked what was made meanwhile.
        if (input.accountId === null) await db.updateTable('adminium_outside_channels').set({ tickedAt: null }).where('id', '=', row.id).where('state', '=', 'closed').execute();
        await db
          .updateTable('adminium_outside_channels')
          .set({ state: 'open', remoteName: input.remoteName, manifestId: input.manifestId, accountId: input.accountId, ...NO_TROUBLE, updatedAt: at })
          .where('id', '=', row.id)
          .execute();
        await endPassingHold(row.id, at);
        return channel(row.id);
      };
      const known = await again();
      if (known !== null) return known;
      const row: Selectable<AdminiumOutsideChannelsTable> = {
        id: newId('och'),
        ...input,
        state: 'open',
        ...NO_HOLD,
        trouble: null,
        troubleSince: null,
        troubleToldAt: null,
        notBefore: 0,
        lease: null,
        leaseUntil: null,
        tickedAt: null,
        awaySince: null,
        sentAt: null,
        lookedAt: null,
        lookToldAt: null,
        compared: null,
        createdAt: at,
        updatedAt: at,
      };
      try {
        await db.insertInto('adminium_outside_channels').values(row).execute();
        return channelOf(row);
      } catch (error) {
        const made = isDuplicateKeyError(error) ? await again() : null;
        if (made === null) throw error;
        return made;
      }
    },

    /**
     * Another first day, while nothing has been asked for outside and no
     * person has decided about anything: what was written down is forgotten
     * and collected anew. `busy`: a sender is at work on it now.
     */
    async restart(id: string, startDay: string, at: number): Promise<'done' | 'busy' | 'too-late'> {
      return db.transaction().execute(async (trx) => {
        const row = trx.updateTable('adminium_outside_channels').where('id', '=', id).where((eb) => eb.or([eb('leaseUntil', 'is', null), eb('leaseUntil', '<=', at)]));
        if (affected((await row.set({ startDay, updatedAt: at }).executeTakeFirst()).numUpdatedRows) !== 1) return 'busy' as const;
        await trx
          .deleteFrom('adminium_outside_sends')
          .where('channelId', '=', id)
          .where('state', 'in', ['prepared', 'needs-you', 'left-out', 'closed-month'])
          .where('remoteId', 'is', null)
          .where('putAt', 'is', null)
          .where('puts', '=', 0)
          .where('reason', 'is', null)
          .where('settledBy', 'is', null)
          .execute();
        const left = await trx.selectFrom('adminium_outside_sends').select('id').where('channelId', '=', id).limit(1).executeTakeFirst();
        if (left !== undefined) throw new RestartRefused();
        return 'done' as const;
      }).catch((error: unknown) => {
        if (error instanceof RestartRefused) return 'too-late' as const;
        throw error;
      });
    },

    /**
     * Somebody signed in again: an open line goes on with that account. One
     * that was closed stays closed, and a hold that asks for a person stays.
     */
    async signedIn(id: string, by: { manifestId: string; accountId: string }, at: number): Promise<boolean> {
      const done = await db.updateTable('adminium_outside_channels').set({ ...by, ...NO_TROUBLE, updatedAt: at }).where('id', '=', id).where('state', '=', 'open').executeTakeFirst();
      if (affected(done.numUpdatedRows) !== 1) return false;
      await endPassingHold(id, at);
      return true;
    },

    async closeChannel(id: string, at: number): Promise<void> {
      await db.updateTable('adminium_outside_channels').set({ state: 'closed', updatedAt: at }).where('id', '=', id).execute();
    },

    /** Every line of a kind, the closed ones too. */
    async channelsOf(kind: string): Promise<OutsideChannel[]> {
      return (await db.selectFrom('adminium_outside_channels').selectAll().where('kind', '=', kind).orderBy('id').execute()).map(channelOf);
    },

    /** Writes down what a comparison came to. False: something was written there since `was` was read, and stays. */
    async compared(id: string, was: string | null, is: string): Promise<boolean> {
      const change = db.updateTable('adminium_outside_channels').set({ compared: is }).where('id', '=', id);
      return affected((await (was === null ? change.where('compared', 'is', null) : change.where('compared', '=', was)).executeTakeFirst()).numUpdatedRows) === 1;
    },
    /** A person changed something: what a comparison says that began before is of no use. */
    async compareAnew(id: string, at: number): Promise<void> {
      await db.updateTable('adminium_outside_channels').set({ compared: `anew:${String(at)}:${newId('och').slice(-10)}` }).where('id', '=', id).execute();
    },

    async openChannels(): Promise<OutsideChannel[]> {
      return (await db.selectFrom('adminium_outside_channels').selectAll().where('state', '=', 'open').orderBy('id').execute()).map(channelOf);
    },

    /** One sender at a time for a place. The lease of one that died ends by itself. */
    async takeLease(id: string, token: string, at: number, until: number): Promise<boolean> {
      const done = await db
        .updateTable('adminium_outside_channels')
        .set({ lease: token, leaseUntil: until })
        .where('id', '=', id)
        .where('state', '=', 'open')
        .where((eb) => eb.or([eb('leaseUntil', 'is', null), eb('leaseUntil', '<=', at)]))
        .executeTakeFirst();
      return affected(done.numUpdatedRows) === 1;
    },

    /** False: it is no longer this sender's, and it must stop. */
    async renewLease(id: string, token: string, at: number, until: number): Promise<boolean> {
      const done = await db
        .updateTable('adminium_outside_channels')
        .set({ leaseUntil: until })
        .where('id', '=', id)
        .where('state', '=', 'open')
        .where('lease', '=', token)
        .where('leaseUntil', '>', at)
        .executeTakeFirst();
      return affected(done.numUpdatedRows) === 1;
    },

    async releaseLease(id: string, token: string): Promise<void> {
      await db.updateTable('adminium_outside_channels').set({ lease: null, leaseUntil: null }).where('id', '=', id).where('lease', '=', token).execute();
    },

    async stampChannel(id: string, change: Partial<Pick<OutsideChannel, 'tickedAt' | 'awaySince' | 'sentAt' | 'lookedAt' | 'notBefore'>>): Promise<void> {
      await db.updateTable('adminium_outside_channels').set({ ...change, ...(change.lookedAt === undefined ? {} : { lookToldAt: null }) }).where('id', '=', id).execute();
    },

    /** Holds a channel. A hold only a person ends is never replaced; the same one again changes nothing. `about`: the number of the document that is the reason. */
    async hold(id: string, reason: OutsideHold, at: number, about: string | null = null): Promise<boolean> {
      const done = await db
        .updateTable('adminium_outside_channels')
        .set({ hold: reason, holdSince: at, holdToldAt: null, holdAbout: about, awaySince: null, updatedAt: at })
        .where('id', '=', id)
        .where((eb) => eb.or([eb('hold', 'is', null), eb.and([eb('hold', '!=', reason), eb('hold', 'in', [...OUTSIDE_PASSING_HOLDS])])]))
        .executeTakeFirst();
      return affected(done.numUpdatedRows) === 1;
    },

    endPassingHold,

    /**
     * This store was copied from another server, which may go on: every line
     * waits until a person says which of the two sends.
     */
    async copiedHere(at: number): Promise<void> {
      await db.updateTable('adminium_outside_channels').set({ instanceId: 'copied', updatedAt: at }).execute();
    },

    /**
     * A person says: go on. Only a hold that is about which server this is
     * makes it this one, and forgets how long it stood still. The end of a
     * pause says nothing of either, so both are still found out after it. A
     * line without an account has no place to ask, and does not ask twice.
     */
    async release(id: string, reason: OutsideHold, here: { instanceId: string; origin: string | null }, at: number): Promise<boolean> {
      const which = reason === 'copied' || reason === 'restored' || reason === 'away';
      const done = await db
        .updateTable('adminium_outside_channels')
        .set((eb) => ({
          ...NO_HOLD,
          tickedAt: which ? at : eb.case().when('accountId', 'is', null).then(at).else(eb.ref('tickedAt')).end(),
          awaySince: null,
          ...(which ? here : {}),
          updatedAt: at,
        }))
        .where('id', '=', id)
        .where('hold', '=', reason)
        .executeTakeFirst();
      return affected(done.numUpdatedRows) === 1;
    },

    /**
     * Busy or down. Since when is kept from the first time, also when the cause
     * is another one by now: two that take turns are still no end to it. The
     * new cause is told as well, but not more than once a day.
     */
    async trouble(id: string, code: string | null, at: number): Promise<void> {
      const update = db.updateTable('adminium_outside_channels').where('id', '=', id);
      if (code === null) await update.set({ trouble: null, troubleSince: null, troubleToldAt: null }).where('trouble', 'is not', null).execute();
      else {
        await update.set({ trouble: code, troubleSince: at, troubleToldAt: null }).where('trouble', 'is', null).execute();
        await update.set({ troubleToldAt: null }).where('trouble', '!=', code).where('troubleToldAt', '<', at - 86_400_000).execute();
        await update.set({ trouble: code }).where('trouble', '!=', code).execute();
      }
    },

    async markChannelTold(id: string, what: 'hold' | 'trouble' | 'look', at: number): Promise<void> {
      await db.updateTable('adminium_outside_channels').set(what === 'hold' ? { holdToldAt: at } : what === 'look' ? { lookToldAt: at } : { troubleToldAt: at }).where('id', '=', id).execute();
    },

    // ─── Sends ──────────────────────────────────────────────────────────────

    send,

    async bySource(channelId: string, kind: string, source: string): Promise<OutsideSend | null> {
      const row = await sends(channelId).where('kind', '=', kind).where('source', '=', source).executeTakeFirst();
      return row === undefined ? null : sendOf(row);
    },

    /** Every send whose source begins so, oldest first. No sign of the prefix may stand for others (`%`, `_`). */
    async beginning(channelId: string, kind: string, prefix: string): Promise<OutsideSend[]> {
      const rows = await sends(channelId).where('kind', '=', kind).where('source', 'like', `${prefix}%`).orderBy('createdAt').orderBy('id').execute();
      return rows.map(sendOf).filter((one) => one.source.startsWith(prefix));
    },

    /** The sources beginning so that a person left out while they were stuck with this code. */
    async leftOutWith(channelId: string, kind: string, prefix: string, code: string): Promise<string[]> {
      const rows = await db
        .selectFrom('adminium_outside_sends')
        .select('source')
        .where('channelId', '=', channelId)
        .where('state', '=', 'left-out')
        .where('kind', '=', kind)
        .where('code', '=', code)
        .where('reason', 'is not', null)
        .execute();
      return rows.map((row) => row.source).filter((source) => source.startsWith(prefix));
    },

    /**
     * Writes a send with its rows, both or neither. A row that is in another
     * send already makes this one wait for a person, with none of its rows: a
     * day that could not be written must be seen, not skipped.
     */
    async prepare(input: PrepareInput, at: number): Promise<Prepared> {
      const { parts } = input;
      const row = newRow(input, at);
      const { id } = row;
      const known = async () => (await db.selectFrom('adminium_outside_sends').select('id').where('channelId', '=', input.channelId).where('kind', '=', input.kind).where('source', '=', input.source).executeTakeFirst()) !== undefined;
      if (await known()) return { made: false, why: 'known' };
      try {
        await db.transaction().execute(async (trx) => {
          await trx.insertInto('adminium_outside_sends').values(row).execute();
          await writeParts(trx, input.channelId, id, parts);
        });
        return { made: true, id };
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
      }
      if (await known()) return { made: false, why: 'known' };
      try {
        await db.insertInto('adminium_outside_sends').values({ ...row, state: 'needs-you', approvedAt: null, ...NO_CODE, code: 'row-taken' }).execute();
      } catch (error) {
        // Another refusal than the one meant (the channel is gone) must not read as "it is there".
        if (!isDuplicateKeyError(error) || !(await known())) throw error;
        return { made: false, why: 'known' };
      }
      return { made: false, why: 'row-taken', id };
    },

    /** One that waits, brought to what its rows say now, and to `prepared` if it was stuck. */
    async refresh(id: string, channelId: string, to: OutsideRewrite, at: number): Promise<Rewritten> {
      return rewrite(id, channelId, ['prepared', 'needs-you'], to, { state: 'prepared', ...NO_CODE, updatedAt: at });
    },

    stick,

    /** Looked at, and nothing to do: the next look takes another. */
    async touch(id: string, at: number): Promise<void> {
      await db.updateTable('adminium_outside_sends').set({ updatedAt: at }).where('id', '=', id).execute();
    },

    /** One that never went is not to go: its rows are gone, or it is older than the start. */
    async drop(id: string, code: string, at: number): Promise<void> {
      await db
        .updateTable('adminium_outside_sends')
        .set({ state: 'left-out', ...NO_CODE, code, updatedAt: at })
        .where('id', '=', id)
        .where('state', 'in', ['prepared', 'needs-you'])
        .where('remoteId', 'is', null)
        .where('putAt', 'is', null)
        .execute();
    },

    /**
     * Those of these marks whose document this store has, or has asked for
     * without knowing how it ended. Any other was made by somebody else in
     * this line's name.
     */
    async askedFor(channelId: string, marks: readonly string[]): Promise<Set<string>> {
      const known = new Set<string>();
      for (let at = 0; at < marks.length; at += 200) {
        const rows = await db
          .selectFrom('adminium_outside_sends')
          .select('mark')
          .where('channelId', '=', channelId)
          .where('mark', 'in', marks.slice(at, at + 200))
          .where((eb) => eb.or([eb('remoteId', 'is not', null), eb('putAt', 'is not', null)]))
          .execute();
        for (const { mark } of rows) known.add(mark);
      }
      return known;
    },

    /** Which of these sources have no send yet. */
    async fresh(channelId: string, kind: string, sources: readonly string[]): Promise<string[]> {
      const known = new Set<string>();
      for (let at = 0; at < sources.length; at += 200) {
        const rows = await db.selectFrom('adminium_outside_sends').select('source').where('channelId', '=', channelId).where('kind', '=', kind).where('source', 'in', sources.slice(at, at + 200)).execute();
        for (const { source } of rows) known.add(source);
      }
      return [...new Set(sources)].filter((source) => !known.has(source));
    },

    /** Those that wait, and those stuck for one of `codes`, not looked at since `before`; longest ago first. */
    async waiting(channelId: string, codes: readonly string[], before: number, limit: number): Promise<OutsideSend[]> {
      const rows = await sends(channelId)
        .where('updatedAt', '<', before)
        .where('remoteId', 'is', null)
        .where('putAt', 'is', null)
        .where((eb) => eb.or([eb('state', '=', 'prepared'), eb.and([eb('state', '=', 'needs-you'), eb('code', 'in', [...codes])])]))
        .orderBy('updatedAt')
        .orderBy('id')
        .limit(limit)
        .execute();
      return rows.map(sendOf);
    },

    /** Those that waited for what was seen to since they were last looked at, the oldest first. */
    async seenTo(channelId: string, what: readonly OutsideSeenTo[], limit: number): Promise<OutsideSend[]> {
      if (what.length === 0) return [];
      return (await stuckFor(sends(channelId), what).orderBy('updatedAt').orderBy('id').limit(limit).execute()).map(sendOf);
    },
    async countSeenTo(channelId: string, what: readonly OutsideSeenTo[]): Promise<number> {
      if (what.length === 0) return 0;
      return Number((await stuckFor(db.selectFrom('adminium_outside_sends').select((eb) => eb.fn.countAll().as('n')).where('channelId', '=', channelId), what).executeTakeFirstOrThrow()).n);
    },

    async partsOf(sendId: string): Promise<Required<OutsidePart>[]> {
      const rows = await db.selectFrom('adminium_outside_parts').select(['connectionId', 'tableName', 'rowKey', 'aspect', 'figures', 'owner']).where('sendId', '=', sendId).orderBy('id').execute();
      return rows.map((row) => ({ ...row, figures: readJsonOrNull<PartFigures>(row.figures) }));
    },

    /** Every part of these rows, in whatever send: what was booked for them so far. */
    async booked(channelId: string, connectionId: string, tableName: string, rowKeys: readonly string[]): Promise<BookedPart[]> {
      const found: BookedPart[] = [];
      for (let at = 0; at < rowKeys.length; at += 200) {
        const rows = await db
          .selectFrom('adminium_outside_parts as p')
          .innerJoin('adminium_outside_sends as s', 's.id', 'p.sendId')
          .select([...BOOKED])
          .where('p.channelId', '=', channelId)
          .where('p.connectionId', '=', connectionId)
          .where('p.tableName', '=', tableName)
          .where('p.rowKey', 'in', rowKeys.slice(at, at + 200))
          .orderBy('p.id')
          .execute();
        found.push(...rows.map(bookedPartOf));
      }
      return found;
    },

    /** Every part that went, or is to go, as the matter of these orders: also of rows that are another's by now, or nobody's. */
    async bookedOf(channelId: string, owners: readonly string[]): Promise<BookedPart[]> {
      const found: BookedPart[] = [];
      for (let at = 0; at < owners.length; at += 200) {
        const rows = await db
          .selectFrom('adminium_outside_parts as p')
          .innerJoin('adminium_outside_sends as s', 's.id', 'p.sendId')
          .select([...BOOKED])
          .where('p.channelId', '=', channelId)
          .where('p.owner', 'in', owners.slice(at, at + 200))
          .orderBy('p.id')
          .execute();
        found.push(...rows.map(bookedPartOf));
      }
      return found;
    },

    /** Whose rows are in the sends of these days whose source begins so. A row that is no order's is named itself. */
    async inDays(channelId: string, kind: string, prefix: string, from: string, to: string): Promise<{ owners: string[]; rows: { tableName: string; rowKey: string }[] }> {
      const some = () =>
        db
          .selectFrom('adminium_outside_parts as p')
          .innerJoin('adminium_outside_sends as s', 's.id', 'p.sendId')
          .where('s.channelId', '=', channelId)
          .where('s.kind', '=', kind)
          .where('s.source', 'like', `${prefix}%`)
          .where('s.day', '>=', from)
          .where('s.day', '<=', to);
      const owners = await some().select('p.owner').distinct().where('p.owner', 'is not', null).execute();
      const rows = await some().select(['p.tableName', 'p.rowKey']).distinct().where('p.owner', 'is', null).execute();
      return { owners: owners.map((one) => one.owner!), rows };
    },

    /** The sends of these kinds and days whose source begins so. */
    async entriesIn(channelId: string, kinds: readonly string[], prefix: string, from: string, to: string): Promise<OutsideSend[]> {
      return (await sends(channelId).where('kind', 'in', [...kinds]).where('source', 'like', `${prefix}%`).where('day', '>=', from).where('day', '<=', to).orderBy('day').orderBy('id').execute()).map(sendOf);
    },

    /** What of these days is written down and is not there: it waits, it is on its way, or a person left it out. What was only noted for a reason of the sender's own is none. */
    async notThere(channelId: string, from: string, to: string): Promise<string[]> {
      const rows = await db
        .selectFrom('adminium_outside_sends')
        .select('id')
        .where('channelId', '=', channelId)
        .where('day', '>=', from)
        .where('day', '<=', to)
        .where((eb) => eb.or([eb('state', 'in', ['prepared', 'approved', 'looking', 'putting', 'unsure', 'needs-you', 'closed-month']), eb.and([eb('state', '=', 'left-out'), eb('reason', 'is not', null)])]))
        .execute();
      return rows.map((row) => row.id);
    },

    /**
     * Every part with a figure under one of these lines, of the days of one
     * database since a day: the entries once, their parts a few entries at a
     * time. A year of them in one answer holds the whole server up.
     */
    async *onLines(channelId: string, connectionId: string, currency: string, lines: readonly string[], from: string): AsyncGenerator<Pick<BookedPart, 'source' | 'state' | 'code' | 'owner' | 'figures'>[]> {
      const text = meta.dialect === 'mysql' ? sql`cast(figures as char)` : sql`cast(figures as text)`;
      const of = new Map((await db.selectFrom('adminium_outside_sends').select(['id', 'source', 'state', 'code']).where('channelId', '=', channelId).where('kind', '=', 'takings').where('day', '>=', from).where('currency', '=', currency).orderBy('day').execute()).map((send) => [send.id, send]));
      const ids = [...of.keys()];
      for (let at = 0; at < ids.length; at += ENTRIES_AT_ONCE) {
        const rows = await db
          .selectFrom('adminium_outside_parts')
          .select(['sendId', 'owner', 'figures'])
          .where('sendId', 'in', ids.slice(at, at + ENTRIES_AT_ONCE))
          .where('connectionId', '=', connectionId)
          .where((eb) => eb.or(lines.map((line) => sql<boolean>`${text} like ${`%"${line}"%`}`)))
          .execute();
        if (rows.length > 0) yield rows.map((row) => ({ source: of.get(row.sendId)!.source, state: of.get(row.sendId)!.state as OutsideSendState, code: of.get(row.sendId)!.code, owner: row.owner, figures: readJsonOrNull<PartFigures>(row.figures) }));
      }
    },

    /** Whether a part of something that went, or is on its way, has a figure under this line. */
    async hasLine(channelId: string, prefix: string, line: string): Promise<boolean> {
      const text = meta.dialect === 'mysql' ? sql`cast(p.figures as char)` : sql`cast(p.figures as text)`;
      const row = await db
        .selectFrom('adminium_outside_parts as p')
        .innerJoin('adminium_outside_sends as s', 's.id', 'p.sendId')
        .select('p.id')
        .where('s.channelId', '=', channelId)
        .where('s.source', 'like', `${prefix}%`)
        .where('s.state', 'in', ['looking', 'putting', 'unsure', 'sent'])
        .where(sql<boolean>`${text} like ${`%"${line}"%`}`)
        .limit(1)
        .executeTakeFirst();
      return row !== undefined;
    },

    /**
     * Forgets what was only written down of these sources, so that they are
     * collected anew from another day. False: one of them went, or a person
     * has decided about one, and then none is forgotten.
     */
    async forgetUnsent(channelId: string, of: { kinds: readonly string[]; prefix: string }): Promise<boolean> {
      const lost = new Error('one of them went');
      try {
        await db.transaction().execute(async (trx) => {
          await trx
            .deleteFrom('adminium_outside_sends')
            .where('channelId', '=', channelId)
            .where('kind', 'in', [...of.kinds])
            .where('source', 'like', `${of.prefix}%`)
            .where('state', 'in', ['prepared', 'approved', 'needs-you', 'left-out', 'closed-month'])
            .where('approvedBy', 'is', null)
            .where('remoteId', 'is', null)
            .where('putAt', 'is', null)
            .where('puts', '=', 0)
            .where('reason', 'is', null)
            .where('settledBy', 'is', null)
            .execute();
          const left = await trx.selectFrom('adminium_outside_sends').select('id').where('channelId', '=', channelId).where('kind', 'in', [...of.kinds]).where('source', 'like', `${of.prefix}%`).limit(1).executeTakeFirst();
          if (left !== undefined) throw lost;
        });
        return true;
      } catch (error) {
        if (error === lost) return false;
        throw error;
      }
    },

    /**
     * Yes: to one that waited, or to one that was stuck and is put right.
     * `to.was` is the digest the store has, and `to.figures` what goes. Never
     * for one with a document outside, or one whose create has no known end.
     * `by` null: a rule that goes by itself.
     */
    async approve(id: string, channelId: string, to: OutsideRewrite, by: string | null, at: number, asDay?: string | null): Promise<Rewritten> {
      return rewrite(id, channelId, by === null ? ['prepared', 'needs-you'] : ['prepared', 'needs-you', 'closed-month'], to, {
        state: 'approved',
        approvedBy: by,
        approvedAt: at,
        nextAt: at,
        tries: 0,
        puts: 0,
        ...NO_CODE,
        toldAt: null,
        ...(asDay === undefined ? {} : { asDay }),
        updatedAt: at,
      });
    },

    /** A person asks for another look at one whose creates were never answered. */
    async lookAgain(id: string, by: string, at: number): Promise<boolean> {
      const done = await db
        .updateTable('adminium_outside_sends')
        .set({ state: 'unsure', settledBy: by, nextAt: at, tries: 0, puts: 0, ...NO_CODE, toldAt: null, updatedAt: at })
        .where('id', '=', id)
        .where('state', '=', 'needs-you')
        .where('remoteId', 'is', null)
        .where('putAt', 'is not', null)
        .executeTakeFirst();
      return affected(done.numUpdatedRows) === 1;
    },

    /** Never goes. Refused while a create has no known end: it may be there. `code`: a reason of the sender's own beside it. */
    async leaveOut(id: string, reason: string, by: string, at: number, code?: string, is?: Pick<OutsideRewrite, 'figures' | 'parts'>): Promise<boolean> {
      const leave = async (trx: MetaDb['db'], figures?: OutsideFigures): Promise<boolean> => {
        const done = await trx
          .updateTable('adminium_outside_sends')
          .set({ ...figures, state: 'left-out', reason: reason.slice(0, 500), settledBy: by, updatedAt: at, ...(code === undefined ? {} : { ...NO_CODE, code }) })
          .where('id', '=', id)
          .where('state', 'in', ['prepared', 'approved', 'needs-you', 'closed-month'])
          .where('putAt', 'is', null)
          .executeTakeFirst();
        return affected(done.numUpdatedRows) === 1;
      };
      const was = is === undefined ? null : await send(id);
      if (is === undefined || was === null || was.remoteId !== null) return leave(db);
      try {
        return await db.transaction().execute(async (trx) => {
          if (!(await leave(trx, is.figures))) return false;
          await trx.deleteFrom('adminium_outside_parts').where('sendId', '=', id).execute();
          await writeParts(trx, was.channelId, id, is.parts);
          return true;
        });
      } catch (error) {
        // Another one holds a row of it by now: it is left out all the same, as it was written down.
        if (!isDuplicateKeyError(error)) throw error;
        return leave(db);
      }
    },

    /**
     * A person says the document outside is this one, though its figures
     * differ, or though a person typed it (`number-used`, whose `ref` is it).
     */
    async sameAsThere(id: string, by: string, at: number): Promise<boolean> {
      const done = await db
        .updateTable('adminium_outside_sends')
        .set((eb) => ({ state: 'sent', how: 'hand', remoteId: eb.fn.coalesce('remoteId', 'ref'), settledBy: by, sentAt: at, putAt: null, ...NO_CODE, updatedAt: at }))
        .where('id', '=', id)
        .where('state', '=', 'needs-you')
        .where((eb) => eb.or([eb('remoteId', 'is not', null), eb.and([eb('code', '=', 'number-used'), eb('ref', 'is not', null)])]))
        .executeTakeFirst();
      return affected(done.numUpdatedRows) === 1;
    },

    /**
     * Takes a person's "leave it out" back: it waits again, and so does what
     * hung on it. Never for one that was only ever written down: nobody left
     * that out, and it has no reason.
     */
    async putBack(id: string, by: string, at: number): Promise<boolean> {
      return db.transaction().execute(async (trx) => {
        const back = trx.updateTable('adminium_outside_sends').where('id', '=', id).where('state', '=', 'left-out').where('reason', 'is not', null);
        const clean = { reason: null, settledBy: by, toldAt: null, updatedAt: at };
        const done = await back.set({ ...clean, state: 'prepared', approvedBy: null, approvedAt: null, ...NO_CODE }).where('remoteId', 'is', null).executeTakeFirst();
        if (affected(done.numUpdatedRows) !== 1) {
          // There is a document outside that was not as it should be: that is still to be settled.
          const there = await back.set({ ...clean, state: 'needs-you', code: 'differs' }).where('remoteId', 'is not', null).executeTakeFirst();
          if (affected(there.numUpdatedRows) !== 1) return false;
        }
        await trx
          .updateTable('adminium_outside_sends')
          .set({ state: 'prepared', approvedBy: null, approvedAt: null, ...NO_CODE, toldAt: null, updatedAt: at })
          .where('needsId', '=', id)
          .where('putAt', 'is', null)
          .where('remoteId', 'is', null)
          .where((eb) => eb.or([eb.and([eb('state', '=', 'left-out'), eb('code', '=', OUTSIDE_BEFORE_START), eb('reason', 'is', null)]), eb.and([eb('state', '=', 'needs-you'), eb('code', '=', 'base-left-out')])]))
          .execute();
        return true;
      });
    },

    /**
     * Takes rows out of a waiting send. Each becomes a send of its own that is
     * left out and holds its row, so no other send can book it; the first one
     * waits to be looked at anew. All of it or nothing.
     */
    async setApart(id: string, was: string, apart: readonly PrepareInput[], reason: string, by: string, at: number): Promise<Rewritten> {
      try {
        return await db.transaction().execute(async (trx) => {
          const done = await trx
            .updateTable('adminium_outside_sends')
            .set({ state: 'prepared', approvedBy: null, approvedAt: null, ...NO_CODE, toldAt: null, updatedAt: at })
            .where('id', '=', id)
            .where('state', 'in', ['prepared', 'needs-you', 'closed-month'])
            .where('bodyHash', '=', was)
            .where('remoteId', 'is', null)
            .where('putAt', 'is', null)
            .executeTakeFirst();
          if (affected(done.numUpdatedRows) !== 1) return 'moved-on';
          for (const input of apart) {
            for (const part of input.parts) {
              await trx.deleteFrom('adminium_outside_parts').where('sendId', '=', id).where('connectionId', '=', part.connectionId).where('tableName', '=', part.tableName).where('rowKey', '=', part.rowKey).execute();
            }
            const row = newRow({ ...input, as: 'left-out', code: OUTSIDE_APART }, at);
            await trx.insertInto('adminium_outside_sends').values({ ...row, reason: reason.slice(0, 500), settledBy: by }).execute();
            for (const part of input.parts) await trx.insertInto('adminium_outside_parts').values(partRow(input.channelId, row.id, part)).execute();
          }
          return 'done';
        });
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        return 'row-taken';
      }
    },

    /** Forgets what was only written down for `code` and by nobody's hand, so it is collected anew. `sources`: only these. */
    async forgetWritten(channelId: string, code: string, sources?: readonly string[]): Promise<number> {
      const some = db.deleteFrom('adminium_outside_sends').$if(sources !== undefined, (query) => query.where('source', 'in', sources!));
      const done = await some.where('channelId', '=', channelId).where('state', '=', 'left-out').where('code', '=', code).where('reason', 'is', null).where('remoteId', 'is', null).where('putAt', 'is', null).executeTakeFirst();
      return affected(done.numDeletedRows);
    },

    /** Forgets one that never went anywhere, so its source is collected anew with what is true now. */
    async forget(id: string): Promise<boolean> {
      const done = await db
        .deleteFrom('adminium_outside_sends')
        .where('id', '=', id)
        .where('state', 'in', ['prepared', 'needs-you'])
        .where('remoteId', 'is', null)
        .where('putAt', 'is', null)
        .executeTakeFirst();
      return affected(done.numDeletedRows) === 1;
    },

    /** The next send whose time has come and whose base is sent, claimed. */
    async claimNext(channelId: string, token: string, at: number, until: number): Promise<OutsideSend | null> {
      const due = await db
        .selectFrom('adminium_outside_sends as s')
        .leftJoin('adminium_outside_sends as base', 'base.id', 's.needsId')
        .select(['s.id', 's.state'])
        .where('s.channelId', '=', channelId)
        .where('s.state', 'in', ['approved', 'unsure'])
        .where('s.nextAt', '<=', at)
        .where((eb) => eb.or([eb('s.needsId', 'is', null), eb('base.state', '=', 'sent')]))
        .orderBy('s.day')
        .orderBy('s.id')
        .limit(5)
        .execute();
      for (const one of due) {
        const done = await db
          .updateTable('adminium_outside_sends')
          .set({ state: 'looking', claim: token, claimUntil: until, updatedAt: at })
          .where('id', '=', one.id)
          .where('state', '=', one.state)
          .executeTakeFirst();
        if (affected(done.numUpdatedRows) === 1) return send(one.id);
      }
      return null;
    },

    // ─── Files ──────────────────────────────────────────────────────────────

    /** What may go into a file of these days: said yes to, or going by itself. The day it goes under counts. */
    async forFile(channelId: string, kinds: readonly string[], from: string, to: string): Promise<OutsideSend[]> {
      return (await sends(channelId).where('state', '=', 'approved').where('kind', 'in', [...kinds]).where('day', '>=', from).where('day', '<=', to).orderBy('day').orderBy('id').execute()).map(sendOf);
    },

    /** How many of these days still wait for a person, and the first of them by number. */
    async openIn(channelId: string, from: string, to: string): Promise<{ count: number; numbers: string[] }> {
      const waiting = sends(channelId).where('state', 'in', ['prepared', 'needs-you', 'closed-month']).where('day', '>=', from).where('day', '<=', to);
      const numbers = (await waiting.orderBy('day').orderBy('id').limit(6).execute()).map((one) => one.number);
      const row = await db.selectFrom('adminium_outside_sends').select((eb) => eb.fn.countAll().as('n')).where('channelId', '=', channelId).where('state', 'in', ['prepared', 'needs-you', 'closed-month']).where('day', '>=', from).where('day', '<=', to).executeTakeFirst();
      return { count: Number(row?.n ?? 0), numbers };
    },

    /** Claims this one, where what it needs has gone, or stands in the same file (`beside`). */
    async claimForFile(id: string, token: string, at: number, until: number, beside = false): Promise<OutsideSend | null> {
      const found = await send(id);
      if (found === null || (!beside && found.needsId !== null && (await send(found.needsId))?.state !== 'sent')) return null;
      const done = await db.updateTable('adminium_outside_sends').set({ state: 'looking', claim: token, claimUntil: until, updatedAt: at }).where('id', '=', id).where('state', '=', 'approved').where('remoteId', 'is', null).where('putAt', 'is', null).executeTakeFirst();
      return affected(done.numUpdatedRows) === 1 ? send(id) : null;
    },

    /**
     * Keeps a file and everything that stands in it, or nothing of either.
     * There is no answer to wait for, so no create can get lost. False: one of
     * them is not this sender's any more, or the line was closed or held.
     */
    async intoFile(file: FileToKeep, all: readonly { id: string; line: number }[], token: string, at: number): Promise<string | null> {
      const id = newId('bkf');
      const lost = new Error('not this sender’s any more');
      try {
        await db.transaction().execute(async (trx) => {
          const open = await trx.selectFrom('adminium_outside_channels').select('id').where('id', '=', file.channelId).where('state', '=', 'open').where('lease', '=', token).where((or) => or.or([or('hold', 'is', null), or('hold', 'in', [...OUTSIDE_PASSING_HOLDS])])).executeTakeFirst();
          if (open === undefined) throw lost;
          const { bytes, notes, ...rest } = file;
          await trx
            .insertInto('adminium_books_files')
            .values({ id, ...rest, notes: notes.length === 0 ? null : JSON.stringify(notes), bytes: Buffer.from(bytes).toString('base64'), sha256: createHash('sha256').update(bytes).digest('hex'), madeAt: at, handedBy: null, handedAt: null })
            .execute();
          for (const one of all) {
            const done = await trx
              .updateTable('adminium_outside_sends')
              .set({ ...written({ to: 'sent', how: 'file', remoteId: `${id}:${String(one.line)}`, remoteVersion: null }, at), claim: null, claimUntil: null, updatedAt: at })
              .where('id', '=', one.id)
              .where('state', '=', 'looking')
              .where('claim', '=', token)
              .executeTakeFirst();
            if (affected(done.numUpdatedRows) !== 1) throw lost;
          }
        });
        return id;
      } catch (error) {
        if (error === lost) return null;
        throw error;
      }
    },

    /** Takes back a file nobody has given away: it is gone, and what stood in it waits for the next one with the yes it had. Answers what it was, for {@link refile}. Null: it was given away meanwhile. */
    async unfile(id: string, at: number): Promise<FileTakenBack | null> {
      return db.transaction().execute(async (trx) => {
        const file = await trx.selectFrom('adminium_books_files').selectAll().where('id', '=', id).executeTakeFirst();
        const stood = await trx.selectFrom('adminium_outside_sends').select(['id', 'remoteId', 'bodyHash', 'sentAt', 'lookedAt', 'drift', 'driftAt', 'toldAt']).where('state', '=', 'sent').where('how', '=', 'file').where('remoteId', 'like', `${id}:%`).execute();
        const done = await trx.deleteFrom('adminium_books_files').where('id', '=', id).where('handedAt', 'is', null).executeTakeFirst();
        if (file === undefined || affected(done.numDeletedRows) !== 1) return null;
        await trx
          .updateTable('adminium_outside_sends')
          .set({ state: 'approved', how: null, remoteId: null, sentAt: null, drift: null, driftAt: null, lookedAt: null, toldAt: null, nextAt: at, updatedAt: at })
          .where('state', '=', 'sent')
          .where('how', '=', 'file')
          .where('remoteId', 'like', `${id}:%`)
          .execute();
        return { file, stood };
      });
    },

    /** Puts such a file back as it was, where no other took its place: every entry of it still waits, and still says what stands in it. */
    async refile({ file, stood }: FileTakenBack, at: number): Promise<boolean> {
      const moved = new Error('not as it was');
      try {
        await db.transaction().execute(async (trx) => {
          await trx.insertInto('adminium_books_files').values(file).execute();
          for (const { id, bodyHash, ...was } of stood) {
            const done = await trx
              .updateTable('adminium_outside_sends')
              .set({ ...was, state: 'sent', how: 'file', updatedAt: at })
              .where('id', '=', id)
              .where('state', '=', 'approved')
              .where('remoteId', 'is', null)
              .where('putAt', 'is', null)
              .where('bodyHash', '=', bodyHash)
              .executeTakeFirst();
            if (affected(done.numUpdatedRows) !== 1) throw moved;
          }
        });
        return true;
      } catch (error) {
        if (error === moved) return false;
        throw error;
      }
    },

    /** Whether anything would be claimed at `at`. */
    async hasDue(channelId: string, at: number): Promise<boolean> {
      const row = await db
        .selectFrom('adminium_outside_sends as s')
        .leftJoin('adminium_outside_sends as base', 'base.id', 's.needsId')
        .select('s.id')
        .where('s.channelId', '=', channelId)
        .where('s.state', 'in', ['approved', 'unsure'])
        .where('s.nextAt', '<=', at)
        .where((eb) => eb.or([eb('s.needsId', 'is', null), eb('base.state', '=', 'sent')]))
        .limit(1)
        .executeTakeFirst();
      return row !== undefined;
    },

    /**
     * WRITTEN BEFORE THE CREATE IS ASKED FOR. From here on nobody may say
     * "nothing was created" without having looked. False: the claim is gone,
     * there is a document already, or the line was closed or held for a person
     * a moment ago, and no create may follow. `lookAt`: when
     * a create asked for now has surely landed or not. It is written here, for
     * whoever finds this send after a crash knows the service's time no more.
     */
    async startPut(id: string, token: string, figures: OutsideFigures, at: number, until: number, lookAt: number): Promise<boolean> {
      const done = await db
        .updateTable('adminium_outside_sends')
        .set((eb) => ({ state: 'putting', ...figures, putAt: at, puts: eb('puts', '+', 1), nextAt: lookAt, claimUntil: until, updatedAt: at }))
        .where('id', '=', id)
        .where('state', '=', 'looking')
        .where('claim', '=', token)
        .where('claimUntil', '>', at)
        .where('remoteId', 'is', null)
        .where('channelId', 'in', (eb) =>
          eb
            .selectFrom('adminium_outside_channels')
            .select('id')
            .where('state', '=', 'open')
            .where((or) => or.or([or('hold', 'is', null), or('hold', 'in', [...OUTSIDE_PASSING_HOLDS])])),
        )
        .executeTakeFirst();
      return affected(done.numUpdatedRows) === 1;
    },

    /** Ends a claim with what came of it. False: the claim was no longer this sender's. */
    async settle(id: string, token: string, from: 'looking' | 'putting', move: OutsideMove, at: number, figures?: OutsideFigures): Promise<boolean> {
      const tried = (move.to === 'approved' && move.tried) || move.to === 'unsure';
      // The place said no, and made nothing: from here only a person, or other figures, lets it go again.
      const refused = from === 'putting' && (move.to === 'closed-month' || (move.to === 'needs-you' && move.unknown !== true && move.remoteId == null));
      const done = await db
        .updateTable('adminium_outside_sends')
        .set((eb) => ({ ...written(move, at), ...figures, ...(tried ? { tries: eb('tries', '+', 1) } : {}), ...(refused ? { keyTurn: eb(eb.fn.coalesce('keyTurn', eb.lit(0)), '+', 1) } : {}), claim: null, claimUntil: null, updatedAt: at }))
        .where('id', '=', id)
        .where('state', '=', from)
        .where('claim', '=', token)
        .executeTakeFirst();
      return affected(done.numUpdatedRows) === 1;
    },

    /**
     * Takes up what a sender that died left behind. One that had only looked
     * goes back to where it was; one that had asked for a create is `unsure`,
     * to be looked for at the time written down as it asked.
     */
    async freeDead(channelId: string, at: number): Promise<number> {
      const dead = await sends(channelId).where('state', 'in', ['looking', 'putting']).where('claimUntil', '<=', at).execute();
      let freed = 0;
      for (const row of dead.map(sendOf)) {
        const next = row.putAt === null ? { state: 'approved' } : { state: 'unsure', nextAt: Math.max(at, row.nextAt), code: 'no-answer' };
        const done = await db
          .updateTable('adminium_outside_sends')
          .set({ ...next, claim: null, claimUntil: null, updatedAt: at })
          .where('id', '=', row.id)
          .where('state', '=', row.state)
          .where('claim', '=', row.claim)
          .where('claimUntil', '<=', at)
          .executeTakeFirst();
        freed += affected(done.numUpdatedRows);
      }
      return freed;
    },

    /** Sends whose base will never be sent: each waits for a person instead of for ever. One older than the start takes them along. */
    async stopOrphans(channelId: string, at: number): Promise<number> {
      const rows = await db
        .selectFrom('adminium_outside_sends as s')
        .leftJoin('adminium_outside_sends as base', 'base.id', 's.needsId')
        .select(['s.id', 'base.code'])
        .where('s.channelId', '=', channelId)
        .where('s.state', 'in', ['prepared', 'approved'])
        .where('s.needsId', 'is not', null)
        .where((eb) => eb.or([eb('base.id', 'is', null), eb('base.state', '=', 'left-out')]))
        .execute();
      let stopped = 0;
      for (const { id, code } of rows) {
        const done = await db
          .updateTable('adminium_outside_sends')
          .set({ ...(code === OUTSIDE_BEFORE_START ? { state: 'left-out', ...NO_CODE, code } : { state: 'needs-you', ...NO_CODE, code: 'base-left-out' }), toldAt: null, updatedAt: at })
          .where('id', '=', id)
          .where('state', 'in', ['prepared', 'approved'])
          .executeTakeFirst();
        stopped += affected(done.numUpdatedRows);
      }
      return stopped;
    },

    // ─── Looking back ───────────────────────────────────────────────────────

    /** Sent from `since` to before `before` and never looked at again: these are asked for by number, which also finds doubles. */
    async neverLooked(channelId: string, since: number, before: number, limit: number): Promise<OutsideSend[]> {
      return (await sends(channelId).where('state', '=', 'sent').where('sentAt', '>=', since).where('sentAt', '<', before).where('lookedAt', 'is', null).orderBy('sentAt').orderBy('id').limit(limit).execute()).map(sendOf);
    },

    /** Sent since `since` and last looked at before `before`, longest ago first. */
    async lookedBefore(channelId: string, since: number, before: number, limit: number): Promise<OutsideSend[]> {
      return (await sends(channelId).where('state', '=', 'sent').where('sentAt', '>=', since).where('lookedAt', '<', before).orderBy('lookedAt').orderBy('id').limit(limit).execute()).map(sendOf);
    },

    /** Sent from `from` until `to`, and not looked at since `before`. */
    async longAgo(channelId: string, from: number, to: number, before: number, limit: number): Promise<OutsideSend[]> {
      return (await sends(channelId).where('state', '=', 'sent').where('sentAt', '>=', from).where('sentAt', '<', to).where((eb) => eb.or([eb('lookedAt', 'is', null), eb('lookedAt', '<', before)])).orderBy('sentAt').orderBy('id').limit(limit).execute()).map(sendOf);
    },

    /**
     * What the look saw. A drift that is new is told; one that stays is not
     * told again; one that went is cleared. `there`, where the place was asked:
     * the change it shows (null: none), seen by somebody or not, and the page
     * of the document. One that a person has seen meanwhile is not shown again.
     */
    async looked(id: string, drift: OutsideDrift | null, at: number, there?: { as: string | null; url?: string | null | undefined }): Promise<void> {
      const mine = () => db.updateTable('adminium_outside_sends').where('id', '=', id).where('state', '=', 'sent');
      const as = drift === null || drift === 'app' ? null : (there?.as ?? null);
      if (there !== undefined) {
        // It is as it was sent again, or changed once more: what somebody saw is over.
        const over = mine().set({ driftSeen: null, driftSeenBy: null, driftSeenAt: null }).where('driftSeen', 'is not', null);
        await (there.as === null ? over : over.where('driftSeen', '!=', there.as)).execute();
        if (there.url != null) await mine().set({ remoteUrl: there.url }).execute();
      }
      if (drift === null) await mine().set({ drift: null, driftAt: null, driftAs: null }).where('drift', 'is not', null).execute();
      else {
        const unseen = as === null ? mine() : mine().where((eb) => eb.or([eb('driftSeen', 'is', null), eb('driftSeen', '!=', as)]));
        await unseen.set({ drift, driftAt: at, driftAs: as, toldAt: null }).where((eb) => eb.or([eb('drift', 'is', null), eb('drift', '!=', drift)])).execute();
        if (as !== null) await unseen.set({ driftAs: as }).where('drift', '=', drift).execute();
      }
      // Last: a crash before it has the same look made again, by number, which alone sees a double.
      await db.updateTable('adminium_outside_sends').set({ lookedAt: at }).where('id', '=', id).where('state', '=', 'sent').execute();
    },

    /** Somebody has seen to it: this drift is none any more. When it was last looked at stays. */
    async noDrift(id: string, drift: OutsideDrift): Promise<void> {
      await db.updateTable('adminium_outside_sends').set({ drift: null, driftAt: null }).where('id', '=', id).where('state', '=', 'sent').where('drift', '=', drift).execute();
    },

    /** A person has seen this very change outside, and it is right so. False: it is another one by now, or none. */
    async seeDrift(id: string, as: string, by: string, at: number): Promise<boolean> {
      const done = await db
        .updateTable('adminium_outside_sends')
        .set({ drift: null, driftAt: null, driftAs: null, driftSeen: as, driftSeenBy: by.slice(0, 200), driftSeenAt: at, updatedAt: at })
        .where('id', '=', id)
        .where('state', '=', 'sent')
        .where('driftAs', '=', as)
        .executeTakeFirst();
      return affected(done.numUpdatedRows) === 1;
    },

    // ─── Telling ────────────────────────────────────────────────────────────

    /** What a person has to know and was not told: stuck ones, drifts, creates without an answer since `slowBefore`, those tried five times (some nine hours), and what changed of a day that was left out (`…?`), which goes only with a yes. */
    async untold(channelId: string, slowBefore: number, limit: number): Promise<OutsideSend[]> {
      const rows = await sends(channelId)
        .where('toldAt', 'is', null)
        .where((eb) =>
          eb.or([
            eb('state', 'in', ['needs-you', 'closed-month']),
            eb.and([eb('state', '=', 'prepared'), eb('kind', '=', 'takings'), eb('source', 'like', '%?')]),
            eb.and([eb('state', '=', 'sent'), eb('drift', 'is not', null)]),
            eb.and([eb('state', '=', 'unsure'), eb('putAt', '<', slowBefore)]),
            eb.and([eb('state', '=', 'approved'), eb('tries', '>=', 5)]),
          ]),
        )
        .orderBy('id')
        .limit(limit)
        .execute();
      return rows.map(sendOf);
    },

    async markTold(ids: readonly string[], at: number): Promise<void> {
      if (ids.length > 0) await db.updateTable('adminium_outside_sends').set({ toldAt: at }).where('id', 'in', [...ids]).execute();
    },

    /** These, in no order. */
    async byIds(ids: readonly string[]): Promise<OutsideSend[]> {
      const out: OutsideSend[] = [];
      for (let at = 0; at < ids.length; at += 200) out.push(...(await db.selectFrom('adminium_outside_sends').selectAll().where('id', 'in', ids.slice(at, at + 200)).execute()).map(sendOf));
      return out;
    },

    /** What stands in each file of a channel: how many, and their sum, by kind and currency. */
    async inFiles(channelId: string): Promise<{ file: string; kind: string; currency: string; count: number; total: number }[]> {
      const [first] = await db.selectFrom('adminium_books_files').select('id').where('channelId', '=', channelId).limit(1).execute();
      if (first === undefined) return [];
      // `<file>:<line>`, and every id is as long as the next.
      const file = sql<string>`substr(${sql.ref('remoteId')}, 1, ${sql.lit(first.id.length)})`;
      const rows = await db
        .selectFrom('adminium_outside_sends')
        .select(['kind', 'currency', file.as('file'), (eb) => eb.fn.countAll().as('n'), (eb) => eb.fn.sum('total').as('total')])
        .where('channelId', '=', channelId)
        .where('state', '=', 'sent')
        .where('how', '=', 'file')
        .groupBy([file, 'kind', 'currency'])
        .execute();
      return rows.map((row) => ({ file: row.file, kind: row.kind, currency: row.currency, count: Number(row.n), total: Number(row.total) }));
    },

    /** A page of sends, the newest day first. `after`: the last one of the page before. `but`: those left out under these words are none. */
    async list(channelId: string, of: { but?: readonly string[]; states?: readonly OutsideSendState[]; kinds?: readonly string[]; drifted?: boolean; after?: { day: string; id: string } | null; limit: number }): Promise<OutsideSend[]> {
      let read = sends(channelId);
      if (of.states !== undefined) read = read.where('state', 'in', [...of.states]);
      if (of.kinds !== undefined) read = read.where('kind', 'in', [...of.kinds]);
      if (of.drifted === true) read = read.where('drift', 'is not', null);
      if (of.but !== undefined && of.but.length > 0) read = read.where(notUnder(of.but));
      const after = of.after;
      if (after != null) read = read.where((eb) => eb.or([eb('day', '<', after.day), eb.and([eb('day', '=', after.day), eb('id', '<', after.id)])]));
      return (await read.orderBy('day', 'desc').orderBy('id', 'desc').limit(of.limit).execute()).map(sendOf);
    },

    /** The one that arrived last. */
    async lastSent(channelId: string): Promise<OutsideSend | null> {
      const row = await sends(channelId).where('state', '=', 'sent').orderBy('sentAt', 'desc').orderBy('id', 'desc').limit(1).executeTakeFirst();
      return row === undefined ? null : sendOf(row);
    },

    /** How many creates have no known end. */
    async unanswered(channelId: string): Promise<number> {
      const row = await db.selectFrom('adminium_outside_sends').select((eb) => eb.fn.countAll().as('n')).where('channelId', '=', channelId).where('putAt', 'is not', null).where('remoteId', 'is', null).executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /** The database's own clock, which all its servers share. Null: SQLite, whose one server has no other. */
    async clock(): Promise<number | null> {
      if (meta.dialect === 'sqlite') return null;
      const read = meta.dialect === 'postgres' ? sql<{ at: unknown }>`select floor(extract(epoch from clock_timestamp()) * 1000) as at` : sql<{ at: unknown }>`select floor(unix_timestamp(now(3)) * 1000) as at`;
      return Number((await read.execute(db)).rows[0]!.at);
    },

    /** How many that arrived are no longer as they were. */
    async drifted(channelId: string): Promise<number> {
      const row = await db.selectFrom('adminium_outside_sends').select((eb) => eb.fn.countAll().as('n')).where('channelId', '=', channelId).where('state', '=', 'sent').where('drift', 'is not', null).executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /** How many sends stand where, without those left out under the words of `but`. */
    async counts(channelId: string, but: readonly string[] = []): Promise<Partial<Record<OutsideSendState, number>>> {
      const rows = await db
        .selectFrom('adminium_outside_sends')
        .select(['state', (eb) => eb.fn.countAll().as('n')])
        .where('channelId', '=', channelId)
        .$if(but.length > 0, (query) => query.where(notUnder(but)))
        .groupBy('state')
        .execute();
      return Object.fromEntries(rows.map((row) => [row.state, Number(row.n)]));
    },
  };
}
export type OutsideSendsRepo = ReturnType<typeof outsideSendsRepo>;
