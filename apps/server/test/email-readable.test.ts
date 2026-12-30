// SPDX-License-Identifier: MIT
/**
 * A recipient that nodemailer cannot read is left out of the message without a
 * word. Such a message goes to nobody, over a mail server and through a
 * mailbox somebody signed in to, and ends as failed with the reason.
 */
import BetterSqlite3 from 'better-sqlite3';
import { createSqliteMetaDb, firstRun, settingsRepo, type MetaDb } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { encryptSecret } from '../src/config/secrets.js';
import { createSmtpTransport, emailSecretKey } from '../src/email/config.js';
import { UnreadableRecipientError } from '../src/email/readable.js';
import { enqueueRenderedEmail, resetEmailRuntime } from '../src/email/send.js';
import { registerEmailSendHandler } from '../src/jobs/email-send.js';
import { createJobRegistry } from '../src/jobs/registry.js';
import { JobWorker } from '../src/jobs/worker.js';
import { RealtimeHub } from '../src/realtime/hub.js';
import { TEST_SECRET } from './helpers.js';
import { untilAsync } from './jobs-helpers.js';
import { startSmtpSink, type SmtpSink } from './smtp-sink.js';

const NOBODY = ['<ava@example.com> <ben@example.com>', 'av\na@example.com', 'av@a@example.com', 'ava@example\u2003.com', 'ava.\u2003b@example.com', 'ava@xn--\u00fc.example', 'ava@\u0378.com', 'Ava Berg'];
const mail = { subject: 'Hello', html: '<p>Hello</p>', text: 'Hello' };

describe('a recipient that cannot be read', () => {
  let sink: SmtpSink;
  let meta: MetaDb;
  const config = () => ({ host: '127.0.0.1', port: sink.port, user: '', pass: '', from: 'Desk <desk@example.org>', secure: false });
  beforeAll(async () => {
    sink = await startSmtpSink();
  });
  afterAll(async () => {
    await sink.close();
  });
  beforeEach(async () => {
    sink.messages.length = 0;
    resetEmailRuntime();
    meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
    await settingsRepo(meta).set('email.smtp', { host: '127.0.0.1', port: sink.port, user: '', passEncrypted: encryptSecret('none', emailSecretKey(TEST_SECRET)), from: 'Desk <desk@example.org>', secure: false }, { updatedBy: null });
  });
  afterEach(async () => {
    resetEmailRuntime();
    await meta.db.destroy();
  });

  it('is refused before anything goes, and so is a message that would reach only some of its recipients', async () => {
    const handed: Buffer[] = [];
    const mailbox = createSmtpTransport({ ...config(), signIn: { provider: 'google', account: 'desk@example.org', send: async (mime) => (handed.push(mime), {}) } });
    for (const transport of [createSmtpTransport(config()), mailbox]) {
      for (const to of NOBODY) await expect(transport.send({ to, ...mail }), to).rejects.toMatchObject({ name: 'UnreadableRecipientError', which: 'all' });
      const some = transport.send({ to: 'ava@example.com, be@n@example.com', ...mail });
      await expect(some).rejects.toBeInstanceOf(UnreadableRecipientError);
      await expect(some).rejects.toThrow('sent to none of them');
      await expect(some).rejects.not.toThrow('@');
    }
    expect([sink.messages, handed]).toEqual([[], []]);
  });

  it('is nothing that a mail server takes as ever', async () => {
    const transport = createSmtpTransport(config());
    const taken: [string, string[]][] = [
      ['Ava <ava@example.com>', ['ava@example.com']],
      ['ava@example.com; ben@example.com,', ['ava@example.com', 'ben@example.com']],
      ['"Berg, Ava @ home" <ava@example.com>', ['ava@example.com']],
      ['Ava Berg, ava@example.com', ['ava@example.com']],
      ['ava@b\u00fccher.example', ['ava@xn--bcher-kva.example']],
    ];
    for (const [to] of taken) await transport.send({ to, ...mail });
    expect(sink.messages.map((one) => one.to)).toEqual(taken.map(([, to]) => to));
  });

  it('is queued without an error, and the mail ends as failed with the reason', async () => {
    const told: string[] = [];
    const registry = createJobRegistry();
    registerEmailSendHandler(registry, { meta, secret: TEST_SECRET, onGiveUp: async (_report, error) => void told.push((error as Error).message) });
    const send = (report?: { app: string; connectionId: string; table: string; pk: Record<string, string | number> }) =>
      enqueueRenderedEmail({ meta, secret: TEST_SECRET }, { to: 'ava@example.com, be@n@example.com', templateKey: 'note', locale: 'en_US', rendered: { ...mail, attachments: [], inline: [] }, ...(report === undefined ? {} : { report }) } as never);
    const [alone, ofRow] = [await send(), await send({ app: 'desk', connectionId: 'con_1', table: 'messages', pk: { id: 7 } })];
    expect([alone, ofRow]).toEqual([expect.objectContaining({ status: 'pending' }), expect.objectContaining({ status: 'pending' })]);
    const worker = new JobWorker({ meta, registry, hub: new RealtimeHub(), workerId: 'email-readable:1', backoffBaseMs: 1, pollIntervalMs: 20 });
    const row = async (id: string) => await meta.db.selectFrom('adminium_jobs').select(['status', 'lastError', 'attempts']).where('id', '=', id).executeTakeFirstOrThrow();
    const reason = 'one of the recipients is not an e-mail address that mail can be sent to, so it was sent to none of them';
    worker.start();
    try {
      await untilAsync(async () => (await row(alone!.id)).status === 'failed' && ['succeeded', 'failed'].includes((await row(ofRow!.id)).status), 20_000);
    } finally {
      await worker.stop();
    }
    expect((await row(alone!.id)).lastError).toContain(reason);
    // The row it was sent for is told at the first try, once.
    expect(told).toEqual([reason]);
    expect((await row(ofRow!.id)).attempts).toBe(1);
    expect(sink.messages).toEqual([]);
  });
});
