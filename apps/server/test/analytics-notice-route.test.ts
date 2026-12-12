// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The privacy-notice paragraph from the switches, on the whole server over each meta engine:
 *
 * - `GET /api/v1/analytics/notice` answers the privacy grant's holder and the analytics grant's, nobody else; says the
 *   words no longer await a read; has no paragraph while the privacy notice names no business; then builds it
 *   from the switches, the controller's settings and Leave out, in the language asked for.
 * - `POST /api/v1/analytics/notice/copied` records the paragraph built now (one audit row), refuses an older one, and
 *   the paragraph is out of date again once a switch changes it.
 * - The group versions visitors answer are the ledger's, and carry the version of each group's words.
 */
import { VISIT_GROUPS, VISIT_MEASURE_GROUP, VISIT_MEASURES, VISIT_MONTH_FEW, visitWordingDigest } from '@adminium/legal-kit';
import { CHOICE_GROUPS, groupVersion, rolesRepo, settingsRepo, SIGNAL_IDS, SIGNALS, trackingWith, viewLedgerRepo, MONTH_FEW } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { writeTracking } from '../src/views/tracking.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'uuid', role: 'pk' };
const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'noticed',
  name: 'Noticed',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'Noticed.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.3.0' },
  requiredSchema: { prefixed: true, tables: [{ ref: 'notes', keyField: 'title', columns: [id, { ref: 'title', type: 'text', maxLength: 80, nullable: true }] }] },
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@notes:read', 'page:@notes:view'] }],
  pages: [{ ref: 'notes', template: 'page-crud', title: { key: 't', fallback: 'Notes' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'notes' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
});

describe('the words\' measures and groups', () => {
  it('are the tracking setting\'s, in its order, each in its group', () => {
    expect([...VISIT_MEASURES]).toEqual([...SIGNAL_IDS]);
    expect([...VISIT_GROUPS]).toEqual([...CHOICE_GROUPS]);
    for (const id of SIGNAL_IDS) expect(VISIT_MEASURE_GROUP[id], id).toBe(SIGNALS[id].group);
  });
});

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the privacy-notice paragraph [meta ${engine.name}]`, () => {
    let handle: MetaHandle;
    let s: WholeServer;
    const notice = async (who: string, locale = 'en-US') => {
      const res = await s.get(who, `/api/v1/analytics/notice?locale=${locale}`);
      expect(said(res), res.body).toBe('ok');
      return (res.json() as Doc).data as Doc;
    };

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', app(), { meta: handle.meta, people: { ana: [], clerk: ['clerk'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    it('is read by the privacy and analytics grants only, awaits no read, and has no paragraph without a business', async () => {
      const first = await notice('owner');
      expect(first).toMatchObject({ awaitingLegalRead: false, locale: 'en-US', ready: false, paragraph: null, version: null, copied: null, outOfDate: false });
      expect(first.banner.groups.measure.name).toBe('Measure the site');
      expect(said(await s.get('clerk', '/api/v1/analytics/notice'))).toBe('403 FORBIDDEN');
      const marketer = await rolesRepo(s.meta).create({ slug: 'marketer', name: 'Marketer' });
      expect(said(await s.send('owner', 'PUT', `/api/v1/roles/${marketer.id}/permissions`, { grants: ['system:analytics:view'] }))).toBe('ok');
      await rolesRepo(s.meta).assignToUser(s.ids['ana']!, marketer.id);
      expect((await notice('ana')).ready).toBe(false);
      // Reading is not copying: only the privacy grant records a copy.
      expect(said(await s.send('ana', 'POST', '/api/v1/analytics/notice/copied', { version: 'n-0000000000000000' }))).toMatch(/^403/);
    });

    it('builds the paragraph from the switches, records a copy of it, and is out of date again when a switch changes', async () => {
      const settings = settingsRepo(s.meta);
      await settings.set('privacy.businessName', 'Marrow Lane Bakery');
      await settings.set('privacy.noticeUrl', 'https://marrow.example/privacy');
      await settings.set('email.postalAddress', '4 Marrow Lane, Dublin');
      await settings.set('privacy.dpoContact', 'privacy@marrow.example');
      await writeTracking(s.meta, trackingWith(['views', 'country', 'perVisitor'], Date.now()), { by: null, at: Date.now() });
      const built = await notice('owner');
      expect(built).toMatchObject({ ready: true, outOfDate: true, copied: null });
      const paragraph = built.paragraph as string;
      expect(paragraph).toContain('Marrow Lane Bakery is responsible for counting visits to this site (the controller). Address: 4 Marrow Lane, Dublin. Contact: privacy@marrow.example.');
      expect(paragraph).toContain('- Page views:');
      expect(paragraph).toContain('- Countries:');
      expect(paragraph).toContain('- Remembering your visits:');
      expect(paragraph).toContain('Legal basis: your consent');
      expect(paragraph).toContain('- __Host-adm_choice: remembers your answers about visit counting, set only when you answer; 180 days.');
      expect(paragraph).toContain('- __Host-adm_v: remembers your visits, only after you said yes; 180 days.');
      expect(paragraph).toContain('Global Privacy Control or Do Not Track, we treat it as your objection');
      // What the monthly totals keep for good, and the fold the paragraph names, as the totals do it.
      expect(paragraph).toContain('Monthly totals are kept for good: views per page.');
      expect(VISIT_MONTH_FEW).toBe(MONTH_FEW);
      expect(paragraph).not.toContain('Referring pages');
      // In another language, the same version.
      const german = await notice('owner', 'de-DE');
      expect(german.paragraph).toContain('## Zählen von Besuchen');
      expect(german.version).toBe(built.version);
      expect((await notice('owner', 'xx')).locale).toBe('en-US');

      // A copy of an older paragraph is refused; the one built now is recorded, with one audit row.
      expect(said(await s.send('owner', 'POST', '/api/v1/analytics/notice/copied', { version: 'n-0000000000000000' }))).toBe('409 ANALYTICS_NOTICE_CHANGED');
      const copied = await s.send('owner', 'POST', '/api/v1/analytics/notice/copied', { version: built.version });
      expect(said(copied), copied.body).toBe('ok');
      expect((copied.json() as Doc).data).toMatchObject({ outOfDate: false, copied: { version: built.version, by: s.ids['owner'] } });
      // Named while their account exists, so Tracking can say who copied it.
      expect(typeof (copied.json() as Doc).data.copied.byName).toBe('string');
      const audit = await s.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'analytics.notice.copied').execute();
      expect(audit).toHaveLength(1);

      // A keeping changed: the paragraph says so, and the copy is out of date.
      const longer = trackingWith(['views', 'country', 'perVisitor'], Date.now());
      longer.signals.views.months = 24;
      await writeTracking(s.meta, longer, { by: null, at: Date.now() });
      const after = await notice('owner');
      expect(after.outOfDate).toBe(true);
      expect(after.paragraph).toContain('Kept for 24 months.');
      expect(after.version).not.toBe(built.version);
    });

    it('answers group versions that carry each group\'s words, as the ledger keeps them', async () => {
      const data = await notice('owner');
      const tracking = await settingsRepo(s.meta).get('analytics.tracking');
      for (const group of ['measure', 'remember', 'link'] as const) {
        expect(data.wordingVersions[group]).toBe(groupVersion(tracking, group, visitWordingDigest(group)));
        expect(data.wordingVersions[group]).not.toBe(groupVersion(tracking, group));
      }
      const open = (await viewLedgerRepo(s.meta).versions()).filter((one) => one.toAt === null);
      expect(open.find((one) => one.group === 'remember')).toMatchObject({ version: data.wordingVersions.remember, snapshot: { wording: visitWordingDigest('remember') } });
    });
  });
}
