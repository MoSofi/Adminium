// SPDX-License-Identifier: MIT
/** A week of days is caught up while the till goes on selling: no save waits for the books, also where the database answers at once and gives nothing else a turn. */
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';

import { openShop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a week of days, on ${dialect}`, () => {
    it('with 512 orders a day: every day goes, and the till does not wait', async () => {
      const doubled = 9;
      const shop = await openShop(dialect, '2026-03-02');
      try {
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        await shop.gear('corrections', 'self');
        for (let day = 2; day <= 8; day += 1) await shop.put('tickets', { number: `D${String(day)}`, status: 'paid', net: '10.00', tax: '1.90', total: '11.90', paid: '11.90', books_rate: '19', closed_at: `2026-03-0${String(day)}T12:00:00.000Z` });
        const { db } = await shop.s.manager.data(shop.s.connectionId);
        const [tickets, payments] = [sql.table(shop.s.t('tickets')), sql.table(shop.s.t('till_payments'))];
        for (let i = 0; i < doubled; i += 1) {
          const name = dialect === 'mysql' ? sql`concat(number, ${`.${String(i)}`})` : sql`number || ${`.${String(i)}`}`;
          await sql`insert into ${tickets} (number, status, net, tax, total, paid, books_rate, closed_at) select ${name}, status, net, tax, total, paid, books_rate, closed_at from ${tickets}`.execute(db);
        }
        await sql`insert into ${payments} (order_id, method, amount, took, paid_at) select id, 'card', total, total, closed_at from ${tickets}`.execute(db);
        const save = async (into: number[]) => {
          const from = performance.now();
          await shop.put('tickets', { number: `S${String(Math.random()).slice(2, 12)}`, status: 'open' });
          into.push(performance.now() - from);
        };
        await shop.gear(`days:${shop.place}`, 'self');
        const during: number[] = [];
        let over = false;
        // How long nothing else in this server can run: no request, no timer.
        let [last, still] = [performance.now(), 0];
        const beat = setInterval(() => {
          still = Math.max(still, performance.now() - last);
          last = performance.now();
        }, 10);
        const till = (async () => {
          while (!over) {
            await save(during);
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
        })();
        await shop.at('2026-03-09T03:10:00Z');
        over = true;
        await till;
        clearInterval(beat);
        for (let i = 1; i < 12; i += 1) await shop.at(`2026-03-09T0${String(3 + Math.floor((10 + i * 10) / 60))}:${String((10 + i * 10) % 60).padStart(2, '0')}:00Z`);
        expect((await shop.sends()).filter((send) => send.kind === 'takings' && send.state === 'sent').length).toBe(7);
        expect(during.length).toBeGreaterThan(0);
        expect({ save: Math.max(...during) < 1_000, still: still < 1_000 }, `the longest save ${String(Math.round(Math.max(...during)))} ms, the longest stand-still ${String(Math.round(still))} ms`).toEqual({ save: true, still: true });
      } finally {
        await shop.close();
      }
    }, 900_000);
  });
}
