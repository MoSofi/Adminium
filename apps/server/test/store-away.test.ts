// SPDX-License-Identifier: MIT
/**
 * What a store knows of the servers that ran on it: a span nobody ran in is
 * one that was switched off, or one an older backup took away.
 */
import { connectionsRepo, documentProfilesRepo, documentsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EffectiveColumn } from '../src/connections/effective-schema.js';
import { notBefore } from '../src/documents/originals.js';
import { BEAT_MS, MARGIN_MS, beatStore, startBeats, wasAway } from '../src/documents/store-away.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const HOUR = 60 * BEAT_MS;
const START = Date.UTC(2027, 0, 5, 9);

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`what a store knows of its servers (${engine.name})`, () => {
    let store: MetaHandle;
    const clear = async () => await store.meta.db.deleteFrom('adminium_payment_settings').where('name', 'like', 'store:%').execute();
    let marked = 0;
    /** An invoice whose document was kept as its original; or none any more. */
    const original = async (there: boolean): Promise<void> => {
      if (!there) return void (await store.meta.db.deleteFrom('adminium_documents').execute());
      const secrets = { encrypt: (plain: string) => plain, decrypt: (kept: string) => kept };
      const connectionId = (await connectionsRepo(store.meta, secrets).create({ name: `c${String((marked += 1))}`, engine: 'postgres', introspectDsn: 'postgres://ro:s@db/a' })).id;
      const profile = await documentProfilesRepo(store.meta).create({ addOnKey: 'invoices', kind: 'invoice', name: 'Invoice', connectionId, table: 'invoices', mapping: {}, ownerApp: 'studio', installId: null }, START);
      const { id } = await documentsRepo(store.meta).create({ profileId: profile.id, addOnKey: 'invoices', kind: 'invoice', connectionId, entity: { connectionId, table: 'invoices', pk: { id: 1 }, label: '1' }, subject: {}, locale: 'en-US', format: 'pdf' }, START);
      await documentsRepo(store.meta).markOriginal(id, { number: 'N-1', fileId: null, htmlFileId: null, format: 'pdf', subject: {}, original: { key: `k${String(marked)}`, format: 'zugferd', profile: 'en16931', row: null } }, START);
    };
    beforeAll(async () => {
      store = await engine.make();
    }, 120_000);
    beforeEach(clear);
    afterAll(async () => await store?.destroy());

    it('knows of no gap at its first start, nor while a server runs or is started again', async () => {
      const at = [0, 1, 2, 3, 12].map((minutes) => START + minutes * BEAT_MS);
      for (const one of at) await beatStore(store.meta, one);
      for (const one of [START - HOUR, ...at, START + 7 * BEAT_MS]) expect(await wasAway(store.meta, one)).toBe(false);
    });

    it('keeps the span nobody ran in, less a while at both ends', async () => {
      await beatStore(store.meta, START);
      await beatStore(store.meta, START + 10 * HOUR);
      await beatStore(store.meta, START + 10 * HOUR + BEAT_MS);
      const away = async (moment: number) => await wasAway(store.meta, moment);
      // It went on after its last beat, and slept with its computer until just before this one.
      expect([await away(START + MARGIN_MS), await away(START + 10 * HOUR - MARGIN_MS)]).toEqual([false, false]);
      expect([await away(START + MARGIN_MS + 1), await away(START + 5 * HOUR), await away(START + 10 * HOUR - MARGIN_MS - 1)]).toEqual([true, true, true]);
      expect([await away(START - 1), await away(START + 11 * HOUR)]).toEqual([false, false]);
    });

    it('sees that it was put back also under a server that goes on running, and keeps every span', async () => {
      await beatStore(store.meta, START);
      await beatStore(store.meta, START + 2 * HOUR);
      const backup = await store.meta.db.selectFrom('adminium_payment_settings').selectAll().where('name', 'like', 'store:%').execute();
      for (let minute = 1; minute <= 30; minute += 1) await beatStore(store.meta, START + 2 * HOUR + minute * BEAT_MS);
      const during = START + 2 * HOUR + 15 * BEAT_MS;
      expect(await wasAway(store.meta, during)).toBe(false);
      await clear();
      for (const row of backup) await store.meta.db.insertInto('adminium_payment_settings').values({ ...row, value: (typeof row.value === 'string' ? row.value : JSON.stringify(row.value)) as never }).execute();
      await beatStore(store.meta, START + 2 * HOUR + 31 * BEAT_MS);
      expect([await wasAway(store.meta, during), await wasAway(store.meta, START + HOUR)]).toEqual([true, true]);
    });

    it('takes no clock that was set back for a gap', async () => {
      await beatStore(store.meta, START + 10 * HOUR);
      await beatStore(store.meta, START);
      await beatStore(store.meta, START + BEAT_MS);
      expect(await wasAway(store.meta, START + 5 * HOUR)).toBe(false);
    });

    it('forgets the span a clock left that was ahead for a moment, and no real one', async () => {
      await beatStore(store.meta, START - 10 * HOUR);
      await beatStore(store.meta, START);
      await beatStore(store.meta, START + 2 * HOUR);
      expect(await wasAway(store.meta, START + HOUR)).toBe(true);
      await beatStore(store.meta, START + BEAT_MS);
      expect([await wasAway(store.meta, START + HOUR), await wasAway(store.meta, START - 5 * HOUR)]).toEqual([false, true]);
      await beatStore(store.meta, START + 2 * BEAT_MS);
      expect(await wasAway(store.meta, START + HOUR)).toBe(false);
    });

    it('takes the time it watched for no span after a clock that was far behind', async () => {
      const behind = Date.UTC(2020, 0, 1);
      for (const at of [START, behind, behind + BEAT_MS, START + 5 * BEAT_MS]) await beatStore(store.meta, at);
      const watched = [behind + HOUR, START - 100 * 24 * HOUR, START - HOUR, START - BEAT_MS, START];
      for (const one of watched) expect(await wasAway(store.meta, one)).toBe(false);
      // Set right only after a long while: a span from the last moment known on, and none before it.
      await beatStore(store.meta, behind);
      await beatStore(store.meta, START + 10 * HOUR);
      for (const one of watched) expect(await wasAway(store.meta, one)).toBe(false);
      expect(await wasAway(store.meta, START + 5 * HOUR)).toBe(true);
    });

    it('begins with the first original, and goes on when there is none any more', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      try {
        const names = async () => (await store.meta.db.selectFrom('adminium_payment_settings').select('name').where('name', 'like', 'store:%').orderBy('name').execute()).map((row) => row.name);
        const start = async (at: number) => (await startBeats(store.meta, (error) => {
          throw error;
        }, () => at))();
        await start(START);
        expect(await names()).toEqual([]);
        await original(true);
        await start(START + HOUR);
        // Before that nothing was known: no span.
        expect(await names()).toEqual(['store:beat']);
        await original(false);
        await start(START + 5 * HOUR);
        expect([await wasAway(store.meta, START + HOUR / 2), await wasAway(store.meta, START + 3 * HOUR)]).toEqual([false, true]);
        // A store from before its first original was put back: nothing to go by, and it begins again with the next.
        await clear();
        await start(START + 6 * HOUR);
        expect(await names()).toEqual([]);
      } finally {
        vi.useRealTimers();
      }
    });

    it('beats at once and every minute, and never stops a server that cannot', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      try {
        await beatStore(store.meta, START - BEAT_MS);
        const warn = vi.fn();
        let at = START;
        const stop = await startBeats(store.meta, warn, () => at);
        at += HOUR;
        vi.advanceTimersByTime(BEAT_MS);
        await vi.waitFor(async () => expect(await wasAway(store.meta, START + HOUR / 2)).toBe(true));
        stop();
        expect(vi.getTimerCount()).toBe(0);
        expect(warn).not.toHaveBeenCalled();
        const broken = { ...store.meta, db: undefined } as unknown as MetaHandle['meta'];
        const end = await startBeats(broken, warn, () => at);
        expect(warn).toHaveBeenCalledTimes(1);
        // Said once an hour, not every minute.
        const minutes = async (count: number): Promise<void> => {
          for (let minute = 0; minute < count; minute += 1) {
            at += BEAT_MS;
            await vi.advanceTimersByTimeAsync(BEAT_MS);
          }
        };
        await minutes(59);
        expect(warn).toHaveBeenCalledTimes(1);
        await minutes(1);
        expect(warn).toHaveBeenCalledTimes(2);
        end();
      } finally {
        vi.useRealTimers();
      }
    });
  });
}

describe('the moment before which a row was not issued', () => {
  const column = (name: string, stamp?: unknown): EffectiveColumn => ({ name, logicalType: 'timestamptz', ...(stamp === undefined ? {} : { stamp }) }) as unknown as EffectiveColumn;
  const on = (...values: string[]) => ({ set: 'now', on: { column: 'status', values } });
  const words = (issued: string[]) => ({ number: 'number', when: { column: 'status', in: issued }, void: { column: 'status', in: ['void'] } }) as unknown as Parameters<typeof notBefore>[2];
  const at = (hour: number) => new Date(Date.UTC(2027, 0, 5, hour));
  const row = { created_at: at(8), sent_at: at(9), paid_at: at(12), voided_at: at(15) };
  const columns = [column('created_at'), column('sent_at', on('sent')), column('paid_at', on('paid')), column('voided_at', on('void'))];

  it('is when it was made or sent, and for a cancellation when it was voided', () => {
    expect(notBefore(columns, row, words(['sent']), 'issued')).toBe(at(9).getTime());
    expect(notBefore(columns, row, words(['sent']), 'void')).toBe(at(15).getTime());
  });

  it('is never when it was paid: with more than one issued state, only when it was made', () => {
    expect(notBefore(columns, row, words(['sent', 'paid']), 'issued')).toBe(at(8).getTime());
    // Stamped again by the move from one to the next.
    expect(notBefore([column('sent_at', on('sent', 'paid'))], { sent_at: at(12) }, words(['sent', 'paid']), 'issued')).toBeNull();
  });

  it('is not a moment that is held back or is another state’s too', () => {
    expect(notBefore([column('sent_at', { ...on('sent'), notEarlier: true })], row, words(['sent']), 'issued')).toBeNull();
    expect(notBefore([column('sent_at', on('draft', 'sent'))], row, words(['sent']), 'issued')).toBeNull();
  });
});
