// SPDX-License-Identifier: MIT
/**
 * "Is this still right?": the one mail a person, or a child's guardians, get a
 * month before health answers go. Who is written to and who is not, that it
 * goes once, and that nothing of it says what it is about — on every engine.
 */
import { auditRepo, settingsRepo } from '@adminium/meta';
import { BUILTIN_LOCALE_IDS } from '@adminium/i18n';
import { createServerI18n } from '@adminium/i18n/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { decryptSecret, encryptSecret } from '../src/config/secrets.js';
import { emailSecretKey } from '../src/email/config.js';
import { builtinEmailTemplates, BUILTIN_EMAIL_TEMPLATE_VARS } from '../src/email/builtins.js';
import { documentVars } from '../src/email/document.js';
import { emailEnvelopeKey } from '../src/email/send.js';
import { monthsAfter } from '../src/health/store.js';
import { monthsBefore } from '../src/forms/answers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { TEST_SECRET } from './helpers.js';
import { ANSWERS, DAY, MARKER, studioWorld, type Doc, type StudioWorld } from './special-world.helpers.js';

// The release that reads these words, whatever this checkout's own number still says.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: '0.4.9' }));

/** Words that would tell somebody reading over a shoulder what it is about, in the eight languages. */
const TELLS = /health|gesund|santé|helbred|sundhed|zdrav|صحة|صحية|صحتك|健康|medical|medizin|médical|answer|antwort|réponse|odpověd|form\b|formular|questionnaire/i;

describe('the mail', () => {
  it('says in no language what it is about, in its subject, its words or its name', async () => {
    for (const locale of BUILTIN_LOCALE_IDS) {
      const { t } = await createServerI18n({ locale });
      const mail = builtinEmailTemplates(t).find((one) => one.key === 'still-right')!;
      const all = JSON.stringify(mail);
      expect(all, locale).not.toMatch(TELLS);
      // Its own words, not the English ones, and the three values alone.
      if (locale !== 'en_US') expect(all, locale).not.toContain('still right');
      expect([...new Set(all.match(/\{\{[^}]+\}\}/g))].sort(), locale).toEqual(['{{appName}}', '{{page}}', '{{until}}']);
      expect(mail.subject, locale).not.toContain('until');
    }
  });

  it('offers whoever rewords it those three values and no other', () => {
    expect(BUILTIN_EMAIL_TEMPLATE_VARS['still-right']).toEqual(['appName', 'until', 'page']);
    expect(documentVars('still-right')).toEqual(['appName', 'until', 'page']);
  });
});

describe('the day the answers go', () => {
  it('is within a day of when they are that many months old, never before, at the end of a month too', () => {
    for (const from of ['2026-03-31T10:00:00Z', '2028-02-29T10:00:00Z', '2026-08-31T00:00:00Z', '2026-12-22T01:02:03Z', '2026-10-30T10:00:00Z']) {
      for (const months of [1, 4, 6, 12]) {
        const at = Date.parse(from);
        const end = monthsAfter(at, months);
        expect(monthsBefore(end, months), `${from} + ${String(months)}`).toBeGreaterThanOrEqual(at);
        expect(monthsBefore(end - DAY, months), `${from} + ${String(months)}`).toBeLessThan(at);
      }
    }
  });
});

describe.each(LEGS)('asked whether health answers are still right — %s', (dialect, available) => {
  let w: StudioWorld;
  let now: number;
  interface Mail {
    to: string;
    locale: string;
    template: string;
    all: string;
  }
  /** Every mail queued since the last look, opened. */
  const mails = async (): Promise<Mail[]> => {
    const jobs = await w.h.meta.db.selectFrom('adminium_jobs').select(['id', 'payload']).where('kind', '=', 'email.send').execute();
    await w.h.meta.db.deleteFrom('adminium_jobs').where('kind', '=', 'email.send').execute();
    return jobs
      .map((job) => {
        const payload = (typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as Doc;
        // What staff may see of a queued mail says neither who nor what.
        expect(JSON.stringify({ ...payload, envelope: undefined })).not.toMatch(/@|health/i);
        const all = decryptSecret(payload['envelope'], emailEnvelopeKey(TEST_SECRET));
        return { to: (JSON.parse(all) as { to: string }).to, locale: payload['locale'], template: payload['templateKey'], all };
      })
      .sort((a, b) => a.to.localeCompare(b.to));
  };
  const give = async (who: string, over: Doc = {}) => {
    const reply = await w.me('PUT', '/health', who, { ...ANSWERS, ...over });
    expect(reply.statusCode, reply.body).toBe(200);
  };
  const clear = async () => {
    const { db } = await w.h.manager.data(w.h.connectionId);
    for (const ref of ['health_consents', 'health_answers']) await db.deleteFrom(w.id[ref]! as never).execute();
    await mails();
  };
  /** A year from now, less so many days. */
  const before = (days: number) => monthsAfter(now, 12) - days * DAY;

  beforeAll(async () => {
    if (!available) return;
    w = await studioWorld(dialect);
    await settingsRepo(w.h.meta).set('email.smtp', { host: 'localhost', port: 587, user: 'postmaster', passEncrypted: encryptSecret('hunter2', emailSecretKey(TEST_SECRET)), from: 'Studio <studio@mail.example>', secure: false } as never);
    await settingsRepo(w.h.meta).set('system.publicOrigin', 'https://studio.example');
    now = Date.now();
    await mails();
  }, 300_000);
  afterAll(async () => {
    await w?.close();
  });

  it.skipIf(!available)('goes once, thirty days before, in the language they answered in, to their own page', async () => {
    await give('lena');
    expect(await w.sweep(before(31))).toEqual({});
    expect(await mails()).toEqual([]);
    expect(await w.sweep(before(29))).toEqual({ reminded: 1 });
    const [mail, ...more] = await mails();
    expect(more).toEqual([]);
    expect(mail).toMatchObject({ to: 'lena@mail.example', locale: 'en_US', template: 'still-right' });
    expect(mail!.all).toContain('https://studio.example/apps/studio/customer/me/about-you');
    expect(mail!.all).toContain(new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' }).format(monthsAfter(now, 12)));
    // Neither what they said, what they were asked, the form's title, nor who they are.
    for (const never of [MARKER, 'Your health', 'instructor', 'Lena']) expect(mail!.all, never).not.toContain(never);
    expect(mail!.all).not.toMatch(/health/i);
    // Every hour after, and until the end: not again.
    for (const days of [29, 15, 1]) expect(await w.sweep(before(days))).toEqual({});
    expect(await mails()).toEqual([]);
    expect(await w.sweep(before(-1))).toEqual({ unconfirmed: 1 });
    // Written down as asked, with no address.
    const [line] = await auditRepo(w.h.meta).list({ action: 'health.reminded', limit: 1 });
    expect(line!.changes).toEqual({ after: { app: 'studio', to: 'self' } });
  });

  it.skipIf(!available)('asks two passes at once for one mail', async () => {
    await clear();
    await give('lena');
    const both = await Promise.all([w.sweep(before(20)), w.sweep(before(20))]);
    expect(both.reduce((sum, one) => sum + (one.reminded ?? 0), 0)).toBe(1);
    expect(await mails()).toHaveLength(1);
  });

  it.skipIf(!available)('asks again a year on, once they said it was right', async () => {
    const [row] = await w.rows('health_answers');
    expect(row!['reminded_at']).not.toBeNull();
    expect((await w.me('POST', '/health/confirm', 'lena', { consent: true, version: 2, seen: (await w.me('GET', '/health', 'lena')).json()['data'].kept.seen })).statusCode).toBe(200);
    expect((await w.rows('health_answers'))[0]!['reminded_at']).toBeNull();
    expect(await w.sweep(before(20))).toEqual({ reminded: 1 });
    expect(await mails()).toHaveLength(1);
  });

  it.skipIf(!available)('of a child goes to each guardian whose link is active, and to nobody else', async () => {
    await clear();
    await give('jana', { for: '3' });
    await w.set('people', 3, { email: 'kim@mail.example' });
    // Paul follows Kim too; a third was invited and never proved it.
    const link = { child_id: 3, state: 'active', guardian_proved_at: w.stamp(now), desk_confirmed_at: w.stamp(now) };
    await w.put('guardian_links', [{ id: 21, guardian_id: 6, ...link }, { id: 22, guardian_id: 5, child_id: 3, state: 'invited' }, { id: 23, guardian_id: 1, ...link, state: 'active', ended_at: w.stamp(now) }]);
    expect(await w.sweep(before(20))).toEqual({ reminded: 1 });
    const sent = await mails();
    expect(sent.map((mail) => mail.to)).toEqual(['jana@mail.example', 'paul@mail.example']);
    for (const mail of sent) expect(mail.all).not.toContain('Kim');
  });

  it.skipIf(!available)('goes to nobody where no guardian is left, and the answers go on their day', async () => {
    await clear();
    await give('jana', { for: '3' });
    for (const id of [1, 21, 22, 23]) await w.set('guardian_links', id, { state: 'ended' });
    expect(await w.sweep(before(20))).toEqual({});
    expect(await mails()).toEqual([]);
    expect(await w.sweep(before(-1))).toEqual({ unconfirmed: 1 });
    await w.set('guardian_links', 1, { state: 'active' });
  });

  it.skipIf(!available)('goes to both where both must agree, and to nobody while one of them has not', async () => {
    await clear();
    await give('tom');
    expect(await w.sweep(now + 20 * DAY)).toEqual({});
    expect((await w.me('POST', '/health/agree', 'jana', { for: '4', consent: true, version: 2, seen: (await w.me('GET', '/health?for=4', 'jana')).json()['data'].kept.seen })).statusCode).toBe(200);
    // Tom would be eighteen by then: made a year younger, so that both still decide.
    const [tom] = (await w.rows('people')).filter((one) => Number(one['id']) === 4);
    await w.set('people', 4, { born_on: new Date(before(20) - 16.5 * 365.25 * DAY).toISOString().slice(0, 10) });
    expect(await w.sweep(before(20))).toEqual({ reminded: 1 });
    expect((await mails()).map((mail) => mail.to)).toEqual(['jana@mail.example', 'tom@mail.example']);
    // Eighteen by then: his alone.
    await clear();
    await w.set('people', 4, { born_on: new Date(now - 17 * 365.25 * DAY).toISOString().slice(0, 10) });
    await give('tom');
    expect((await w.me('POST', '/health/agree', 'jana', { for: '4', consent: true, version: 2, seen: (await w.me('GET', '/health?for=4', 'jana')).json()['data'].kept.seen })).statusCode).toBe(200);
    await w.set('people', 4, { born_on: new Date(before(20) - 18.5 * 365.25 * DAY).toISOString().slice(0, 10) });
    expect(await w.sweep(before(20))).toEqual({ reminded: 1 });
    expect((await mails()).map((mail) => mail.to)).toEqual(['tom@mail.example']);
    await w.set('people', 4, { born_on: tom!['born_on'] });
  });

  it.skipIf(!available)('is not sent where saying so would keep nothing: what held the answers has ended', async () => {
    await clear();
    await give('paul');
    await w.set('memberships', 5, { status: 'ended', ended_at: w.stamp(before(25)) });
    expect(await w.sweep(before(20))).toEqual({});
    expect(await mails()).toEqual([]);
    await w.set('memberships', 5, { status: 'active', ended_at: null });
  });

  it.skipIf(!available)('waits for an address to lead to and for mail to be set up, and then goes', async () => {
    await clear();
    await give('paul');
    const settings = settingsRepo(w.h.meta);
    await settings.set('system.publicOrigin', null as never);
    expect(await w.sweep(before(20))).toEqual({});
    await settings.set('system.publicOrigin', 'https://studio.example');
    const smtp = await settings.get('email.smtp');
    await w.h.meta.db.deleteFrom('adminium_settings').where('key', '=', 'email.smtp').execute();
    expect(await w.sweep(before(20))).toEqual({});
    expect((await w.rows('health_answers'))[0]!['reminded_at']).toBeNull();
    await settings.set('email.smtp', smtp as never);
    expect(await w.sweep(before(19))).toEqual({ reminded: 1 });
    expect((await mails()).map((mail) => mail.to)).toEqual(['paul@mail.example']);
  });
});
