// SPDX-License-Identifier: MIT
/**
 * A day that did not add up and was left out was entered by hand, if at all:
 * with the right figures, not with those written down here. Nothing of it goes
 * by itself any more. What changes later stands in an entry of its own, with
 * the figures before and after, and waits for a yes. Seen here at the moment
 * it comes up for many days at once: an app is updated from one tax rate on an
 * order to several, with days that went, that are held and that were left out.
 */
import { booksRepo, notificationsRepo, type OutsideSend } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { sha512Integrity } from '../src/add-ons/store.js';
import type { ProvedRow } from '../src/books/sources.js';
import { packageTarball } from './app-bundle-helpers.js';
import { openShop, SELLER, SEVERAL, type Shop } from './books-days.helpers.js';
import { LEGS, said } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_RATES_FLOOR }));

/** The same app before: one tax rate on an order. */
const ONE = (): Record<string, unknown> => {
  const manifest = SELLER() as { books: { takings: { id: string }[] } };
  manifest.books.takings = manifest.books.takings.filter((one) => one.id === 'tickets' || one.id === 'orders');
  return manifest as unknown as Record<string, unknown>;
};

/** An app that has the columns of a second rate already, and names only the first to the books. */
const FIRST_ONLY = (): Record<string, unknown> => ({ ...SEVERAL(), books: ONE()['books'] });

interface Sides {
  net: number;
  tax: number;
  total: number;
  lines: { line: string; name: string; net: number; tax: number }[];
  money: { line: string; amount: number }[];
}
interface Entry {
  entry: { id: string; state: string; total: number; tax: number | null; say: string | null };
  changed: { entry: { id: string; number: string; reason: string | null }; before: Sides; after: Sides } | null;
  now: { ok: boolean; seen: string } | null;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a day that was left out, on ${dialect}`, () => {
    let shop: Shop;
    const tickets: Record<number, { key: number; payment: number }> = {};
    const on = (day: number) => `2026-03-${String(day).padStart(2, '0')}`;
    /** Every entry of a day as a whole, the change of it too, the oldest first. */
    const entries = async (day: number): Promise<OutsideSend[]> => (await shop.sends()).filter((one) => one.kind === 'takings' && one.source.startsWith(`${shop.place}~${on(day)}~`));
    const states = async (day: number) => (await entries(day)).map((one) => `${one.source.split('~')[2]!.slice(3)}:${one.state}`);
    const change = async (day: number) => (await entries(day)).findLast((one) => one.source.endsWith('?'))!;
    const post = async (path: string, body: unknown = {}) => {
      const res = await shop.s.send('owner', 'POST', `/api/v1/books${path}`, body);
      expect(said(res), res.body).toBe('ok');
    };
    const entry = async (id: string): Promise<Entry> => {
      const res = await shop.s.send('owner', 'GET', `/api/v1/books/entries/${id}`);
      expect(res.statusCode, res.body).toBe(200);
      return res.json() as Entry;
    };
    /** What the list of what waits says of this entry. */
    const inList = async (id: string): Promise<string | null | undefined> => {
      const res = await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/entries?list=waiting`);
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as { entries: Entry['entry'][] }).entries.find((one) => one.id === id)?.say;
    };
    const yes = async (id: string) => post(`/entries/${id}/send`, { seen: (await entry(id)).now!.seen });
    const proof = async (): Promise<Record<'differ' | 'waiting' | 'apart' | 'seen', ProvedRow[]>> => {
      const res = await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/proof?from=2026-03-01&to=2026-03-31`);
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as { apps: Record<'differ' | 'waiting' | 'apart' | 'seen', ProvedRow[]>[] }).apps[0]!;
    };
    /** Some hours of the same night, so that whatever would go by itself has gone. */
    const night = async (day: number) => {
      for (const time of ['03:10', '03:30', '04:50']) await shop.at(`${on(day)}T${time}:00Z`);
    };
    /** Food at 7 % and drinks at 19 % on one ticket of 33.30, as an app with one rate says it: `tax` is 3.30, or wrong. */
    const mixed = async (day: number, tax: string) => {
      const at = `${on(day)}T12:00:00.000Z`;
      const key = await shop.put('tickets', { number: `T${String(day)}`, status: 'paid', closed_at: at, net: '30.00', tax, books_rate: '19', total: '33.30', paid: '33.30' });
      tickets[day] = { key, payment: await shop.put('till_payments', { order_id: key, method: 'cash', amount: '33.30', took: '33.30', paid_at: at }) };
    };
    const split = async (day: number) => shop.set('tickets', tickets[day]!.key, { net: '10.00', tax: '1.90', books_rate: '19', net_2: '20.00', tax_2: '1.40', rate_2: '7' });
    const RIGHT = { 'sales.1900': [1000, 190], 'sales.700': [2000, 140], 'm.cash': 3330 };

    beforeAll(async () => {
      shop = await openShop(dialect, on(2), ONE());
      for (const one of (await shop.sources.questions(shop.channel)).filter((question) => question.question.startsWith('one-rate:'))) await shop.answer(one.question, 'yes');
      await shop.answer('deposit-tax', 'no');
      await booksRepo(shop.s.meta).setMatch(shop.channel.id, { line: 'seller:sales.700', account: 'acc-sales', taxCode: 'tax-20', rateBp: 700 }, 'test', Date.now());
      await shop.gear(`days:${shop.place}`, 'first');
      await shop.gear('corrections', 'self');
      // The 2nd and the 5th agree with themselves; the tax of the 3rd, the 4th and the 6th is 1.73 short.
      for (const [day, tax] of [[2, '3.30'], [3, '1.57'], [4, '1.57'], [5, '3.30'], [6, '1.57']] as const) await mixed(day, tax);
      await night(7);
    }, 300_000);
    afterAll(async () => {
      await shop?.close();
    });

    it('is left out by a person: one that agreed, and two that did not', async () => {
      expect(await Promise.all([2, 3, 4, 5, 6].map(states))).toEqual([[':prepared'], [':needs-you'], [':needs-you'], [':prepared'], [':needs-you']]);
      await yes((await entries(2))[0]!.id);
      for (const day of [3, 5, 6]) await post(`/entries/${(await entries(day))[0]!.id}/leave-out`, { reason: 'Entered by hand' });
      await shop.gear(`days:${shop.place}`, 'self');
      await night(8);
      expect(await Promise.all([2, 3, 4, 5, 6].map(states))).toEqual([[':sent'], [':left-out'], [':needs-you'], [':left-out'], [':left-out']]);
      expect((await entries(3))[0]!.code).toBe('does-not-add-up');
    });

    it('stays as it is when the app comes to say several rates: only the day that is held goes, and what went is put right', async () => {
      const next = { ...SEVERAL(), version: '1.1.0' };
      const tarball = packageTarball({ 'manifest.json': JSON.stringify(next), 'staff/index.html': '<!doctype html><html><body></body></html>' });
      const staged = await shop.s.app.inject({ method: 'POST', url: `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`, headers: { cookie: shop.s.cookie['owner']!, 'content-type': 'application/octet-stream' }, payload: Buffer.from(tarball) });
      expect(staged.statusCode, staged.body).toBe(200);
      const updated = await shop.s.send('owner', 'POST', '/api/v1/apps/seller/update', {});
      expect(updated.statusCode, updated.body).toBe(200);
      for (const day of [2, 3, 4, 5, 6]) await split(day);
      await night(9);
      // The 2nd is more than a week back: what is older is looked through in turns, all of it within about five hours.
      for (let minute = 0; minute < 300; minute += 10) await shop.at(new Date(Date.parse(`${on(9)}T05:00:00Z`) + minute * 60_000).toISOString());
      expect(await Promise.all([2, 3, 4, 5, 6].map(states))).toEqual([[':sent'], [':left-out', '#2?:prepared'], [':sent'], [':left-out', '#2?:prepared'], [':left-out', '#2?:prepared']]);
      expect(await shop.booked((await entries(4))[0]!)).toEqual(RIGHT);
      // The day that went is put right by itself, as ever, on the day it was noticed.
      await night(10);
      const later = (await shop.sends()).filter((one) => one.kind === 'takings' && one.day > on(6));
      expect(await Promise.all(later.map(async (one) => [one.state, await shop.booked(one)]))).toEqual([['sent', { 'sales.1900': [-2000, -140], 'sales.700': [2000, 140] }]]);
    });

    it('says what changed, with the figures before and after, and waits for a yes', async () => {
      const [left, waiting] = (await entries(3)) as [OutsideSend, OutsideSend];
      expect([waiting.total, waiting.tax]).toEqual([0, 173]);
      const { entry: said, changed } = await entry(waiting.id);
      // Both sums stand in the sentence itself, in the list too: a page of an older add-on shows no more than that.
      expect(said.say).toBe('You left this day out, and its figures were changed here since. It came to €33.30, €1.57 of it tax, and now comes to €33.30, €3.30 of it tax. Send the difference, or leave it out if the books are right already.');
      expect(await inList(waiting.id)).toBe(said.say);
      // The 5th agreed with itself, and only its split changed.
      expect(await inList((await change(5)).id)).toBe('You left this day out, and its figures were changed here since. It still comes to €33.30, €3.30 of it tax, but what was sold or how it was paid is divided differently. Send the difference, or leave it out if the books are right already.');
      expect(changed!.entry).toEqual({ id: left.id, number: left.number, reason: 'Entered by hand' });
      expect([changed!.before, changed!.after].map(({ net, tax, total, lines, money }) => ({ net, tax, total, lines: lines.map((one) => [one.line, one.net, one.tax]), money: money.map((one) => [one.line, one.amount]) }))).toEqual([
        { net: 3173, tax: 157, total: 3330, lines: [['open', 173, 0], ['seller:sales.1900', 3000, 157]], money: [['cash', 3330]] },
        { net: 3000, tax: 330, total: 3330, lines: [['seller:sales.1900', 1000, 190], ['seller:sales.700', 2000, 140]], money: [['cash', 3330]] },
      ]);
      expect((await entry(left.id)).changed).toBeNull();
      const { apart, waiting: waits } = await proof();
      expect(apart.map((one) => one.label).sort()).toEqual(['T3', 'T5', 'T6']);
      expect(waits.map((one) => [one.label, one.why, one.entry]).sort()).toEqual(await Promise.all([3, 5, 6].map(async (day) => [`T${String(day)}`, 'needs-yes', (await change(day)).id])));
    });

    it('sends the change once somebody says yes, and nothing more once it is left out', async () => {
      await yes((await change(3)).id);
      await post(`/entries/${(await change(5)).id}/leave-out`, { reason: 'The books are right' });
      await night(11);
      expect((await change(3)).state).toBe('sent');
      expect((await change(5)).state).toBe('left-out');
      expect((await proof()).waiting.map((one) => one.label)).toEqual(['T6']);
      // Whatever the switch for corrections says, and however often it is looked at.
      for (const gear of ['off', 'self'] as const) {
        await shop.gear('corrections', gear);
        await night(gear === 'off' ? 12 : 13);
        expect(await Promise.all([3, 5, 6].map(states))).toEqual([[':left-out', '#2?:sent'], [':left-out', '#2?:left-out'], [':left-out', '#2?:prepared']]);
      }
    });

    it('takes in what is added to such a day later, also money that was never written down', async () => {
      const at = `${on(6)}T18:00:00.000Z`;
      const late = await shop.put('tickets', { number: 'T6b', status: 'paid', closed_at: at, net: '10.00', tax: '1.90', books_rate: '19', total: '11.90', paid: '11.90' });
      await shop.put('till_payments', { order_id: late, method: 'card', amount: '11.90', took: '11.90', paid_at: at });
      await night(14);
      expect(await states(6)).toEqual([':left-out', '#2?:prepared']);
      expect(await shop.booked(await change(6))).toEqual({ 'sales.1900': [-1000, 223], 'sales.700': [2000, 140], open: [-173, 0], 'm.card': 1190 });
    });

    it('goes as a whole once it is put back, and its change with it', async () => {
      const [left] = (await entries(6)) as [OutsideSend];
      expect((await entry(left.id)).entry.state).toBe('left-out');
      await post(`/entries/${left.id}/put-back`);
      await night(15);
      const [whole] = (await entries(6)) as [OutsideSend];
      expect([whole.state, await shop.booked(whole)]).toEqual(['sent', { 'sales.1900': [2000, 380], 'sales.700': [2000, 140], 'm.cash': 3330, 'm.card': 1190 }]);
      expect([(await change(6)).state, (await change(6)).code]).toEqual(['left-out', 'gone']);
      // The yes to the change came in the same moment: it is told of nothing, for nothing of it is missing.
      const { id } = await change(6);
      await shop.s.meta.db.updateTable('adminium_outside_sends').set({ state: 'approved', code: null, approvedBy: shop.s.ids['owner']!, approvedAt: Date.now(), nextAt: 0 }).where('id', '=', id).execute();
      await night(16);
      expect([(await change(6)).state, (await change(6)).code]).toEqual(['left-out', 'gone']);
      expect((await entries(6)).map((one) => one.state)).toEqual(['sent', 'left-out']);
      expect((await proof()).differ.filter((one) => one.label.startsWith('T6'))).toEqual([]);
    });

    it('leaves a change of the split alone to the person who entered an order by hand', async () => {
      await mixed(15, '3.30');
      await shop.gear('corrections', 'off');
      await night(16);
      const { key, payment } = tickets[15]!;
      // One more drink: 11.90 that nobody sends, and that somebody enters by hand.
      await shop.set('tickets', key, { net: '40.00', tax: '5.20', total: '45.20', paid: '45.20' });
      await shop.set('till_payments', payment, { amount: '45.20', took: '45.20' });
      await night(17);
      const [row] = (await proof()).differ.filter((one) => one.label === 'T15');
      expect(row!.why).toBe('corrections-off');
      await post(`/company/${shop.channel.id}/seen`, { span: { from: on(1), to: on(31) }, rows: [row!].map(({ connectionId, tableName, rowKey, seen }) => ({ connectionId, tableName, rowKey, seen })), note: 'By hand' });
      await shop.gear('corrections', 'self');
      await shop.set('tickets', key, { net: '20.00', tax: '3.80', net_2: '20.00', tax_2: '1.40', rate_2: '7' });
      const before = (await shop.sends()).length;
      await night(18);
      expect((await shop.sends()).length).toBe(before);
      expect((await proof()).differ.filter((one) => one.label === 'T15').map((one) => [one.why, one.figures])).toEqual([['by-hand', { 'sales.1900': [-2000, -140], 'sales.700': [2000, 140] }]]);
      // Another sum is another matter: that goes, as ever.
      await shop.set('tickets', key, { net: '30.00', tax: '5.70', total: '57.10', paid: '57.10' });
      await shop.set('till_payments', payment, { amount: '57.10', took: '57.10' });
      await night(19);
      expect((await proof()).differ.filter((one) => one.label === 'T15')).toEqual([]);
    });
  });

  describe.skipIf(!available)(`a day that stopped adding up before it was left out, on ${dialect}`, () => {
    it('is written down as it was at that moment, and asks only for what changes afterwards', async () => {
      const shop = await openShop(dialect, '2026-03-02', SEVERAL());
      try {
        const days = async () => (await shop.sends()).filter((one) => one.kind === 'takings' && one.source.includes('~2026-03-03~'));
        const night = async (day: string) => {
          for (const time of ['03:10', '03:30', '04:50']) await shop.at(`${day}T${time}:00Z`);
        };
        const told = async () => (await notificationsRepo(shop.s.meta).listForUser(shop.s.ids['owner']!)).filter((one: { kind: string }) => one.kind === 'books.needs-you').length;
        await shop.answer('deposit-tax', 'no');
        await booksRepo(shop.s.meta).setMatch(shop.channel.id, { line: 'seller:sales.700', account: 'acc-sales', taxCode: 'tax-20', rateBp: 700 }, 'test', Date.now());
        await shop.gear(`days:${shop.place}`, 'first');
        await shop.gear('corrections', 'self');
        const at = '2026-03-03T12:00:00.000Z';
        const key = await shop.put('tickets', { number: 'A', status: 'paid', closed_at: at, net: '10.00', tax: '1.90', books_rate: '19', total: '11.90', paid: '11.90' });
        await shop.put('till_payments', { order_id: key, method: 'cash', amount: '11.90', took: '11.90', paid_at: at });
        await night('2026-03-04');
        expect((await days()).map((one) => one.state)).toEqual(['prepared']);
        // Its tax is changed, and the day adds up no more.
        await shop.set('tickets', key, { tax: '1.00' });
        await night('2026-03-05');
        const [held] = (await days()) as [OutsideSend];
        expect([held.state, held.code]).toEqual(['needs-you', 'does-not-add-up']);
        const res = await shop.s.send('owner', 'POST', `/api/v1/books/entries/${held.id}/leave-out`, { reason: 'Entered by hand' });
        expect(said(res), res.body).toBe('ok');
        const before = await told();
        await night('2026-03-06');
        await night('2026-03-07');
        expect((await days()).map((one) => [one.state, one.code])).toEqual([['left-out', 'does-not-add-up']]);
        expect(await told()).toBe(before);
        expect(await shop.booked((await days())[0]!)).toEqual({ 'sales.1900': [1000, 100], open: [90, 0], 'm.cash': 1190 });
        // Put right afterwards, it is a change, held against what was left out.
        await shop.set('tickets', key, { tax: '1.90' });
        await night('2026-03-08');
        const change = (await days())[1]!;
        expect([change.state, await shop.booked(change)]).toEqual(['prepared', { 'sales.1900': [0, 90], open: [-90, 0] }]);
      } finally {
        await shop.close();
      }
    }, 300_000);
  });

  describe.skipIf(!available)(`a day that was left out, when only the app's new version changes its figures, on ${dialect}`, () => {
    it('sends nothing of it by itself, with days and corrections that go by themselves', async () => {
      const shop = await openShop(dialect, '2026-03-02', FIRST_ONLY());
      try {
        const post = async (path: string, body: unknown = {}) => {
          const res = await shop.s.send('owner', 'POST', `/api/v1${path}`, body);
          expect(res.statusCode, res.body).toBeLessThan(300);
        };
        /** A stretch of a night long enough for the days of long ago to have their turn as well. */
        const night = async (day: string) => {
          for (let minute = 0; minute < 300; minute += 10) await shop.at(new Date(Date.parse(`${day}T03:10:00Z`) + minute * 60_000).toISOString());
        };
        const ticket = async (day: string, number: string, more: Record<string, string>, total: string) => {
          const at = `${day}T12:00:00.000Z`;
          const key = await shop.put('tickets', { number, status: 'paid', closed_at: at, net: '10.00', tax: '1.90', books_rate: '19', ...more, total, paid: total });
          return { key, payment: await shop.put('till_payments', { order_id: key, method: 'cash', amount: total, took: total, paid_at: at }) };
        };
        const told = async () => (await notificationsRepo(shop.s.meta).listForUser(shop.s.ids['owner']!)).filter((one: { kind: string }) => one.kind === 'books.needs-you').length;
        const takings = async () => {
          const all = (await shop.sends()).filter((one) => one.kind === 'takings' && one.day >= '2026-03-03');
          return Promise.all(all.map(async (one) => [one.source.split('~').slice(1).join(' ').replace(/ \d+$/, ''), one.state, one.code, await shop.booked(one)]));
        };
        for (const one of (await shop.sources.questions(shop.channel)).filter((question) => question.question.startsWith('one-rate:'))) await shop.answer(one.question, 'yes');
        await shop.answer('deposit-tax', 'no');
        await booksRepo(shop.s.meta).setMatch(shop.channel.id, { line: 'seller:sales.700', account: 'acc-sales', taxCode: 'tax-20', rateBp: 700 }, 'test', Date.now());
        await shop.gear(`days:${shop.place}`, 'self');
        await shop.gear('corrections', 'self');

        // Food at 7 % and drinks at 19 % on one ticket: the books are told of the drinks alone, so no such day adds up.
        const FOOD = { net_2: '20.00', tax_2: '1.40', rate_2: '7' };
        const entered = await ticket('2026-03-03', 'A', FOOD, '33.30');
        await ticket('2026-03-04', 'B', FOOD, '33.30');
        const apart = await ticket('2026-03-05', 'C', FOOD, '33.30');
        await ticket('2026-03-05', 'D', {}, '11.90');
        await night('2026-03-06');
        const held = (await shop.sends()).filter((one) => one.kind === 'takings' && one.day >= '2026-03-03');
        expect(held.map((one) => [one.day, one.state, one.code])).toEqual(['03', '04', '05'].map((day) => [`2026-03-${day}`, 'needs-you', 'does-not-add-up']));

        // One day is entered by hand, one is only held, and of the third the ticket is taken out and entered by hand.
        await post(`/books/entries/${held[0]!.id}/leave-out`, { reason: 'Entered by hand' });
        await post(`/books/entries/${held[2]!.id}/without`, { rows: [{ connectionId: shop.s.connectionId, tableName: shop.s.t('tickets'), rowKey: String(apart.key) }], reason: 'Entered by hand' });
        await night('2026-03-07');
        const DRINKS = { 'sales.1900': [1000, 190], open: [2140, 0], 'm.cash': 3330 };
        const WHOLE = { 'sales.1900': [1000, 190], 'sales.700': [2000, 140], 'm.cash': 3330 };
        const LEFT = [['2026-03-03 EUR', 'left-out', 'does-not-add-up', DRINKS]];
        const APART = [['2026-03-05 EUR', 'sent', null, { 'sales.1900': [1000, 190], 'm.cash': 1190 }], ['2026-03-05 EUR tickets', 'left-out', expect.anything(), DRINKS]];
        expect(await takings()).toEqual([...LEFT, ['2026-03-04 EUR', 'needs-you', 'does-not-add-up', DRINKS], ...APART]);

        // The new version names both rates. Nobody writes to a ticket.
        const before = await told();
        const tarball = packageTarball({ 'manifest.json': JSON.stringify({ ...SEVERAL(), version: '1.1.0' }), 'staff/index.html': '<!doctype html><html><body></body></html>' });
        const staged = await shop.s.app.inject({ method: 'POST', url: `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`, headers: { cookie: shop.s.cookie['owner']!, 'content-type': 'application/octet-stream' }, payload: Buffer.from(tarball) });
        expect(staged.statusCode, staged.body).toBe(200);
        await post('/apps/seller/update');

        // The held day goes, once. The change of the day that was left out waits for a yes, and of the ticket alone there is none.
        const AFTER = [...LEFT, ['2026-03-03 EUR#2?', 'prepared', null, { 'sales.700': [2000, 140], open: [-2140, 0] }], ['2026-03-04 EUR', 'sent', null, WHOLE], ...APART];
        for (const day of ['2026-03-08', '2026-03-09', '2026-03-16']) {
          await night(day);
          expect(await takings(), day).toEqual(AFTER);
          // Nobody looks for it where days go by themselves, so somebody is told of it, once.
          expect((await told()) - before, day).toBe(1);
        }

        // What is given back of that ticket later is another day's matter: it goes, and is put right, while the change still waits.
        const refund = await shop.put('till_refunds', { payment_id: entered.payment, method: 'cash', amount: '11.90', net_1: '10.00', tax_1: '1.90', net_2: '0', tax_2: '0', made_at: '2026-03-17T12:00:00.000Z' });
        await night('2026-03-18');
        const BACK = ['2026-03-17 EUR', 'sent', null, { 'sales.1900': [-1000, -190], 'm.cash': -1190 }];
        expect(await takings()).toEqual([...AFTER, BACK]);
        await shop.set('till_refunds', refund, { amount: '5.95', net_1: '5.00', tax_1: '0.95' });
        await night('2026-03-19');
        await night('2026-03-20');
        expect(await takings()).toEqual([...AFTER, BACK, ['2026-03-19 EUR', 'sent', null, { 'sales.1900': [500, 95], 'm.cash': 595 }]]);
      } finally {
        await shop.close();
      }
    }, 240_000);
  });
}
