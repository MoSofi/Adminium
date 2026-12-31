// SPDX-License-Identifier: MIT
/**
 * The offline queue, against a server that is a few maps and a switch for the
 * signal. What matters: a save made with no signal is sent once the signal is
 * back, in the order made, exactly once (its retry key, its files sent once);
 * a refused line does not stop the rest; files stay on the phone until sent.
 */
import { describe, expect, it } from 'vitest';

import { heldBytes, heldIn, latest, memoryStore, notYet, openQueue, queueView, type QueueLine, type QueueSaved, type QueueSession, type Row } from '../../src/offline.js';

/** The two errors an app's own session throws, as the queue reads them: by shape. */
class StaffError extends Error {
  override readonly name = 'StaffError';
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}
class LostReply extends Error {
  override readonly name = 'LostReply';
}

type Table = Map<number, Row>;

/** A server with tables, retry keys, `seen`, and files; `signal` off makes every call fail as a dropped line does. */
function fakeServer() {
  const tables = new Map<string, Table>();
  const files = new Map<string, { bytes: number; held: boolean }>();
  const calls: string[] = [];
  let next = 1;
  let fileNo = 1;
  const state = {
    signal: true,
    /** The next create's answer is lost on its way back (the row IS made). */
    loseNextReply: false,
    /** Refuse creates on this table, as a rule would. */
    refuse: new Set<string>(),
    /** Answer the next creates with this, whatever the table (a session gone, a full minute): then as usual. */
    notNow: [] as StaffError[],
    /** As the real server: a create naming a file a row already holds is refused before its key is looked at. */
    fileFirst: false,
    /** Throw this from the next lists (a full minute on the read after a refusal). */
    listNotNow: [] as StaffError[],
  };
  const table = (name: string): Table => {
    let found = tables.get(name);
    if (found === undefined) tables.set(name, (found = new Map()));
    return found;
  };
  const reach = (what: string): void => {
    calls.push(what);
    if (!state.signal) throw new LostReply('no signal');
  };
  const session: QueueSession = {
    connectionId: 'con_1',
    now: () => new Date('2026-08-05T10:52:00.000Z'),
    async create(ref: string, values: Row, key: string): Promise<QueueSaved> {
      reach(`create ${ref}`);
      const notNow = state.notNow.shift();
      if (notNow !== undefined) return { state: 'refused', error: notNow };
      if (state.refuse.has(ref)) return { state: 'refused', error: new StaffError(422, 'VALIDATION', 'refused', { fields: { job_id: { code: 'not-allowed' } } }) };
      const rows = table(ref);
      if (state.fileFirst && Object.values(values).some((value) => (Array.isArray(value) ? value : [value]).some((id) => typeof id === 'string' && files.get(id)?.held === true))) {
        return { state: 'refused', error: new StaffError(422, 'VALIDATION', 'file held', { fields: { photo: { code: 'file-held' } } }) };
      }
      // The server keeps a keyed hash of the retry key, never the key itself.
      const made = [...rows.values()].find((row) => row['retry_key'] === `hash:${key}`);
      if (made !== undefined) return { state: 'saved', row: made };
      for (const value of Object.values(values)) for (const id of Array.isArray(value) ? value : [value]) if (typeof id === 'string' && files.has(id)) files.get(id)!.held = true;
      const row: Row = { ...values, id: next++, retry_key: `hash:${key}` };
      rows.set(row['id'] as number, row);
      if (state.loseNextReply) {
        state.loseNextReply = false;
        return { state: 'unknown' };
      }
      return { state: 'saved', row };
    },
    async update(ref: string, id: unknown, values: Row, more: { seen?: Row } = {}): Promise<QueueSaved> {
      reach(`update ${ref} ${String(id)}`);
      const row = table(ref).get(Number(id));
      if (row === undefined) return { state: 'refused', error: new StaffError(404, 'NOT_FOUND', 'gone') };
      if (Object.entries(more.seen ?? {}).some(([column, value]) => row[column] !== value)) return { state: 'refused', error: new StaffError(409, 'ROW_CHANGED', 'changed') };
      Object.assign(row, values);
      return { state: 'saved', row };
    },
    async act(ref: string, id: unknown, _action: string, from: string, more: { values?: Row } = {}): Promise<QueueSaved> {
      reach(`act ${ref} ${String(id)}`);
      const row = table(ref).get(Number(id));
      if (row === undefined || row['state'] !== from) return { state: 'refused', error: new StaffError(409, 'STATE_MOVE_REFUSED', 'moved') };
      Object.assign(row, more.values ?? {}, { state: 'sent' });
      return { state: 'saved', row };
    },
    async get(ref: string, id: unknown): Promise<Row | null> {
      reach(`get ${ref} ${String(id)}`);
      return table(ref).get(Number(id)) ?? null;
    },
    async list(ref: string, q: { where?: unknown } = {}) {
      reach(`list ${ref}`);
      const notNow = state.listNotNow.shift();
      if (notNow !== undefined) throw notNow;
      const where = q.where as { column: string; value: unknown } | undefined;
      const rows = [...table(ref).values()].filter((row) => where === undefined || row[where.column] === where.value);
      return { rows };
    },
    async call<T>(method: string, path: string, body?: unknown): Promise<T> {
      reach(`${method} ${path.split('?')[0]!}`);
      if (method === 'POST' && path.startsWith('/files?')) {
        const id = `file_${String(fileNo++).padStart(4, '0')}`;
        files.set(id, { bytes: (body as Blob).size, held: false });
        return { data: { id } } as T;
      }
      if (method === 'DELETE' && path.startsWith('/files/')) {
        const id = decodeURIComponent(path.slice(7));
        if (files.get(id)?.held === true) throw new StaffError(409, 'FILE_HELD', 'held');
        files.delete(id);
        return null as T;
      }
      throw new Error(`no door ${method} ${path}`);
    },
  };
  return { session, tables, table, files, calls, state };
}

/** Wait, briefly, for something another turn of the loop brings about. */
async function until(holds: () => Promise<boolean>): Promise<void> {
  for (let turn = 0; turn < 200; turn += 1) {
    if (await holds()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error('never came');
}

let keys = 0;
const makeKey = (): string => `Key${String((keys += 1)).padStart(29, '0')}`;

function setUp() {
  const server = fakeServer();
  const store = memoryStore();
  const queue = openQueue({ session: server.session, store, online: () => server.state.signal, makeKey, today: () => '2026-08-05' });
  return { server, store, queue };
}

const tick = (id: number, on = true) => ({ kind: 'tick', op: { type: 'update' as const, table: 'job_visits', id, values: { tick_done: on } } });

describe('the offline queue', () => {
  it('sends a save at once when there is signal, and answers the row', async () => {
    const { server, queue } = setUp();
    const made = await queue.add({ kind: 'snag', op: { type: 'create', table: 'snags', values: { text: 'Scuffed panel' }, key: 'SnagKey0000000000000000000000001' } });
    expect(made.state).toBe('sent');
    expect(made.line.row?.['text']).toBe('Scuffed panel');
    expect(server.table('snags').size).toBe(1);
    expect(queueView(queue.lines()).pill).toEqual({ kind: 'none' });
  });

  it('keeps saves made with no signal and sends them in the order made when it comes back', async () => {
    const { server, queue } = setUp();
    server.table('job_visits').set(7, { id: 7, tick_arrived: false, tick_done: false });
    server.state.signal = false;
    const rounds: { sent: number; refused: number }[] = [];
    queue.onRound((round) => rounds.push(round));
    const first = await queue.add({ kind: 'tick', op: { type: 'update', table: 'job_visits', id: 7, values: { tick_arrived: true } } });
    const second = await queue.add(tick(7));
    const third = await queue.add({ kind: 'snag', op: { type: 'create', table: 'snags', values: { text: 'Gap' }, key: 'SnagKey0000000000000000000000002' } });
    expect([first.state, second.state, third.state]).toEqual(['kept', 'kept', 'kept']);
    expect(queueView(queue.lines()).pill).toEqual({ kind: 'waiting', n: 3, sending: false });
    expect(queue.offline()).toBe(true);
    // Nothing reached the server while there was no signal.
    expect(server.table('job_visits').get(7)?.['tick_done']).toBe(false);
    server.state.signal = true;
    server.calls.length = 0;
    await queue.send();
    expect(server.calls).toEqual(['update job_visits 7', 'update job_visits 7', 'create snags']);
    expect(queue.lines().map((line) => line.state)).toEqual(['sent', 'sent', 'sent']);
    expect(rounds).toEqual([{ sent: 3, refused: 0 }]);
    expect(queueView(queue.lines()).pill).toEqual({ kind: 'none' });
  });

  it('sends a create once for its retry key, even when the first answer was lost', async () => {
    const { server, queue } = setUp();
    server.state.loseNextReply = true;
    const kept = await queue.add({ kind: 'fill', op: { type: 'create', table: 'fuel_fills', values: { litres: 41.2 }, key: 'FillKey0000000000000000000000001' } });
    // The row was made, but the phone heard nothing: it keeps the line, with the same key.
    expect(kept.state).toBe('kept');
    expect(server.table('fuel_fills').size).toBe(1);
    await queue.send();
    expect(server.table('fuel_fills').size).toBe(1);
    expect(queue.lines()[0]?.state).toBe('sent');
    expect(queue.lines()[0]?.row?.['id']).toBe([...server.table('fuel_fills').keys()][0]);
  });

  it("keeps going after a refused line, and a line that named the refused one's row is refused in its turn", async () => {
    const { server, queue } = setUp();
    server.state.signal = false;
    server.state.refuse.add('time_sheets');
    const sheet = await queue.add({ kind: 'sheet', op: { type: 'create', table: 'time_sheets', values: { week_of: '2026-08-03' }, key: 'SheetKey000000000000000000000001' } });
    await queue.add({ kind: 'day', op: { type: 'create', table: 'time_sheet_lines', values: { sheet_id: { $line: sheet.line.id }, hours: 7 }, key: 'DayKey00000000000000000000000001' } });
    await queue.add({ kind: 'snag', op: { type: 'create', table: 'snags', values: { text: 'Later, and fine' }, key: 'SnagKey0000000000000000000000003' } });
    server.state.signal = true;
    await queue.send();
    const [a, b, c] = queue.lines();
    expect([a?.state, b?.state, c?.state]).toEqual(['refused', 'refused', 'sent']);
    expect(b?.refusal).toMatchObject({ code: 'NEEDED_REFUSED', needed: sheet.line.id });
    expect(server.table('time_sheet_lines').size).toBe(0);
    expect(server.table('snags').size).toBe(1);
    // Refused lines stay, counted, at the top of the list until removed.
    const view = queueView(queue.lines());
    expect(view.pill).toEqual({ kind: 'refused', n: 2, sending: false });
    expect(view.shown.map((line) => line.kind)).toEqual(['sheet', 'day', 'snag']);
    expect(view.number(c!)).toBe(3);
  });

  it("names an earlier line's row once it is sent: a week made on the phone, then its day", async () => {
    const { server, queue } = setUp();
    server.state.signal = false;
    const sheet = await queue.add({ kind: 'sheet', op: { type: 'create', table: 'time_sheets', values: { week_of: '2026-08-03', state: 'open' }, key: 'SheetKey000000000000000000000002' } });
    await queue.add({ kind: 'day', op: { type: 'create', table: 'time_sheet_lines', values: { sheet_id: { $line: sheet.line.id }, hours: 7 }, key: 'DayKey00000000000000000000000002' } });
    await queue.add({ kind: 'send', op: { type: 'act', table: 'time_sheets', id: { $line: sheet.line.id }, action: 'send', from: 'open' } });
    server.state.signal = true;
    await queue.send();
    const sheetId = [...server.table('time_sheets').keys()][0]!;
    expect([...server.table('time_sheet_lines').values()][0]?.['sheet_id']).toBe(sheetId);
    expect(server.table('time_sheets').get(sheetId)?.['state']).toBe('sent');
  });

  it("keeps a change's `seen`: a snag put right by somebody else meanwhile is refused, not written over", async () => {
    const { server, queue } = setUp();
    server.table('snags').set(2, { id: 2, state: 'waiting-part' });
    server.state.signal = false;
    await queue.add({ kind: 'put-right', op: { type: 'update', table: 'snags', id: 2, values: { state: 'put-right', put_right_note: 'New top' }, seen: { state: 'waiting-part' } } });
    server.table('snags').get(2)!['state'] = 'put-right';
    server.table('snags').get(2)!['put_right_note'] = 'Office did it';
    server.state.signal = true;
    await queue.send();
    expect(queue.lines()[0]?.state).toBe('refused');
    expect(queue.lines()[0]?.refusal?.code).toBe('ROW_CHANGED');
    expect(server.table('snags').get(2)?.['put_right_note']).toBe('Office did it');
  });

  it('reads a change back before sending it again: one that went before the phone heard is done', async () => {
    const { server, store } = setUp();
    server.table('snags').set(3, { id: 3, state: 'put-right', put_right_note: 'Fixed' });
    // A line the app was closed on while it was being sent: tried once.
    const line: QueueLine = {
      id: 'line-1',
      seq: 1,
      madeAt: '2026-08-05T10:00:00.000Z',
      kind: 'put-right',
      op: { type: 'update', table: 'snags', id: 3, values: { state: 'put-right', put_right_note: 'Fixed' }, seen: { state: 'open' } },
      meta: {},
      state: 'sending',
      tries: 1,
      uploaded: {},
      dropOnRefusal: [],
      kept: true,
      quiet: false,
      sentAt: null,
      row: null,
      refusal: null,
      follow: 'none',
    };
    await store.put(line);
    const again = openQueue({ session: server.session, store, online: () => true, makeKey, today: () => '2026-08-05' });
    await again.send();
    expect(again.lines()[0]?.state).toBe('sent');
    expect(server.calls.filter((call) => call.startsWith('update'))).toEqual([]);
  });

  it("keeps files on the phone until sent, sends each once, and the phone's copies go once the row has them", async () => {
    const { server, store, queue } = setUp();
    const send = queue.fetchFor(async () => {
      throw new Error("the kit's upload must not reach the server");
    });
    const kept = await send('/api/v1/files?connectionId=con_1&table=crm_sign_offs&column=photos&filename=photo.jpg', { method: 'POST', body: new Blob(['jpeg-bytes'], { type: 'image/jpeg' }), headers: { 'content-type': 'image/jpeg' } });
    expect(kept.status).toBe(201);
    const photo = ((await kept.json()) as { data: { id: string } }).data.id;
    const signature = await queue.hold(new Blob(['png'], { type: 'image/png' }), { table: 'crm_sign_offs', column: 'signature', name: 'signature.png' });
    expect(photo.startsWith('phone_')).toBe(true);
    expect(server.files.size).toBe(0);
    server.state.signal = false;
    await queue.add({ kind: 'sign-off', op: { type: 'create', table: 'sign_offs', values: { visit_id: 7, signature, photos: [photo] }, key: 'SignKey0000000000000000000000001' }, dropOnRefusal: ['signature'] });
    // A file a waiting line names is not the kit's to throw away.
    expect((await send(`/api/v1/files/${photo}`, { method: 'DELETE' })).status).toBe(409);
    server.state.signal = true;
    // The first answer is lost: the files are not sent a second time, and one row is made.
    server.state.loseNextReply = true;
    await queue.send();
    await queue.send();
    expect(server.files.size).toBe(2);
    const row = [...server.table('sign_offs').values()][0]!;
    expect(server.table('sign_offs').size).toBe(1);
    expect([String(row['signature']).startsWith('file_'), (row['photos'] as string[]).every((id) => id.startsWith('file_'))]).toEqual([true, true]);
    expect(await store.fileIds()).toEqual([]);
  });

  it("refused: throws the server's copies away, drops the signature, keeps the photos on the phone until the line is removed", async () => {
    const { server, store, queue } = setUp();
    server.state.refuse.add('sign_offs');
    const signature = await queue.hold(new Blob(['png'], { type: 'image/png' }), { table: 'crm_sign_offs', column: 'signature', name: 'signature.png' });
    const photo = await queue.hold(new Blob(['jpeg'], { type: 'image/jpeg' }), { table: 'crm_sign_offs', column: 'photos', name: 'photo.jpg' });
    server.state.signal = false;
    await queue.add({ kind: 'sign-off', op: { type: 'create', table: 'sign_offs', values: { visit_id: 7, signer_name: 'Yusuf Demir', signature, photos: [photo] }, key: 'SignKey0000000000000000000000002' }, dropOnRefusal: ['signature'] });
    server.state.signal = true;
    await queue.send();
    const line = queue.lines()[0]!;
    expect(line.state).toBe('refused');
    // No stray file on the server.
    expect(server.files.size).toBe(0);
    expect(server.calls.filter((call) => call.startsWith('DELETE'))).toHaveLength(2);
    expect(heldIn(line.op.type === 'create' ? line.op.values : {})).toEqual([photo]);
    expect(await store.fileIds()).toEqual([photo]);
    expect(await queue.remove(line.id)).toBe(true);
    expect(await store.fileIds()).toEqual([]);
  });

  it('a session gone (401), a full minute (429) or a stale token is not a refusal: the line waits and keeps the signature', async () => {
    const { server, store, queue } = setUp();
    const signature = await queue.hold(new Blob(['png'], { type: 'image/png' }), { table: 'crm_sign_offs', column: 'signature', name: 'signature.png' });
    server.state.notNow.push(new StaffError(401, 'UNAUTHENTICATED', 'signed out'), new StaffError(429, 'RATE_LIMITED', 'slow down'), new StaffError(403, 'CSRF_FAILED', 'stale'));
    await queue.add({ kind: 'sign-off', op: { type: 'create', table: 'sign_offs', values: { visit_id: 7, signer_name: 'Yusuf Demir', signature }, key: 'SignKey0000000000000000000000009' }, dropOnRefusal: ['signature'] });
    // Tried when added (401), then twice more (429, the stale token): each time it waits.
    for (let round = 0; round < 3; round += 1) {
      if (round > 0) await queue.send();
      const line = queue.lines()[0]!;
      expect(line.state, `round ${String(round)}`).toBe('waiting');
      expect(heldIn(line.op.type === 'create' ? line.op.values : {}), `round ${String(round)}`).toEqual([signature]);
      expect(queue.busy()).toBe(true);
    }
    // The file went up once, before the first try, and is not sent again.
    expect(server.calls.filter((call) => call.startsWith('POST'))).toHaveLength(1);
    await queue.send();
    expect(queue.lines()[0]?.state).toBe('sent');
    expect(server.table('sign_offs').size).toBe(1);
    expect(await store.fileIds()).toEqual([]);
    // A refusal that IS a no still refuses.
    expect([401, 408, 429].map((status) => notYet(new StaffError(status, 'X', 'x')))).toEqual([true, true, true]);
    expect([notYet(new StaffError(403, 'FORBIDDEN', 'x')), notYet(new StaffError(409, 'ROW_CHANGED', 'x')), notYet(new StaffError(422, 'VALIDATION', 'x'))]).toEqual([false, false, false]);
  });

  it("counts a hidden line still to send as busy: signing out would throw away a refused sign-off's record", async () => {
    const { server, queue } = setUp();
    server.state.signal = false;
    await queue.add({ kind: 'refused-record', quiet: true, op: { type: 'create', table: 'refused_sign_offs', values: { visit_id: 7 }, key: 'RecordKey00000000000000000000009' } });
    expect(queueView(queue.lines()).waiting).toBe(0);
    expect(queue.busy()).toBe(true);
    server.state.signal = true;
    await queue.send();
    expect(queue.busy()).toBe(false);
  });

  it('lets the app write a line of its own after a refusal: sent next, before the lines behind', async () => {
    const server = fakeServer();
    server.state.refuse.add('sign_offs');
    const queue = openQueue({
      session: server.session,
      store: memoryStore(),
      online: () => server.state.signal,
      makeKey,
      today: () => '2026-08-05',
      afterRefused: async (line, session) => {
        const snags = await session.list('snags');
        return { meta: { snag: snags.rows[0]?.['text'] }, lines: [{ kind: 'refused-record', quiet: true, op: { type: 'create', table: 'refused_sign_offs', values: { visit_id: line.meta['visit'] }, key: 'RecordKey00000000000000000000001' } }] };
      },
    });
    server.table('snags').set(10, { id: 10, text: 'Floor boxes not fixed down in bay 3' });
    server.state.signal = false;
    await queue.add({ kind: 'sign-off', meta: { visit: 7 }, op: { type: 'create', table: 'sign_offs', values: { visit_id: 7 }, key: 'SignKey0000000000000000000000003' } });
    await queue.add({ kind: 'fill', op: { type: 'create', table: 'fuel_fills', values: { litres: 30 }, key: 'FillKey0000000000000000000000002' } });
    server.state.signal = true;
    server.calls.length = 0;
    await queue.send();
    expect(server.calls).toEqual(['create sign_offs', 'list snags', 'create refused_sign_offs', 'create fuel_fills']);
    const refused = queue.lines().find((line) => line.kind === 'sign-off')!;
    expect(refused.meta['snag']).toBe('Floor boxes not fixed down in bay 3');
    // The record is the queue's own: not one of the person's lines.
    expect(queueView(queue.lines()).shown.map((line) => line.kind)).toEqual(['sign-off', 'fill']);
    expect(latest(queue.lines(), (line) => line.kind === 'sign-off')?.id).toBe(refused.id);
  });

  it('throws everything away on sign-out, and says while anything waits that it would', async () => {
    const { server, store, queue } = setUp();
    server.state.signal = false;
    await queue.add(tick(7));
    expect(queue.busy()).toBe(true);
    await queue.clear();
    expect(queue.lines()).toEqual([]);
    expect(await store.lines()).toEqual([]);
    expect(queue.busy()).toBe(false);
  });

  /** A phone that takes its time to write: each new line waits for `go`, everything else is quick. */
  function slowPhone() {
    const server = fakeServer();
    const store = memoryStore();
    const waiting: (() => void)[] = [];
    const slow = { ...store, put: (line: QueueLine) => (line.tries > 0 ? store.put(line) : new Promise<void>((done) => waiting.push(() => void store.put(line).then(done)))) };
    const queue = openQueue({ session: server.session, store: slow, online: () => server.state.signal, makeKey, today: () => '2026-08-05' });
    server.state.signal = false;
    return { server, store, queue, waiting, go: () => waiting.shift()?.() };
  }

  it('says that a save waits only once the phone holds it, so whoever leaves then loses nothing', async () => {
    const { store, queue, waiting, go } = slowPhone();
    const drawn: number[] = [];
    queue.subscribe(() => drawn.push(queueView(queue.lines()).waiting));
    const one = queue.add(tick(7));
    await until(async () => waiting.length === 1);
    expect(queue.lines()).toEqual([]);
    expect(drawn.filter((n) => n > 0)).toEqual([]);
    // …but a sign-out, or a newer version of the page, hears of it already.
    expect([queue.busy(), queue.waits()]).toEqual([true, true]);
    // What is on the phone the first time it is said to wait.
    let held: number | null = null;
    const stop = queue.subscribe(() => {
      if (held === null && queue.lines().length > 0) void store.lines().then((lines) => (held = lines.length));
    });
    go();
    expect((await one).state).toBe('kept');
    await until(async () => held !== null);
    stop();
    expect(held).toBe(1);
    expect(queueView(queue.lines()).pill).toEqual({ kind: 'waiting', n: 1, sending: false });
  });

  it('keeps two quick saves in the order made, however long the first takes to write', async () => {
    const { server, queue, waiting, go } = slowPhone();
    server.table('job_visits').set(7, { id: 7, tick_arrived: false, tick_done: false });
    const both = [queue.add(tick(7)), queue.add(tick(7, false))];
    await until(async () => waiting.length === 1);
    // The second is not written before the first.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(waiting.length).toBe(1);
    go();
    await until(async () => waiting.length === 1);
    go();
    await Promise.all(both);
    expect(queue.lines().map((line) => [line.seq, (line.op as { values: Row }).values['tick_done']])).toEqual([[1, true], [2, false]]);
    server.state.signal = true;
    await queue.send();
    expect(server.table('job_visits').get(7)?.['tick_done']).toBe(false);
  });

  it('never throws away a file that a save being written names', async () => {
    const { store, queue, waiting, go } = slowPhone();
    const id = await queue.hold(new Blob(['ink']), { table: 'reports', column: 'signature', name: 'ink.png' });
    const one = queue.add({ kind: 'report', op: { type: 'create', table: 'reports', values: { signature: id }, key: 'ReportKey00000000000000000000001' } });
    await until(async () => waiting.length === 1);
    expect(await queue.drop(id)).toBe('held');
    go();
    await one;
    expect(await store.fileIds()).toEqual([id]);
  });

  it('a save being written at a sign-out goes with the rest', async () => {
    const { store, queue, waiting, go } = slowPhone();
    const one = queue.add(tick(7));
    await until(async () => waiting.length === 1);
    const out = queue.clear();
    go();
    await Promise.all([one, out]);
    expect([queue.lines(), await store.lines(), queue.busy()]).toEqual([[], [], false]);
  });

  it('a save the phone cannot write is not said to wait, and the next one goes on', async () => {
    const server = fakeServer();
    const store = memoryStore();
    let full = true;
    const queue = openQueue({ session: server.session, store: { ...store, put: async (line) => (full ? Promise.reject(new Error('full')) : store.put(line)) }, online: () => false, makeKey, today: () => '2026-08-05' });
    await expect(queue.add(tick(7))).rejects.toThrow('full');
    expect([queue.lines(), queue.busy()]).toEqual([[], false]);
    full = false;
    expect((await queue.add(tick(8))).state).toBe('kept');
    expect(queue.lines().length).toBe(1);
  });

  it('forgets sent lines from an earlier day and files no line names when it opens', async () => {
    const server = fakeServer();
    const store = memoryStore();
    await store.put({ id: 'old', seq: 1, madeAt: '2026-08-04T09:00:00.000Z', kind: 'tick', op: { type: 'update', table: 'job_visits', id: 7, values: {} }, meta: {}, state: 'sent', tries: 1, uploaded: {}, dropOnRefusal: [], kept: true, quiet: false, sentAt: '2026-08-04T09:00:00.000Z', row: {}, refusal: null, follow: 'none' });
    await store.putFile('phone_left00000000half', { blob: new Blob(['x']), name: 'photo.jpg', type: 'image/jpeg', table: 'crm_snags', column: 'photo', at: '2026-08-05T09:00:00.000Z' });
    const queue = openQueue({ session: server.session, store, online: () => true, makeKey, today: () => '2026-08-05' });
    await queue.ready;
    expect(queue.lines()).toEqual([]);
    expect(await store.fileIds()).toEqual([]);
  });

  it('hears the signal come back and sends what waits', async () => {
    const { server, queue } = setUp();
    const target = new EventTarget();
    const stop = queue.watch(target as unknown as Window, 60_000);
    server.state.signal = false;
    target.dispatchEvent(new Event('offline'));
    await queue.add(tick(7));
    expect(queue.offline()).toBe(true);
    server.table('job_visits').set(7, { id: 7, tick_done: false });
    server.state.signal = true;
    target.dispatchEvent(new Event('online'));
    await new Promise((done) => setTimeout(done, 0));
    await queue.send();
    expect(server.table('job_visits').get(7)?.['tick_done']).toBe(true);
    expect(queue.offline()).toBe(false);
    stop();
  });
  it('reads a made create back by the file its row holds, when a lost answer is followed by a refusal (the key is hashed)', async () => {
    const { server, queue } = setUp();
    server.state.fileFirst = true;
    const file = await queue.hold(new Blob(['sig'], { type: 'image/png' }), { table: 'crm_sign_offs', column: 'signature', name: 'signature.png' });
    server.state.loseNextReply = true;
    const first = await queue.add({ kind: 'signoff', op: { type: 'create', table: 'sign_offs', values: { visit_id: 7, signature: file }, key: 'SignKey000000000000000000000001' } });
    expect(first.state).not.toBe('sent');
    await queue.send();
    const line = queue.lines().find((one) => one.kind === 'signoff')!;
    expect(line.state).toBe('sent');
    expect(line.row?.['visit_id']).toBe(7);
    expect(server.table('sign_offs').size).toBe(1);
  });

  it('keeps the record of a refusal owed while the read for it meets a full minute', async () => {
    const server = fakeServer();
    const store = memoryStore();
    let asked = 0;
    const queue = openQueue({
      session: server.session,
      store,
      online: () => true,
      makeKey,
      today: () => '2026-08-05',
      afterRefused: async (_line, session) => {
        asked += 1;
        await session.list('snags');
        return { meta: { stopped: 'a snag' } };
      },
    });
    server.state.refuse.add('sign_offs');
    server.state.listNotNow.push(new StaffError(429, 'RATE_LIMITED', 'too many'));
    await queue.add({ kind: 'signoff', op: { type: 'create', table: 'sign_offs', values: { visit_id: 7 }, key: 'SignKey000000000000000000000002' } });
    let line = queue.lines().find((one) => one.kind === 'signoff')!;
    expect([line.state, line.follow]).toEqual(['refused', 'pending']);
    await queue.send();
    line = queue.lines().find((one) => one.kind === 'signoff')!;
    expect([line.state, line.follow, line.meta['stopped'], asked]).toEqual(['refused', 'done', 'a snag', 2]);
  });

  it('keeps a sent line from an earlier day while a line still to send names its row', async () => {
    const server = fakeServer();
    const store = memoryStore();
    const base = { meta: {}, tries: 1, uploaded: {}, dropOnRefusal: [], kept: true, quiet: false, refusal: null, follow: 'none' as const };
    await store.put({ ...base, id: 'sheet', seq: 1, madeAt: '2026-08-04T09:00:00.000Z', kind: 'sheet', op: { type: 'create', table: 'time_sheets', values: { week: '2026-08-03' }, key: 'SheetKey00000000000000000000001' }, state: 'sent', sentAt: '2026-08-04T09:00:00.000Z', row: { id: 41 } });
    await store.put({ ...base, id: 'day', seq: 2, madeAt: '2026-08-04T09:00:00.000Z', kind: 'day', op: { type: 'create', table: 'time_lines', values: { sheet_id: { $line: 'sheet' }, hours: 8 }, key: 'DayKey0000000000000000000000001' }, state: 'waiting', sentAt: null, row: null });
    const queue = openQueue({ session: server.session, store, online: () => true, makeKey, today: () => '2026-08-05' });
    await queue.ready;
    await queue.send();
    expect(queue.lines().find((one) => one.id === 'day')?.state).toBe('sent');
    expect(server.table('time_lines').get(1)?.['sheet_id']).toBe(41);
  });

  it('drops what it held, and sends nothing more, once its store is thrown away from another tab', async () => {
    const server = fakeServer();
    const inner = memoryStore();
    const gone: (() => void)[] = [];
    const store = { ...inner, onGone: (listener: () => void) => void gone.push(listener) };
    const queue = openQueue({ session: server.session, store, online: () => server.state.signal, makeKey, today: () => '2026-08-05' });
    server.table('job_visits').set(7, { id: 7, tick_done: false });
    server.state.signal = false;
    await queue.add(tick(7));
    for (const listener of gone) listener();
    expect(queue.lines()).toEqual([]);
    server.state.signal = true;
    await queue.send();
    expect(server.table('job_visits').get(7)?.['tick_done']).toBe(false);
  });

  it('a page thrown away while a line was on its way finds it again and makes one row', async () => {
    const server = fakeServer();
    const store = memoryStore();
    // The page dies between the server's write and its answer: the line is kept as "sending".
    const first = openQueue({ session: { ...server.session, create: async (table, values, key) => { await server.session.create(table, values, key); return new Promise<QueueSaved>(() => undefined); } }, store, online: () => true, makeKey });
    void first.add({ kind: 'tick', op: { type: 'create', table: 'ticks', values: { visit: 7 }, key: makeKey() } });
    await until(async () => (await store.lines())[0]?.state === 'sending' && server.table('ticks').size === 1);
    const again = openQueue({ session: server.session, store, online: () => true, makeKey });
    await again.send();
    expect(again.lines().map((line) => [line.state, line.tries])).toEqual([['sent', 2]]);
    expect(server.table('ticks').size).toBe(1);
  });

  it('stops in front of an old save until the person sends it or takes it off', async () => {
    const server = fakeServer();
    const store = memoryStore();
    server.state.signal = false;
    const then = openQueue({ session: { ...server.session, now: () => new Date('2026-07-01T08:00:00.000Z') }, store, online: () => false, makeKey });
    for (const visit of [1, 2]) await then.add({ kind: 'tick', op: { type: 'create', table: 'ticks', values: { visit }, key: makeKey() } });
    server.state.signal = true;
    const queue = openQueue({ session: server.session, store, online: () => true, makeKey, oldAfterDays: 14 });
    expect((await queue.add({ kind: 'tick', op: { type: 'create', table: 'ticks', values: { visit: 3 }, key: makeKey() } })).state).toBe('kept');
    const [one, two, three] = queue.lines();
    expect([one, two, three].map((line) => queue.isOld(line!))).toEqual([true, true, false]);
    expect(server.calls).toEqual([]);
    expect(await queue.sendOld(one!.id)).toBe(true);
    await until(async () => server.table('ticks').size === 1);
    // The second old one still holds the third.
    expect(await queue.remove(two!.id)).toBe(true);
    await queue.send();
    expect([...server.table('ticks').values()].map((row) => row['visit'])).toEqual([1, 3]);
    expect(await queue.sendOld('nobody')).toBe(false);
  });

  it('reads an answer by its shape: a server fault waits, a refusal of any class is a refusal, a fault of the page is thrown', async () => {
    const server = fakeServer();
    const errors: unknown[] = [Object.assign(new Error('x'), { status: 503, code: 'UNAVAILABLE' }), Object.assign(new Error('x'), { name: 'NoAnswerError' }), Object.assign(new Error('no'), { status: 422, code: 'VALIDATION' })];
    const session: QueueSession = {
      ...server.session,
      create: async () => {
        throw errors.shift();
      },
    };
    const queue = openQueue({ session, store: memoryStore(), online: () => true, makeKey });
    const line = await queue.add({ kind: 'tick', op: { type: 'create', table: 'ticks', values: {}, key: makeKey() } });
    expect(line.state).toBe('kept');
    await queue.send();
    expect(queue.lines()[0]!.state).toBe('waiting');
    await queue.send();
    expect(queue.lines()[0]!.refusal).toMatchObject({ status: 422, code: 'VALIDATION', message: 'no', details: {} });
    errors.push(new TypeError('a bug'));
    await expect(queue.add({ kind: 'tick', op: { type: 'create', table: 'ticks', values: {}, key: makeKey() } })).rejects.toThrow('a bug');
  });

  it("keeps an upload of Adminium's file parts on the phone, and hands every other call on", async () => {
    const server = fakeServer();
    const queue = openQueue({ session: server.session, store: memoryStore(), online: () => false, makeKey });
    const real: string[] = [];
    const send = queue.fetchFor(async (input) => {
      real.push(input);
      return new Response('{}');
    });
    const sent = await send('/api/v1/files?connectionId=con_1&table=main.jobs&column=photo&filename=roof.jpg', { method: 'POST', body: new Blob(['abc'], { type: 'image/jpeg' }) });
    const id = ((await sent.json()) as { data: { id: string } }).data.id;
    expect(sent.status).toBe(201);
    expect(await queue.file(id)).toMatchObject({ name: 'roof.jpg', type: 'image/jpeg', table: 'main.jobs', column: 'photo' });
    const { line } = await queue.add({ kind: 'photo', op: { type: 'create', table: 'jobs', values: { photo: id }, key: makeKey() } });
    expect(await heldBytes(queue, line)).toBe(3);
    expect((await send(`/api/v1/files/${id}`, { method: 'DELETE' })).status).toBe(409);
    await queue.remove(line.id);
    expect((await send(`/api/v1/files/${id}`, { method: 'DELETE' })).status).toBe(204);
    await send('/api/v1/files/file_0009', { method: 'DELETE' });
    expect(real).toEqual(['/api/v1/files/file_0009']);
  });
});
