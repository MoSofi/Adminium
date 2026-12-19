// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SUMMARY OF EVERY ROW ITS READER REACHES (`reach: "readable"`), on a real
 * database of each engine. An office is told each morning how many deals are
 * open and how many companies there are: counts across tables, none of whose
 * rows is the office's by a staff column. Each figure is the reader's own
 * reach: Lena (the office) counts every open deal; Dana, who holds the same
 * step's other role and reads her own deals alone, counts hers and no
 * company at all, since her roles read none.
 */
import { emailTemplatesRepo, rolesRepo, settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { boundNode } from '../src/apps/manifest-automations.js';
import { digestSendPayloadSchema, sendDigest } from '../src/automations/digest.js';
import { encryptSecret } from '../src/config/secrets.js';
import { emailSecretKey } from '../src/email/config.js';
import { TEST_SECRET } from './helpers.js';
import { ENGINES, world, type World } from './row-limit-world.js';

const OWN = { reach: 'own' } as const;
const MADE_AT = Date.parse('2026-08-15T06:00:00.000Z');

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`a summary of every row its reader reaches [${dialect}]`, () => {
    let w: World;
    let rule: string;
    const roles: Record<'office' | 'rep', string> = {} as never;
    const SECTIONS = () => [
      { key: 'open', table: w.id('deals'), reach: 'readable', where: [{ left: { field: 'state' }, op: 'is', right: 'open' }], orderBy: { column: 'id', dir: 'asc' }, limit: 50, sum: ['amount'] },
      { key: 'companies', table: w.id('companies'), reach: 'readable', where: [], orderBy: null, limit: 5 },
    ];
    const save = (sections: Record<string, unknown>[]) =>
      w.app.inject({
        method: 'POST',
        url: '/api/v1/automations',
        headers: { cookie: w.owner.cookie },
        payload: {
          name: 'The office’s morning',
          connectionId: w.connectionId,
          trigger: { kind: 'schedule', connectionId: w.connectionId, schedule: { kind: 'daily', time: '07:00', timezone: 'UTC' } },
          graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: 'Each morning' }, { id: 'sum', kind: 'action', title: 'The counts', action: { kind: 'digest', templateKey: 'office-day', to: { roles: [roles.office, roles.rep] }, sections, sendEmpty: true } }] },
          enabled: true,
        },
      });
    const send = async (person: 'lena' | 'dana') => {
      const payload = digestSendPayloadSchema.parse({ ruleId: rule, ruleName: 'The office’s morning', runId: `run-${person}`, connectionId: w.connectionId, userId: w.people[person], templateKey: 'office-day', roles: [roles.office, roles.rep], sections: SECTIONS(), sendEmpty: true, madeAt: MADE_AT });
      return sendDigest({ meta: w.meta, manager: w.manager, secret: TEST_SECRET }, payload, MADE_AT + 60_000);
    };

    beforeAll(async () => {
      w = await world(dialect);
      await settingsRepo(w.meta).set(
        'email.smtp',
        { host: '127.0.0.1', port: 9, user: 'postmaster', passEncrypted: encryptSecret('not-a-real-password', emailSecretKey(TEST_SECRET)), from: 'Firm <no-reply@firm.test>', secure: false },
        { updatedBy: null },
      );
      await w.role('office', { deals: { actions: ['read'] }, companies: { actions: ['read'] } });
      await w.role('rep', { deals: { actions: ['read'], rows: { read: OWN } } });
      roles.office = (await rolesRepo(w.meta).findBySlug('office'))!.id;
      roles.rep = (await rolesRepo(w.meta).findBySlug('rep'))!.id;
      await w.give('lena', 'office');
      await w.give('dana', 'rep');
      const rows = (key: string) => ({ block: 'email.rows', id: `rows-${key}`, data: { section: key, row: { title: '{{row.id}}' }, empty: 'None.' } });
      await emailTemplatesRepo(w.meta).create({ kind: 'template', key: 'office-day', locale: 'en_US', name: 'Morning', subject: '{{count.open}} open, {{count.companies}} companies', blocks: SECTIONS().map((one) => rows(one.key)), enabled: true });
      const saved = await save(SECTIONS());
      expect(saved.statusCode, saved.body).toBe(201);
      rule = (JSON.parse(saved.body) as { id: string }).id;
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('counts every row the office reaches, across tables none of whose rows is anybody’s by a staff column', async () => {
      // Deals 1, 3, 5, 7 and 8 are open; two companies.
      expect(await send('lena')).toEqual({ sent: true, rows: { open: 5, companies: 2 } });
    });

    it('counts, for a reader limited to their own rows, those rows alone, and nothing of a table their roles do not read', async () => {
      const reach = await w.reached(await w.setOf('dana'), 'deals', 'read', new Date(MADE_AT).toISOString().slice(0, 10));
      expect(reach).not.toBe('all');
      const open = (await w.rows('SELECT id FROM deals WHERE state = \'open\'')).map((row) => Number(row['id'])).filter((id) => (reach as number[]).includes(id));
      expect(open.length).toBeGreaterThan(0);
      expect(open.length).toBeLessThan(5);
      expect(await send('dana')).toEqual({ sent: true, rows: { open: open.length, companies: 0 } });
    });

    it('refuses at the save a section of every row that also names whose, or measures somebody', async () => {
      for (const odd of [{ owner: 'owner_id' }, { by: 'owner' }]) {
        const res = await save([{ ...SECTIONS()[0], ...odd }]);
        expect(res.statusCode, res.body).toBe(422);
        expect(res.body).toContain('lists every row its reader reaches');
      }
    });

    it('is carried from an app’s manifest to the stored step with no owner', () => {
      const bound = boundNode(
        { id: 'sum', kind: 'action', title: 'Morning', action: { kind: 'digest', templateKey: 'office-day', to: { roles: ['office'] }, sections: [{ key: 'open', table: 'deals', reach: 'readable', where: [{ left: { field: 'state' }, op: 'is', right: 'open' }] }] } },
        { connectionId: w.connectionId, realId: (ref) => `real.${ref}`, roleId: (key) => `role-${key}`, timezone: 'UTC', language: 'en-US' },
      ) as { action: { sections: Record<string, unknown>[] } };
      expect(bound.action.sections[0]).toMatchObject({ key: 'open', table: 'real.deals', reach: 'readable' });
      expect(bound.action.sections[0]).not.toHaveProperty('owner');
    });
  });
}
