// SPDX-License-Identifier: MIT
/**
 * ROWS A PAGE KEEPS ON THE PHONE, so that a page that opens without a signal
 * has something to show: the answers of a few named questions, each with the
 * moment it was heard ("as of 09:12").
 *
 * ─── Whose ──────────────────────────────────────────────────────────────────
 *
 * Every set of rows belongs to one worker's folder, one page, one install, one
 * connection and one PERSON. Opening the store as somebody throws away what
 * anybody else had there, whichever page it was for. `forgetKept()` is the
 * sign-out: everything goes, and a page still open in another tab writes
 * nothing more.
 *
 * Whose they are is compared each time they are used, with the person the
 * SERVER named last on this browser ({@link KEPT_FOR_COOKIE}). It names one
 * with the list of files a phone may keep, and takes the name back with every
 * sign-out and every sign-in as somebody else, whichever screen asked for it.
 * An app that signs out by its own call needs to know nothing of these rows.
 *
 * ─── How long ───────────────────────────────────────────────────────────────
 *
 * A set goes `hours` after it was heard, when the person's sign-in would have
 * ended, or when the page says it is finished with it (`until`), whichever is
 * first. A phone whose clock was turned back is not believed: everything goes.
 *
 * ─── What ends it ───────────────────────────────────────────────────────────
 *
 * The server's first word that this person may not: a 401, 403, 404 or 410
 * throws this page's rows away, and the page is told by the error itself.
 * Saves waiting to be sent (`openQueue`) are another store and stay.
 *
 * What is kept is not encrypted (a key on the same phone would protect
 * nothing): a phone that keeps somebody's list needs a screen lock.
 */

/** Whose rows, and of which page. */
export interface KeptOwner {
  /** The worker's folder: `/add-ons/`, or a staff side's mount. */
  scope: string;
  /** The page, as its own name. */
  page: string;
  /** The install's id: another copy at the same address is another owner. Empty where the server names none. */
  install: string;
  connection: string;
  person: string;
}

/** What the manifest's `offline` says of a page. */
export interface KeptLimits {
  /** How long an answer may be shown with nothing newer heard. */
  hours: number;
  /** The most rows of the page's, over all its questions together. */
  rows: number;
}

type Row = Record<string, unknown>;

/** The answer to one question, live or kept. */
export interface KeptAnswer<T extends object = Row> {
  rows: T[];
  /** Whether the server gave it just now. */
  live: boolean;
  /** When the server gave it, by the phone's clock. */
  asOf: Date;
  /** More rows than the page may keep: the first ones only. Never on a live answer. */
  cut: boolean;
}

/** One question's answer as it lies in the store. */
export interface KeptSet extends KeptOwner {
  id: string;
  name: string;
  rows: Row[];
  cut: boolean;
  /** When it was heard, and when it goes (ms). */
  at: number;
  goes: number;
}

/** What a page is drawn with before any row: one per page, so never two people's. */
export interface KeptFrame extends KeptOwner {
  id: string;
  data: unknown;
  /** What the person might read when it was written (a hash of the server's): changed, the page's rows are asked again. */
  rights?: string;
  at: number;
  goes: number;
}

/** Everything the store holds, handed to one change at a time. */
export interface KeptHeld {
  rows: readonly KeptSet[];
  frames: readonly KeptFrame[];
  /** `epoch` moves at each sign-out; `latest` is the last moment this phone was seen at. */
  clock: { id: 'clock'; epoch: number; latest: number };
}

export interface KeptStore {
  /** `none`: this browser keeps nothing. */
  readonly kind: 'phone' | 'none';
  /** The person the server named last on this browser; null once it took the name back. Left out where nobody can say (a test's store). */
  signedIn?(): string | null;
  /** Told whose rows or frame was written. */
  noted?(person: string): void;
  /** One change, alone: reads everything, and writes back what `work` answers. */
  change<T>(work: (held: KeptHeld) => { held?: Partial<KeptHeld>; answer: T }): Promise<T>;
}

const EMPTY: KeptHeld = { rows: [], frames: [], clock: { id: 'clock', epoch: 0, latest: 0 } };

/** A store in memory: for a test, never for a page (a page that keeps nothing says so). */
export function memoryKept(): KeptStore {
  let held = EMPTY;
  return {
    kind: 'phone',
    change: (work) => {
      const done = work(held);
      held = structuredClone({ ...held, ...done.held });
      return Promise.resolve(done.answer);
    },
  };
}

/** The store of a browser that has none: it answers nothing and takes nothing. */
export const noKept: KeptStore = { kind: 'none', change: (work) => Promise.resolve(work(EMPTY).answer) };

/** The database: one for the whole origin, so that a sign-out finds everything in one place. */
export const KEPT_DATABASE = 'adminium-kept';
const STORES = ['rows', 'frames', 'clock'] as const;

const answered = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('The phone could not read what it kept.'));
  });

export function indexedKept(factory: IDBFactory = indexedDB): KeptStore {
  let opening: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> => {
    opening ??= (async () => {
      const request = factory.open(KEPT_DATABASE, 1);
      request.onupgradeneeded = () => {
        for (const name of STORES) if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name, { keyPath: 'id' });
      };
      const base = await answered(request);
      // Deleted or raised from another tab: let go, and open again when next asked.
      base.onversionchange = () => {
        base.close();
        opening = null;
      };
      base.onclose = () => {
        opening = null;
      };
      return base;
    })();
    opening.catch(() => {
      opening = null;
    });
    return opening;
  };
  return {
    kind: 'phone',
    async change(work) {
      const base = await open();
      const tx = base.transaction([...STORES], 'readwrite');
      const settled = new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('The phone could not keep this.'));
      });
      // The transaction's end is waited for below; a fault before that is the one that is thrown.
      settled.catch(() => undefined);
      const [rows, frames, clocks] = await Promise.all([answered<KeptSet[]>(tx.objectStore('rows').getAll()), answered<KeptFrame[]>(tx.objectStore('frames').getAll()), answered<KeptHeld['clock'][]>(tx.objectStore('clock').getAll())]);
      const before: KeptHeld = { rows, frames, clock: clocks[0] ?? EMPTY.clock };
      const { held = {}, answer } = work(before);
      for (const name of ['rows', 'frames'] as const) {
        const after = held[name];
        if (after === undefined) continue;
        const stay = new Set(after.map((one) => one.id));
        for (const one of before[name]) if (!stay.has(one.id)) tx.objectStore(name).delete(one.id);
        const was = new Set<unknown>(before[name]);
        for (const one of after) if (!was.has(one)) tx.objectStore(name).put(one);
      }
      if (held.clock !== undefined) tx.objectStore('clock').put(held.clock);
      await settled;
      return answer;
    },
  };
}

/** Whose pages this browser may keep, as the server said it last: a person's id, in a cookie that scripts may read. */
export const KEPT_FOR_COOKIE = 'adminium_kept_for';
/** Says in `localStorage` that something is kept here, and for whom: a page that keeps nothing itself looks no further without it. */
export const KEPT_MARK = 'adminium-offline';

/** Whose pages this browser may keep now; null for nobody's. Only a page can ask: a worker reads no cookie. */
export function signedInHere(): string | null {
  const found = document.cookie.split(/;\s*/).find((one) => one.startsWith(`${KEPT_FOR_COOKIE}=`));
  if (found === undefined) return null;
  try {
    return decodeURIComponent(found.slice(KEPT_FOR_COOKIE.length + 1)) || null;
  } catch {
    return null;
  }
}
function noted(person: string): void {
  try {
    localStorage.setItem(KEPT_MARK, person);
  } catch {
    // The cookie still says whose they are.
  }
}

/** The phone's own store, or the one that keeps nothing where the browser has none. */
export function phoneKept(): KeptStore {
  try {
    if (typeof indexedDB !== 'undefined' && indexedDB !== null) return typeof document === 'undefined' ? indexedKept() : { ...indexedKept(), signedIn: signedInHere, noted };
  } catch {
    // A browser that refuses storage (some private windows).
  }
  return noKept;
}

const HOUR = 3_600_000;
/** A clock may be set right by this much without everything kept being thrown away. */
const CLOCK_SLACK = 5 * 60_000;
/** How long a question waits for the server before the kept answer is shown. */
const WAIT = 4_000;

const isOwners = (one: KeptOwner, owner: KeptOwner): boolean => one.scope === owner.scope && one.page === owner.page && one.install === owner.install && one.connection === owner.connection && one.person === owner.person;
/** Of the same page, at the install that was there before. */
const isFormers = (one: KeptOwner, owner: KeptOwner): boolean => one.scope === owner.scope && one.page === owner.page && one.install !== owner.install;

/** Somebody else is signed in here by now, or nobody: what was just heard may be theirs, and is not written under this name. */
const isAnothers = (store: KeptStore, owner: KeptOwner): boolean => store.signedIn !== undefined && store.signedIn() !== owner.person;

/** `held` without what is not the signed-in person's, as the server named them last. */
function theirs<T extends { rows: KeptSet[]; frames: KeptFrame[] }>(held: T, store: KeptStore): T {
  if (store.signedIn === undefined) return held;
  const person = store.signedIn();
  return { ...held, rows: held.rows.filter((one) => one.person === person), frames: held.frames.filter((one) => one.person === person) };
}

/** What may still be shown: nothing past its time, and nothing at all on a phone whose clock was turned back. */
function sound(held: KeptHeld, now: number): { rows: KeptSet[]; frames: KeptFrame[]; clock: KeptHeld['clock'] } {
  const turned = now < held.clock.latest - CLOCK_SLACK;
  const stays = (one: { at: number; goes: number }): boolean => !turned && one.goes > now && one.at <= now + CLOCK_SLACK;
  return { rows: held.rows.filter(stays), frames: held.frames.filter(stays), clock: { ...held.clock, latest: turned ? now : Math.max(held.clock.latest, now) } };
}

/**
 * Whether an answer ends what a page keeps: the server knows this person, or
 * this page, no more. Only Adminium's own word does, and that names its code:
 * a proxy that says 404 while the server restarts has said nothing about
 * anybody. (`INTERNAL` is what the clients call an answer without one.)
 */
export function endsKept(error: unknown): boolean {
  const { status, code } = error !== null && typeof error === 'object' ? (error as { status?: unknown; code?: unknown }) : {};
  return (status === 401 || status === 403 || status === 404 || status === 410) && typeof code === 'string' && code !== 'INTERNAL' && /^[A-Z][A-Z0-9_]+$/.test(code);
}

export interface KeptOptions {
  owner: KeptOwner;
  limits: KeptLimits;
  /** The phone's own clock. */
  now: () => Date;
  /**
   * Whether the page's worker holds what it needs to open without a signal,
   * and how long the sign-in could still stand (ms). Until it does, answers
   * pass through and are written only by `flush`: rows no page could show are
   * not kept.
   */
  ready: () => { left: number } | null;
  /** The tables whose rows may be kept, by short name. A question is named after its table (`guests`, `guests:42`): one of another table is answered and never kept. Left out, the caller sees to it. */
  reads?: readonly string[];
  store?: KeptStore;
  /** How long to wait for the server before the kept answer is shown (ms). */
  wait?: number;
}

export interface AskOptions<T extends object> {
  /** When this answer has served its purpose (a finished round, twelve hours on): it goes then, however long the page may keep. */
  until?: (rows: T[]) => Date | null;
  /** The live answer, when it comes after the kept one was shown. */
  late?: (answer: KeptAnswer<T>) => void;
}

export interface Kept {
  /** `none`: this phone keeps nothing, and the page says so. */
  kind(): 'phone' | 'none';
  /**
   * One question: the server's answer, kept for next time; or, with no answer
   * in time, the one kept last. Throws what the load threw when nothing is
   * kept, and always when the server said no.
   */
  ask<T extends object = Row>(name: string, load: () => Promise<T[]>, more?: AskOptions<T>): Promise<KeptAnswer<T>>;
  /** The kept answer alone; null when there is none that may still be shown. */
  read<T extends object = Row>(name: string): Promise<KeptAnswer<T> | null>;
  /** Everything of this page's thrown away: this owner's, never what the same page keeps for somebody else by now. */
  forget(): Promise<void>;
  /** Writes down what was heard before the page's worker was ready. */
  flush(): Promise<void>;
  /** Asks every question of this page again and keeps the answers (`late` is told them): after everything was thrown away under an open page. */
  again(): Promise<void>;
  /** The sign-outs this page knows of: those the phone had seen when it opened, or at {@link Kept.anew}; -1 on one that keeps nothing. */
  readonly epoch: Promise<number>;
  /** The sign-outs the phone has seen by now; null when it can't be read. Another number than `epoch`: emptied under this page, which writes nothing more. */
  seen(): Promise<number | null>;
  /**
   * Goes on from `seen`, when the phone was emptied and the server has named
   * this person since: read before the server was asked, so that a sign-out
   * while it answered still counts. False when it named anybody else, or nobody.
   */
  anew(seen: number): boolean;
  subscribe(listener: () => void): () => void;
}

export function openKept(options: KeptOptions): Kept {
  const { owner, limits } = options;
  const store = options.store ?? phoneKept();
  const now = (): number => options.now().getTime();
  const wait = options.wait ?? WAIT;
  let failed = store.kind === 'none';
  const listeners = new Set<() => void>();
  const failedNow = (is: boolean): void => {
    if (failed === is) return;
    failed = is;
    for (const listener of listeners) listener();
  };
  const idOf = (name: string): string => JSON.stringify([owner.scope, owner.page, owner.install, owner.connection, owner.person, name]);

  /** What the store held at the last sign-out this page knows of: a later one is not written past. */
  let epoch: Promise<number> = store
    .change((held) => {
      const { rows, frames, clock } = sound(held, now());
      return { held: { rows: rows.filter((one) => one.person === owner.person && !isFormers(one, owner)), frames: frames.filter((one) => one.person === owner.person), clock }, answer: clock.epoch };
    })
    .catch(() => {
      failedNow(true);
      return -1;
    });

  async function read<T extends object>(name: string): Promise<KeptAnswer<T> | null> {
    const known = await epoch;
    if (known === -1) return null;
    try {
      return await store.change((held) => {
        const left = theirs(sound(held, now()), store);
        const found = left.clock.epoch === known ? left.rows.find((one) => one.id === idOf(name)) : undefined;
        return { held: left, answer: found === undefined ? null : { rows: found.rows as T[], live: false, asOf: new Date(found.at), cut: found.cut } };
      });
    } catch {
      failedNow(true);
      return null;
    }
  }

  /** The last answers heard while the worker was still at work. */
  const early = new Map<string, () => Promise<void>>();
  /** What this page has asked, to be asked again. */
  const asked = new Map<string, () => Promise<void>>();
  /** Whether a question's rows may be kept at all. */
  const mayKeep = (name: string): boolean => {
    const table = name.split(':', 1)[0] ?? name;
    if (options.reads === undefined || options.reads.includes(table)) return true;
    console.warn(`[adminium] "${table}" is not one of this page's offline reads (${options.reads.join(', ')}): its rows are not kept. Name a question after its table.`);
    return false;
  };

  /** `since`: the count the question was asked under. An answer from before the phone was emptied is not written after it. */
  async function keep<T extends object>(name: string, rows: T[], at: number, until: Date | null, since: Promise<number>): Promise<void> {
    const ready = options.ready();
    if (ready === null) {
      early.set(name, () => keep(name, rows, at, until, since));
      return;
    }
    early.delete(name);
    const known = await since;
    if (known === -1) return;
    const goes = Math.min(at + limits.hours * HOUR, at + ready.left, until?.getTime() ?? Infinity);
    try {
      const written = await store.change((held) => {
        const left = sound(held, now());
        // Signed out meanwhile: nothing more is written, and the page says so.
        if (left.clock.epoch !== known || isAnothers(store, owner)) return { answer: false };
        // The server just answered, so this is the time it is.
        const clock = { ...left.clock, latest: now() };
        const others = left.rows.filter((one) => one.id !== idOf(name));
        if (goes <= now()) return { held: { ...left, rows: others, clock }, answer: true };
        const mine = others.filter((one) => isOwners(one, owner)).sort((a, b) => b.at - a.at);
        const kept = rows.slice(0, limits.rows);
        let room = limits.rows - kept.length;
        // The newest answers stay; one that no longer fits goes as a whole.
        const stay = new Set(mine.filter((one) => (one.rows.length <= room ? ((room -= one.rows.length), true) : false)).map((one) => one.id));
        const set: KeptSet = { ...owner, id: idOf(name), name, rows: kept as Row[], cut: kept.length < rows.length, at, goes };
        return { held: { ...left, rows: [...others.filter((one) => !isOwners(one, owner) || stay.has(one.id)), set], clock }, answer: true };
      });
      if (written) store.noted?.(owner.person);
      // An answer of before says nothing about what is kept since.
      if (since === epoch) failedNow(!written);
    } catch {
      failedNow(true);
    }
  }

  async function forget(): Promise<void> {
    early.clear();
    await store
      .change((held) => ({ held: { rows: held.rows.filter((one) => !isOwners(one, owner)), frames: held.frames.filter((one) => !isOwners(one, owner)) }, answer: undefined }))
      .catch(() => undefined);
  }

  return {
    kind: () => (failed ? 'none' : 'phone'),
    read,
    forget,
    async flush() {
      if (options.ready() === null) return;
      const all = [...early.values()];
      early.clear();
      for (const write of all) await write();
    },
    get epoch() {
      return epoch;
    },
    seen: () => store.change((held) => ({ answer: held.clock.epoch })).catch(() => null),
    anew(seen) {
      if (store.signedIn?.() !== owner.person) return false;
      epoch = Promise.resolve(seen);
      failedNow(false);
      return true;
    },
    async again() {
      await Promise.all([...asked.values()].map((ask) => ask().catch(() => undefined)));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async ask<T extends object>(name: string, load: () => Promise<T[]>, more: AskOptions<T> = {}): Promise<KeptAnswer<T>> {
      if (!mayKeep(name)) return { rows: await load(), live: true, asOf: new Date(now()), cut: false };
      const heard = async (): Promise<KeptAnswer<T>> => {
        const since = epoch;
        try {
          const rows = await load();
          const at = now();
          await keep(name, rows, at, more.until?.(rows) ?? null, since);
          return { rows, live: true, asOf: new Date(at), cut: false };
        } catch (error) {
          if (endsKept(error)) {
            asked.delete(name);
            await forget();
          }
          throw error;
        }
      };
      asked.set(name, async () => {
        // Asked for its rows' sake, whether or not anybody listens for them.
        const answer = await heard();
        more.late?.(answer);
      });
      const live = heard();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const slow = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), wait);
      });
      try {
        const first = await Promise.race([live, slow]);
        if (first !== null) return first;
      } catch (error) {
        if (endsKept(error)) throw error;
        const held = await read<T>(name);
        if (held === null) throw error;
        return held;
      } finally {
        clearTimeout(timer);
      }
      const held = await read<T>(name);
      if (held === null) return live;
      live.then((answer) => more.late?.(answer)).catch(() => undefined);
      return held;
    },
  };
}

/* ─── The frame ─── */

/**
 * What a page is drawn with before any row, kept for one page: who it is for
 * and the few facts it can't be drawn without. Never a token, a key or an
 * address: whoever holds the phone reads it.
 *
 * `undefined` leaves what is kept as it is and only says that it still stands:
 * a page whose newer version waits is drawn with what belongs to the older one.
 *
 * Answers `narrowed` when what the person may read has changed since the last
 * one (`rights`): the page's rows went with it, today's and yesterday's, and
 * are asked again. A sign-out since `epoch` leaves nothing to write.
 */
export async function keepFrame(owner: KeptOwner, data: unknown, limits: Pick<KeptLimits, 'hours'>, left: number, now: Date, store: KeptStore = phoneKept(), more: { epoch?: number; rights?: string | undefined } = {}): Promise<false | 'kept' | 'narrowed'> {
  const at = now.getTime();
  const goes = Math.min(at + limits.hours * HOUR, at + left);
  if (store.kind === 'none' || goes <= at) return false;
  try {
    const written = await store.change<false | 'kept' | 'narrowed'>((held) => {
      const { rows, frames, clock } = sound(held, at);
      if ((more.epoch !== undefined && clock.epoch !== more.epoch) || isAnothers(store, owner)) return { answer: false };
      const id = JSON.stringify([owner.scope, owner.page]);
      const before = frames.find((one) => one.id === id && isOwners(one, owner));
      const narrowed = before !== undefined && before.rights !== more.rights;
      const stays = (one: KeptSet): boolean => one.person === owner.person && !isFormers(one, owner) && !(narrowed && isOwners(one, owner));
      if (data === undefined && before === undefined) return { answer: false };
      return {
        held: { rows: rows.filter(stays), frames: [...frames.filter((one) => one.person === owner.person && one.id !== id), { ...owner, id, data: data ?? before?.data, ...(more.rights === undefined ? {} : { rights: more.rights }), at, goes }], clock: { ...clock, latest: at } },
        answer: narrowed ? 'narrowed' : 'kept',
      };
    });
    if (written !== false) store.noted?.(owner.person);
    return written;
  } catch {
    return false;
  }
}

/** The frame kept for a page, for the person the server named last; null when there is none that may still be shown. Anybody else's goes. */
export async function openFrame(scope: string, page: string, now: Date, store: KeptStore = phoneKept()): Promise<KeptFrame | null> {
  try {
    return await store.change((held) => {
      const left = theirs(sound(held, now.getTime()), store);
      return { held: left, answer: left.frames.find((one) => one.id === JSON.stringify([scope, page])) ?? null };
    });
  } catch {
    return null;
  }
}

/* ─── The end ─── */

/** Everything kept on this phone thrown away, whoever it was for: the sign-out. Pages still open write nothing more. */
export async function forgetKept(store: KeptStore = phoneKept()): Promise<void> {
  try {
    localStorage.removeItem(KEPT_MARK);
  } catch {
    // Nothing to take back.
  }
  await store.change((held) => ({ held: { rows: [], frames: [], clock: { ...held.clock, epoch: held.clock.epoch + 1 } }, answer: undefined })).catch(() => undefined);
}

/** Every kept row and page thrown away but those `stays` answers true for. Answers how many are left. */
export async function keepWhere(stays: (one: KeptOwner) => boolean, store: KeptStore = phoneKept()): Promise<number> {
  return await store
    .change((held) => {
      const [rows, frames] = [held.rows.filter(stays), held.frames.filter(stays)];
      return { held: { rows, frames }, answer: rows.length + frames.length };
    })
    .catch(() => 0);
}

/** Everything of anybody but `person` thrown away: somebody else has signed in on this phone. */
export async function keepOnly(person: string, store: KeptStore = phoneKept()): Promise<void> {
  await keepWhere((one) => one.person === person, store);
}
