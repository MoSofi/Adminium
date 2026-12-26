// SPDX-License-Identifier: MIT
/**
 * A ROW THAT MAY STAND WITHOUT AN ANSWER, AND A SETTING THAT SAYS NO.
 *
 * An account may allow that it is taken from unasked, and the business may
 * say in its settings that nobody takes more than there is. A save the code
 * was asked about and failed must not stand then: it would be the way round
 * the setting. And an Inventory from before this could be said is read as if
 * it said it.
 */
import type { AddOnManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { RecordWriteService } from '../src/crud/write-service.js';
import { ledgersOf } from '../src/ledgers/rules.js';
import { ledgerKitManifest } from './fixtures/ledger-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DESK, GUEST, ledgerWorld, refusal, type LedgerWorld } from './ledger.helpers.js';

type Doc = Record<string, unknown>;
const at = (...status: string[]) => ({ on: { column: 'status', in: status } });
const ASK = { id: 'ask', into: { addOn: 'ledger-kit', ledger: 'units', action: 'use' }, map: { account: 'account_id', quantity: 'qty' }, reserve: at('sent'), post: at('done'), reverse: at('cancelled') };

/** The kit whose setting `show_left_below = 1` forbids what an account named "Follows" allows. */
function kit(): Doc {
  const doc = ledgerKitManifest() as Doc & { compatibility: Doc; addOn: { ledgers: [{ actions: Record<string, { unavailable: { allow: Doc } }> }] } };
  Object.assign(doc.addOn.ledgers[0].actions['use']!.unavailable.allow, { unless: { setting: 'show_left_below', is: '1', rows: { column: 'name', is: 'Follows' } } });
  doc.compatibility = { ...doc.compatibility, minAdminiumVersion: '0.4.17' };
  return doc;
}

describe.each(LEGS)('a setting that forbids what a row allows — %s', (dialect, available) => {
  let w: LedgerWorld;
  let deaf: RecordWriteService;
  const FOLLOWS = 1;
  const OWN = 2;
  const forbid = (on: boolean) => w.h.rows(`UPDATE ledger_kit_settings SET show_left_below = ${on ? '1' : '0'}`);
  const ask = async (account: number) => Number((await w.create('asks', { account_id: account, qty: '1', status: 'draft' }))['id']);
  const last = async (id: number) => (await w.receiptsOf('ask', id)).at(-1);

  beforeAll(async () => {
    if (!available) return;
    w = await ledgerWorld(dialect, { asks: { columns: 'account_id INT NULL, qty DECIMAL(12,3) NULL, status VARCHAR(20) NULL', postings: [ASK] } }, kit());
    deaf = w.service({ decider: () => null });
    await w.h.rows(`INSERT INTO ledger_kit_accounts (id, name, opening, taken, balance, allow_below, reorder_at) VALUES (1, 'Follows', 100, 0, 100, ${w.flag(true)}, 1), (2, 'Own', 100, 0, 100, ${w.flag(true)}, 1)`);
    await w.misbehave(null);
  }, 180_000);
  afterAll(async () => {
    if (available) await w.close();
  });

  it.skipIf(!available)('refuses what the code failed to answer while the setting says no, and only for the rows that follow it', async () => {
    await w.misbehave('throw');
    await forbid(false);
    const free = await ask(FOLLOWS);
    await w.update('asks', free, { status: 'sent' });
    expect(await last(free)).toBe('reserve:1:unplanned:0');
    await forbid(true);
    const [follows, own] = [await ask(FOLLOWS), await ask(OWN)];
    expect((await refusal(w.update('asks', follows, { status: 'sent' }))).details).toMatchObject({ reason: 'planner-failed' });
    expect(await w.receiptsOf('ask', follows)).toEqual([]);
    await w.update('asks', own, { status: 'sent' });
    expect(await last(own)).toBe('reserve:1:unplanned:0');
    await w.misbehave(null);
  });

  it.skipIf(!available)('stops nothing that is held already, nothing given back, and nothing while the code cannot be asked at all', async () => {
    await w.misbehave(null);
    await forbid(true);
    const [taken, back, theirs, away] = [await ask(FOLLOWS), await ask(FOLLOWS), await ask(FOLLOWS), await ask(FOLLOWS)];
    for (const id of [taken, back, theirs]) await w.update('asks', id, { status: 'sent' });
    await w.misbehave('throw');
    await w.update('asks', taken, { status: 'done' });
    expect(await last(taken)).toBe('post:1:unplanned:0');
    await w.update('asks', back, { status: 'cancelled' });
    expect(await last(back)).toBe('reverse:1:unplanned:0');
    // A guest's order given back stands as well: it takes nothing from anybody.
    await w.update('asks', theirs, { status: 'cancelled' }, GUEST);
    expect(await last(theirs)).toBe('reverse:1:unplanned:0');
    await w.misbehave(null);
    await w.update('asks', away, { status: 'sent' }, DESK, deaf);
    expect(await last(away)).toBe('reserve:1:unplanned:0');
  });
});

describe('an Inventory from before a count could say that it waits', () => {
  const inventory = (min: string, key = 'inventory') =>
    ({ key, compatibility: { minAdminiumVersion: min }, addOn: { ledgers: [{ id: 'stock', actions: { hold: { unavailable: { allow: { read: 'items', column: 'allow_short' } } }, use: { unavailable: { allow: { read: 'items', column: 'allow_short' } } }, 'count-mark': {} } }] } }) as unknown as AddOnManifest;

  it('is read as if it said so, and its hold as if it named the setting', () => {
    const old = inventory('0.3.22');
    const [stock] = ledgersOf(old);
    expect(stock!.actions['count-mark']!.settledFirst).toBe(true);
    expect(stock!.actions['hold']!.unavailable!.allow).toEqual({ read: 'items', column: 'allow_short', unless: { setting: 'when_out_staff', is: 'stop', rows: { column: 'when_out', is: 'default' } } });
    expect(stock!.actions['use']!.unavailable!.allow.unless).toBeUndefined();
    // What is stored stays as it was installed.
    expect(old).toEqual(inventory('0.3.22'));
  });

  it('a later one, and any other add-on, says it itself', () => {
    for (const one of [inventory('0.4.17'), inventory('0.5.0'), inventory('0.3.22', 'stock-kit')]) expect(ledgersOf(one)).toEqual(one.addOn.ledgers);
  });
});
