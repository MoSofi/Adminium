// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What proves a notice reached somebody, on every meta engine, against the
 * real endpoint and stop-list stores.
 */
import { emailNoticeEndpointsRepo, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createConsentService, type ConsentService } from '../src/consent/index.js';
import { SEEN_AFTER_ISSUED_LINK_MS, noticeProof, type NoticeProofInput } from '../src/email/mail-proof.js';
import { createNoticeEndpoints, endpointIsLive } from '../src/email/notices/endpoints.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const NOW = Date.parse('2026-10-26T10:00:00.000Z');
const DAY = 86_400_000;
const ADDRESS = 'ava@hill.dev';

describe('a live endpoint', () => {
  const row = (service: string, confirmedAt: number | null, lastNoticeAt: number | null) => ({ service, confirmedAt, lastNoticeAt });

  it('has had a notice', () => {
    expect(endpointIsLive(row('postmark', null, null))).toBe(false);
    for (const service of ['postmark', 'brevo', 'mailgun', 'sendgrid', 'other']) expect(endpointIsLive(row(service, null, NOW))).toBe(true);
  });

  it('on SES, is confirmed and has had a notice after the handshake', () => {
    expect(endpointIsLive(row('ses', null, NOW))).toBe(false);
    expect(endpointIsLive(row('ses', NOW, NOW))).toBe(false);
    expect(endpointIsLive(row('ses', NOW, NOW + 60_000))).toBe(false);
    expect(endpointIsLive(row('ses', NOW, NOW + 60_001))).toBe(true);
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the proof, meta store on ${engine.name}`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let consent: ConsentService;
    const proof = (over: Partial<NoticeProofInput> = {}) =>
      noticeProof({ meta, secret: TEST_SECRET, consent }, { seenAt: null, relayAcceptedAt: NOW - 20 * DAY, address: ADDRESS, graceEndsAt: NOW - DAY, now: NOW, ...over });
    const live = async (): Promise<void> => {
      const endpoints = createNoticeEndpoints({ meta, secret: TEST_SECRET, now: () => NOW - 2 * DAY });
      const opened = (await endpoints.open('postmark'))!;
      const row = (await emailNoticeEndpointsRepo(meta, { encrypt: (x) => x, decrypt: (x) => x }).byService(opened.status.service))!;
      await endpoints.noticed(row.id);
    };

    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      consent = createConsentService({ meta, secret: TEST_SECRET });
    }, 120_000);
    afterEach(async () => {
      await handle.destroy();
    });

    it('takes "seen" alone, with no mail service at all', async () => {
      expect(await proof({ seenAt: NOW - DAY, relayAcceptedAt: null })).toEqual({ proved: true, by: 'seen', missing: null });
    });

    it('does not take a "seen" within 14 days of an issued link', async () => {
      const issued = NOW - 5 * DAY;
      expect(await proof({ seenAt: issued + DAY, linkIssuedAt: issued, relayAcceptedAt: null })).toEqual({ proved: false, by: null, missing: 'no-provider' });
      expect((await proof({ seenAt: issued + SEEN_AFTER_ISSUED_LINK_MS, linkIssuedAt: issued, relayAcceptedAt: null })).proved).toBe(false);
      expect((await proof({ seenAt: issued + SEEN_AFTER_ISSUED_LINK_MS + 1, linkIssuedAt: issued, relayAcceptedAt: null })).by).toBe('seen');
      expect((await proof({ seenAt: issued - 1, linkIssuedAt: issued, relayAcceptedAt: null })).by).toBe('seen');
    });

    it('with no mail service, a relay stamp proves nothing', async () => {
      expect(await proof()).toEqual({ proved: false, by: null, missing: 'no-provider' });
    });

    it('wants the stamp, a clean address and the grace over', async () => {
      await live();
      expect(await proof()).toEqual({ proved: true, by: 'relay', missing: null });
      expect((await proof({ relayAcceptedAt: null })).missing).toBe('not-accepted');
      expect((await proof({ graceEndsAt: NOW + DAY })).missing).toBe('grace');
      expect((await proof({ graceEndsAt: NOW })).proved).toBe(true);
      await consent.stop.add({ address: ADDRESS, reason: 'bounce', origin: 'Postmark', at: NOW });
      expect((await proof()).missing).toBe('stopped');
      // Waiting would not help, so that is what it says during the grace too.
      expect((await proof({ graceEndsAt: NOW + DAY })).missing).toBe('stopped');
    });

    it('does not count an SES endpoint that has only shaken hands', async () => {
      const endpoints = createNoticeEndpoints({ meta, secret: TEST_SECRET, now: () => NOW - DAY });
      const opened = (await endpoints.open('ses'))!;
      const row = (await emailNoticeEndpointsRepo(meta, { encrypt: (x) => x, decrypt: (x) => x }).byService(opened.status.service))!;
      await endpoints.confirmed(row.id);
      expect((await proof()).missing).toBe('no-provider');
      await createNoticeEndpoints({ meta, secret: TEST_SECRET, now: () => NOW }).noticed(row.id);
      expect((await proof()).proved).toBe(true);
    });
  });
}
