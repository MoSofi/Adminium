// SPDX-License-Identifier: MIT
/**
 * ROWS A PAGE KEEPS ON THE PHONE, so that a page that opens without a signal
 * has something to show: the answers of a few named questions, each with the
 * moment it was heard ("as of 09:12").
 *
 * ─── Whose ──────────────────────────────────────────────────────────────────
 *
 * Every set of rows belongs to one worker's folder, one page or install, one
 * connection and one PERSON. Opening the store as somebody throws away what
 * anybody else had there, whichever page it was for. `forgetKept()` is the
 * sign-out: everything goes, and a page still open in another tab writes
 * nothing more.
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
  /** The page or install, as its own name. */
  page: string;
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

/** The phone's own store, or the one that keeps nothing where the browser has none. */
export function phoneKept(): KeptStore {
  try {
    if (typeof indexedDB !== 'undefined' && indexedDB !== null) return indexedKept();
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

const isOwners = (one: KeptOwner, owner: KeptOwner): boolean => one.scope === owner.scope && one.page === owner.page && one.connection === owner.connection && one.person === owner.person;

/** What may still be shown: nothing past its time, and nothing at all on a phone whose clock was turned back. */
function sound(held: KeptHeld, now: number): { rows: KeptSet[]; frames: KeptFrame[]; clock: KeptHeld['clock'] } {
  const turned = now < held.clock.latest - CLOCK_SLACK;
  const stays = (one: { at: number; goes: number }): boolean => !turned && one.goes > now && one.at <= now + CLOCK_SLACK;
  return { rows: held.rows.filter(stays), frames: held.frames.filter(stays), clock: { ...held.clock, latest: turned ? now : Math.max(held.clock.latest, now) } };
}

/** The status of an answer that ends what a page keeps: the server knows this person, or this page, no more. */
export function endsKept(error: unknown): boolean {
  const status = error !== null && typeof error === 'object' ? (error as { status?: unknown }).status : undefined;
  return status === 401 || status === 403 || status === 404 || status === 410;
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
  /** Everything of this page's thrown away. */
  forget(): Promise<void>;
  /** Writes down what was heard before the page's worker was ready. */
  flush(): Promise<void>;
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
  const idOf = (name: string): string => JSON.stringify([owner.scope, owner.page, owner.connection, owner.person, name]);

  /** What the store held at the last sign-out this page knows of: a later one is not written past. */
  const epoch: Promise<number> = store
    .change((held) => {
      const { rows, frames, clock } = sound(held, now());
      return { held: { rows: rows.filter((one) => one.person === owner.person), frames: frames.filter((one) => one.person === owner.person), clock }, answer: clock.epoch };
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
        const left = sound(held, now());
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

  async function keep<T extends object>(name: string, rows: T[], at: number, until: Date | null): Promise<void> {
    const ready = options.ready();
    if (ready === null) {
      early.set(name, () => keep(name, rows, at, until));
      return;
    }
    early.delete(name);
    const known = await epoch;
    if (known === -1) return;
    const goes = Math.min(at + limits.hours * HOUR, at + ready.left, until?.getTime() ?? Infinity);
    try {
      await store.change((held) => {
        const left = sound(held, now());
        // Signed out meanwhile: nothing more is written.
        if (left.clock.epoch !== known) return { answer: undefined };
        // The server just answered, so this is the time it is.
        const clock = { ...left.clock, latest: now() };
        const others = left.rows.filter((one) => one.id !== idOf(name));
        if (goes <= now()) return { held: { ...left, rows: others, clock }, answer: undefined };
        const mine = others.filter((one) => isOwners(one, owner)).sort((a, b) => b.at - a.at);
        const kept = rows.slice(0, limits.rows);
        let room = limits.rows - kept.length;
        // The newest answers stay; one that no longer fits goes as a whole.
        const stay = new Set(mine.filter((one) => (one.rows.length <= room ? ((room -= one.rows.length), true) : false)).map((one) => one.id));
        const set: KeptSet = { ...owner, id: idOf(name), name, rows: kept as Row[], cut: kept.length < rows.length, at, goes };
        return { held: { ...left, rows: [...others.filter((one) => !isOwners(one, owner) || stay.has(one.id)), set], clock }, answer: undefined };
      });
      failedNow(false);
    } catch {
      failedNow(true);
    }
  }

  async function forget(): Promise<void> {
    early.clear();
    await store
      .change((held) => ({ held: { rows: held.rows.filter((one) => !isOwners(one, owner)), frames: held.frames.filter((one) => one.scope !== owner.scope || one.page !== owner.page) }, answer: undefined }))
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
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async ask<T extends object>(name: string, load: () => Promise<T[]>, more: AskOptions<T> = {}): Promise<KeptAnswer<T>> {
      const live = (async (): Promise<KeptAnswer<T>> => {
        try {
          const rows = await load();
          const at = now();
          await keep(name, rows, at, more.until?.(rows) ?? null);
          return { rows, live: true, asOf: new Date(at), cut: false };
        } catch (error) {
          if (endsKept(error)) await forget();
          throw error;
        }
      })();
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
 */
export async function keepFrame(owner: KeptOwner, data: unknown, limits: Pick<KeptLimits, 'hours'>, left: number, now: Date, store: KeptStore = phoneKept()): Promise<boolean> {
  const at = now.getTime();
  const goes = Math.min(at + limits.hours * HOUR, at + left);
  if (store.kind === 'none' || goes <= at) return false;
  try {
    return await store.change((held) => {
      const { rows, frames, clock } = sound(held, at);
      const id = JSON.stringify([owner.scope, owner.page]);
      const before = frames.find((one) => one.id === id && one.person === owner.person);
      if (data === undefined && before === undefined) return { answer: false };
      return {
        held: { rows: rows.filter((one) => one.person === owner.person), frames: [...frames.filter((one) => one.person === owner.person && one.id !== id), { ...owner, id, data: data ?? before?.data, at, goes }], clock: { ...clock, latest: at } },
        answer: true,
      };
    });
  } catch {
    return false;
  }
}

/** The frame kept for a page, whoever it is for; null when there is none that may still be shown. */
export async function openFrame(scope: string, page: string, now: Date, store: KeptStore = phoneKept()): Promise<KeptFrame | null> {
  try {
    return await store.change((held) => {
      const left = sound(held, now.getTime());
      return { held: left, answer: left.frames.find((one) => one.id === JSON.stringify([scope, page])) ?? null };
    });
  } catch {
    return null;
  }
}

/* ─── The end ─── */

/** Everything kept on this phone thrown away, whoever it was for: the sign-out. Pages still open write nothing more. */
export async function forgetKept(store: KeptStore = phoneKept()): Promise<void> {
  await store.change((held) => ({ held: { rows: [], frames: [], clock: { ...held.clock, epoch: held.clock.epoch + 1 } }, answer: undefined })).catch(() => undefined);
}

/** Every kept row and page thrown away but those `stays` answers true for. */
export async function keepWhere(stays: (one: KeptOwner) => boolean, store: KeptStore = phoneKept()): Promise<void> {
  await store.change((held) => ({ held: { rows: held.rows.filter(stays), frames: held.frames.filter(stays) }, answer: undefined })).catch(() => undefined);
}

/** Everything of anybody but `person` thrown away: somebody else has signed in on this phone. */
export async function keepOnly(person: string, store: KeptStore = phoneKept()): Promise<void> {
  await keepWhere((one) => one.person === person, store);
}
