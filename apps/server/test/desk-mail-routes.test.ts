// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A desk's link routes, through the public gate: a confirm link is looked at
 * without spending it, every link that cannot be used answers one 410, and a
 * new personal link is always answered 202, whatever its code names.
 */
import { publicChallengesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DESK_CONFIRM_PURPOSE } from '../src/desk/mail/links.js';
import { solveProof } from '../src/public-api/proof.js';
import { newLinkToken } from '../src/public-api/sign-in-link.js';
import { installInvoicing, invoicingManifest, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

describe('a desk\'s link routes', () => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let keyId = '';
  let ip = 0;
  const from = () => `10.9.0.${String((ip += 1))}`;
  /** A fresh human check, as the page solves one. */
  const proof = async () => {
    const res = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/challenge?purpose=claim', remoteAddress: from(), headers: served.headers() });
    const found = (res.json() as { data: { id: string; salt: string; difficulty: number } }).data;
    return `${found.id}.${solveProof(found.salt, found.difficulty)}`;
  };
  const post = async (url: string, payload: unknown, opts: { proof?: boolean } = {}) =>
    served.composed.app.inject({ method: 'POST', url: `/api/v1/public${url}`, remoteAddress: from(), headers: served.headers(undefined, opts.proof === true ? { 'x-adminium-proof': await proof() } : {}), payload: payload as never });
  const challenge = async (opts: { ref: string; expiresAt: number }) => {
    const { token, hash } = newLinkToken();
    await publicChallengesRepo(h.meta).create({ keyId, ref: opts.ref, destinationHash: 'd'.repeat(64), codeHash: '-', expiresAt: opts.expiresAt, sessionId: null, purpose: DESK_CONFIRM_PURPOSE, subject: 'desk:x', tokenHash: hash });
    return token;
  };

  beforeAll(async () => {
    h = await installInvoicing('sqlite', {
      ...invoicingManifest([
        { ref: 'clients', columns: [id, { ref: 'contact_name', type: 'text', maxLength: 120 }, { ref: 'email', type: 'text', maxLength: 254, unique: true }] },
        { ref: 'deliverables', columns: [id, { ref: 'client_id', type: 'fk', references: 'clients' }, { ref: 'title', type: 'text', maxLength: 120 }] },
      ]),
      publicAccess: [
        { table: 'clients', methods: ['GET'], select: ['contact_name'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
        { table: 'deliverables', methods: ['GET'], select: ['id', 'title'], claimedBy: { table: 'clients', column: 'client_id' }, level: 'verified' },
      ],
    });
    keyId = (h.reply['publicAccess'] as { keyId: string }).keyId;
    served = await servePublic(h, keyId);
  }, 120_000);
  afterAll(async () => {
    await served?.close();
    await h?.close();
  });

  it('a live confirm link is looked at without being spent; an unknown one is 410', async () => {
    const token = await challenge({ ref: 'desk:none:main.tickets', expiresAt: Date.now() + 60_000 });
    const peek = await post('/claim/row-confirm/peek', { token });
    expect(peek.statusCode, peek.body).toBe(200);
    expect(peek.json()).toEqual({ data: {} });
    expect((await post('/claim/row-confirm/peek', { token })).statusCode).toBe(200);
    const unknown = await post('/claim/row-confirm/peek', { token: newLinkToken().token });
    expect(unknown.statusCode).toBe(410);
    expect(served.codeOf(unknown)).toBe('LINK_EXPIRED');
  });

  it('a press for a desk that is not there, or an ended link, is the same 410', async () => {
    const gone = await challenge({ ref: 'desk:none:main.tickets', expiresAt: Date.now() + 60_000 });
    const ended = await challenge({ ref: 'desk:none:main.tickets', expiresAt: Date.now() - 1 });
    const answers = await Promise.all([post('/claim/row-confirm/take', { token: gone }), post('/claim/row-confirm/take', { token: ended })]);
    for (const answer of answers) {
      expect(answer.statusCode, answer.body).toBe(410);
      expect(served.codeOf(answer)).toBe('LINK_EXPIRED');
    }
    expect(answers[0]!.body).toBe(answers[1]!.body);
  });

  it('a new personal link takes a human check, is then always 202, and a malformed code is refused by its shape alone', async () => {
    expect(served.codeOf(await post('/claim/row-link/renew', { code: 'Q8VTW2NR5YL0CP7AZ3XY' }))).toBe('PUBLIC_PROOF_REQUIRED');
    const asked = await post('/claim/row-link/renew', { code: 'Q8VTW2NR5YL0CP7AZ3XY' }, { proof: true });
    expect(asked.statusCode, asked.body).toBe(202);
    expect(asked.json()).toEqual({ data: {} });
    expect((await post('/claim/row-link/renew', { code: 'not a code!' }, { proof: true })).statusCode).toBe(400);
  });
});
