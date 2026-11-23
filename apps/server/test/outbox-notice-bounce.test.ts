// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A mail service's hard bounce takes back an outbox row's proof that its mail
 * left. Each service's own notice is read for the `Message-ID`; the route then
 * runs on every meta engine, because the job it looks up lives there.
 * A complaint or an unsubscribe proves the mail arrived, so neither touches it.
 */
import { createHmac, generateKeyPairSync, sign } from 'node:crypto';

import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { settingsRepo, type MetaDb } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { encryptSecret } from '../src/config/secrets.js';
import { createConsentService, type ConsentService } from '../src/consent/index.js';
import { seedBuiltinEmailTemplates } from '../src/email/builtins.js';
import { emailSecretKey } from '../src/email/config.js';
import { outboxJobOfMessageId, outboxMessageId } from '../src/email/message-id.js';
import { createNoticeEndpoints } from '../src/email/notices/endpoints.js';
import { createNoticeReader, createReplayGuard, type NoticeEvent } from '../src/email/notices/index.js';
import { SENDGRID_SIGNATURE_HEADER, SENDGRID_TIMESTAMP_HEADER } from '../src/email/notices/sendgrid.js';
import { sesEvents } from '../src/email/notices/ses.js';
import { PASSWORD_RESET_TEMPLATE_KEY, enqueueEmail, resetEmailRuntime, type EmailSendReport } from '../src/email/send.js';
import { mailNoticeRoutes } from '../src/routes/mail-door/notices.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { basicHeader, endpointFor, fixture, fixtureText, requestOf } from './relay-notice-helpers.js';

const JOB = 'job_01JZ8K3M4N5P6Q7R8S9T0VWXYZ';
const NAMED = `<eob_${JOB}@hill.dev>`;
const NOW = Date.parse('2026-10-26T10:00:00.000Z');
const NOW_S = Math.floor(NOW / 1000);

describe('each mail service names the outbox mail, or says it cannot', () => {
  const reader = () => createNoticeReader({ now: () => NOW, replays: createReplayGuard({ now: () => NOW }), snsFetch: async () => Buffer.alloc(0) });
  const eventsOf = async (body: string, headers: Record<string, string>, endpoint: ReturnType<typeof endpointFor>): Promise<readonly NoticeEvent[]> => {
    const verdict = await reader().read(requestOf(body, headers), endpoint);
    expect(verdict.genuine).toBe(true);
    return verdict.genuine ? verdict.events : [];
  };

  it('Amazon SES, by the headers the mail left with', () => {
    const notice = fixture<{ mail: Record<string, unknown> }>('ses-bounce.json');
    const events = sesEvents({ ...notice, mail: { ...notice.mail, commonHeaders: { messageId: NAMED } } }, 'sns-1');
    expect(events[0]).toMatchObject({ kind: 'bounce', permanent: true });
    expect(outboxJobOfMessageId(events[0]?.messageId)).toBe(JOB);
  });

  it('Mailgun', async () => {
    const KEY = 'a-mailgun-signing-key-for-this-test';
    const body = fixture<{ signature: Record<string, string>; 'event-data': { message: { headers: Record<string, string> } } }>('mailgun-permanent-fail.json');
    body['event-data'].message.headers['message-id'] = NAMED.slice(1, -1);
    const timestamp = String(NOW_S - 30);
    const token = body.signature['token'] ?? '';
    body.signature = { timestamp, token, signature: createHmac('sha256', KEY).update(timestamp + token).digest('hex') };
    const events = await eventsOf(JSON.stringify(body), {}, endpointFor('mailgun', { signingKey: KEY }));
    expect(outboxJobOfMessageId(events[0]?.messageId)).toBe(JOB);
  });

  it('SendGrid', async () => {
    const keys = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const verificationKey = keys.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
    const rows = fixture<Record<string, unknown>[]>('sendgrid-events.json');
    const body = JSON.stringify([{ ...rows.find((row) => row['event'] === 'bounce'), 'smtp-id': NAMED }]);
    const at = NOW_S - 10;
    const headers = { [SENDGRID_TIMESTAMP_HEADER]: String(at), [SENDGRID_SIGNATURE_HEADER]: sign('sha256', Buffer.from(String(at) + body), keys.privateKey).toString('base64') };
    const events = await eventsOf(body, headers, endpointFor('sendgrid', { verificationKey }));
    expect(events[0]).toMatchObject({ kind: 'bounce', permanent: true });
    expect(outboxJobOfMessageId(events[0]?.messageId)).toBe(JOB);
  });

  it('Brevo', async () => {
    const basic = { user: 'adminium-brevo', pass: 'made-by-adminium-3' };
    const body = JSON.stringify({ ...fixture('brevo-hard-bounce.json'), 'message-id': NAMED });
    const events = await eventsOf(body, basicHeader(basic.user, basic.pass), endpointFor('brevo', { basic }));
    expect(outboxJobOfMessageId(events[0]?.messageId)).toBe(JOB);
  });

  it('another service, when it sends the id', async () => {
    const body = JSON.stringify({ events: [{ address: 'gone@example.com', kind: 'bounce', messageId: NAMED }] });
    const events = await eventsOf(body, {}, endpointFor('other'));
    expect(outboxJobOfMessageId(events[0]?.messageId)).toBe(JOB);
  });

  it('Postmark gives only its own id: no row is named, and the stop list is what holds the proof back', async () => {
    const basic = { user: 'adminium-postmark', pass: 'made-by-adminium-1' };
    const events = await eventsOf(fixtureText('postmark-bounce.json'), basicHeader(basic.user, basic.pass), endpointFor('postmark', { basic }));
    expect(events[0]).toMatchObject({ kind: 'bounce', permanent: true });
    expect(outboxJobOfMessageId(events[0]?.messageId)).toBeNull();
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the notice route, meta store on ${engine.name}`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let consent: ConsentService;
    let app: FastifyInstance;
    let token: string;
    let named: string;
    let failing = false;
    const told: EmailSendReport[] = [];
    const report: EmailSendReport = { app: 'pos', connectionId: 'c1', table: 'public.pos_messages', pk: { id: 7 }, sentAt: 1_700_000_000_000 };
    const notify = (event: Record<string, unknown>) =>
      app.inject({ method: 'POST', url: `/api/v1/email/notices/other/${token}`, headers: { 'content-type': 'application/json' }, payload: JSON.stringify({ events: [event] }) });

    beforeAll(async () => {
      resetEmailRuntime();
      handle = await engine.make();
      meta = handle.meta;
      await seedBuiltinEmailTemplates(meta, Date.now());
      await settingsRepo(meta).set('system.publicOrigin', 'https://news.hill.example', { updatedBy: null });
      await settingsRepo(meta).set('system.instanceId', 'install-1', { updatedBy: null });
      await settingsRepo(meta).set(
        'email.smtp',
        { host: 'localhost', port: 587, user: 'postmaster', passEncrypted: encryptSecret('not-a-real-password', emailSecretKey(TEST_SECRET)), from: 'Desk <desk@hill.dev>', secure: false },
        { updatedBy: null },
      );
      const job = await enqueueEmail(
        { meta, secret: TEST_SECRET },
        { to: 'ava@hill.dev', templateKey: PASSWORD_RESET_TEMPLATE_KEY, locale: 'en_US', vars: { appName: 'A', name: 'Ava', email: 'ava@hill.dev', resetUrl: 'https://admin.test/r/t', expiresInMinutes: '30' }, report },
      );
      named = outboxMessageId(job!.id, 'desk@hill.dev');
      consent = createConsentService({ meta, secret: TEST_SECRET });
      token = (await createNoticeEndpoints({ meta, secret: TEST_SECRET }).open('other'))!.token;
      app = Fastify({ logger: false });
      app.setValidatorCompiler(validatorCompiler);
      app.setSerializerCompiler(serializerCompiler);
      await app.register(
        async (api) => {
          await api.register(
            mailNoticeRoutes({
              meta,
              secret: TEST_SECRET,
              consent,
              networkFeatures: true,
              desktop: false,
              trustProxy: false,
              onOutboxBounce: async (one) => {
                if (failing) throw new Error('the source is down');
                told.push(one);
              },
            }),
          );
        },
        { prefix: '/api/v1' },
      );
      await app.ready();
    }, 120_000);
    beforeEach(() => {
      told.length = 0;
      failing = false;
    });
    afterAll(async () => {
      await app?.close();
      await handle?.destroy();
      resetEmailRuntime();
    });

    it('tells the row of a hard bounce, and lists the address', async () => {
      const res = await notify({ address: 'ava@hill.dev', kind: 'bounce', permanent: true, messageId: named });
      expect(res.statusCode, res.body).toBe(200);
      expect(told).toEqual([report]);
      expect((await consent.stop.entryFor('ava@hill.dev')) !== null).toBe(true);
    });

    it('leaves the row alone for a complaint, an unsubscribe or a soft bounce', async () => {
      for (const event of [
        { address: 'bea@hill.dev', kind: 'complaint', permanent: true, messageId: named },
        { address: 'bea@hill.dev', kind: 'unsubscribe', permanent: true, messageId: named },
        { address: 'bea@hill.dev', kind: 'bounce', permanent: false, messageId: named },
      ]) {
        expect((await notify(event)).statusCode).toBe(200);
      }
      expect(told).toEqual([]);
    });

    it('does nothing for a job that is not there', async () => {
      const res = await notify({ address: 'cal@hill.dev', kind: 'bounce', permanent: true, messageId: NAMED });
      expect(res.statusCode, res.body).toBe(200);
      expect(told).toEqual([]);
    });

    it('answers 503 when the row cannot be told, and takes the retry', async () => {
      const event = { id: 'evt-retry', address: 'dee@hill.dev', kind: 'bounce', permanent: true, messageId: named };
      failing = true;
      expect((await notify(event)).statusCode).toBe(503);
      failing = false;
      expect((await notify(event)).statusCode).toBe(200);
      expect(told).toEqual([report]);
    });
  });
}
