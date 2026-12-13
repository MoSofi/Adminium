// SPDX-License-Identifier: AGPL-3.0-only
/**
 * An outbox mail's `Message-ID` names the job that carries it, so a mail
 * service's notice can find the row, and the relay taking it is told once.
 * A stamp that fails is no proof, and never sends the mail again.
 */
import BetterSqlite3 from 'better-sqlite3';
import { createSqliteMetaDb, firstRun, settingsRepo, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { encryptSecret } from '../src/config/secrets.js';
import { seedBuiltinEmailTemplates } from '../src/email/builtins.js';
import { emailSecretKey } from '../src/email/config.js';
import { campaignMessageId, outboxJobOfMessageId, outboxMessageId } from '../src/email/message-id.js';
import { EMAIL_SEND_JOB_KIND, PASSWORD_RESET_TEMPLATE_KEY, enqueueEmail, resetEmailRuntime, type EmailSendReport, type EmailThread } from '../src/email/send.js';
import type { OutboundEmail } from '../src/email/types.js';
import { registerEmailSendHandler } from '../src/jobs/email-send.js';
import { createJobRegistry } from '../src/jobs/registry.js';
import { TEST_SECRET } from './helpers.js';

const JOB = 'job_01JZ8K3M4N5P6Q7R8S9T0VWXYZ';

describe('the outbox Message-ID', () => {
  it('names the job, on the sender\'s domain', () => {
    expect(outboxMessageId(JOB, 'Desk <desk@hill.dev>')).toBe(`<eob_${JOB}@hill.dev>`);
  });

  it('falls back to localhost for a From that is no plain host', () => {
    expect(outboxMessageId(JOB, 'not an address')).toBe(`<eob_${JOB}@localhost>`);
  });

  it('reads back with brackets or none, in any case', () => {
    for (const spelled of [`<eob_${JOB}@hill.dev>`, `eob_${JOB}@hill.dev`, ` <EOB_${JOB.toLowerCase()}@HILL.DEV> `]) {
      expect(outboxJobOfMessageId(spelled)).toBe(JOB);
    }
  });

  it('reads nothing from a campaign\'s, a stranger\'s or an empty one', () => {
    expect(outboxJobOfMessageId(campaignMessageId('ems_01JZ8K3M4N5P6Q7R8S9T0VWXYZ', 'desk@hill.dev'))).toBeNull();
    for (const other of ['<abc@hill.dev>', `<eob_${JOB}>`, '<eob_job_short@hill.dev>', '', null, undefined]) {
      expect(outboxJobOfMessageId(other)).toBeNull();
    }
  });
});

describe('the send, for a mail with a row', () => {
  let meta: MetaDb;
  const report: EmailSendReport = { app: 'pos', connectionId: 'c1', table: 'public.pos_messages', pk: { id: 7 }, sentAt: 1_700_000_000_000 };
  const vars = { appName: 'A', name: 'Ava', email: 'ava@hill.dev', resetUrl: 'https://admin.test/reset/tok', expiresInMinutes: '30' };

  beforeEach(async () => {
    resetEmailRuntime();
    meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
    await seedBuiltinEmailTemplates(meta, Date.now());
    await settingsRepo(meta).set(
      'email.smtp',
      { host: 'localhost', port: 587, user: 'postmaster', passEncrypted: encryptSecret('not-a-real-password', emailSecretKey(TEST_SECRET)), from: 'Desk <desk@hill.dev>', secure: false },
      { updatedBy: null },
    );
  });
  afterEach(async () => {
    resetEmailRuntime();
    await meta.db.destroy();
  });

  /** One run of the job, through the handler the worker calls. */
  async function run(opts: { withReport: boolean; thread?: EmailThread; autoSubmitted?: true; send?: (message: OutboundEmail) => Promise<void>; onAccepted?: (report: EmailSendReport, at: number) => Promise<void> }): Promise<{ sent: OutboundEmail[]; jobId: string; outcome: Promise<unknown> }> {
    const job = await enqueueEmail(
      { meta, secret: TEST_SECRET },
      { to: 'ava@hill.dev', templateKey: PASSWORD_RESET_TEMPLATE_KEY, locale: 'en_US', vars, ...(opts.withReport ? { report } : {}), ...(opts.thread === undefined ? {} : { thread: opts.thread }), ...(opts.autoSubmitted === undefined ? {} : { autoSubmitted: opts.autoSubmitted }) },
    );
    const sent: OutboundEmail[] = [];
    const registry = createJobRegistry();
    registerEmailSendHandler(registry, {
      meta,
      secret: TEST_SECRET,
      createTransport: () => ({
        send: async (message) => {
          sent.push(message);
          await opts.send?.(message);
        },
      }),
      ...(opts.onAccepted === undefined ? {} : { onAccepted: opts.onAccepted }),
    });
    const handler = registry.get(EMAIL_SEND_JOB_KIND)!;
    const ctx = { jobId: job!.id, kind: EMAIL_SEND_JOB_KIND, attempt: 1, maxAttempts: 5, signal: new AbortController().signal, progress: () => undefined, log: () => undefined };
    return { sent, jobId: job!.id, outcome: handler.run(handler.schema.parse(job!.payload) as never, ctx as never) };
  }

  it('leaves with the job\'s Message-ID and stamps the row once', async () => {
    const stamped: [EmailSendReport, number][] = [];
    const { sent, jobId, outcome } = await run({ withReport: true, onAccepted: async (r, at) => void stamped.push([r, at]) });
    await outcome;
    expect(sent).toHaveLength(1);
    expect(outboxJobOfMessageId(sent[0]?.messageId)).toBe(jobId);
    expect(stamped).toHaveLength(1);
    expect(stamped[0]?.[0]).toEqual(report);
  });

  it('finishes the job when the stamp fails, so the mail is not sent twice', async () => {
    const { sent, outcome } = await run({ withReport: true, onAccepted: async () => Promise.reject(new Error('the source is down')) });
    await expect(outcome).resolves.toBeDefined();
    expect(sent).toHaveLength(1);
  });

  it('stamps nothing when the relay refuses it', async () => {
    const stamped: unknown[] = [];
    const { outcome } = await run({ withReport: true, send: async () => Promise.reject(new Error('451 try later')), onAccepted: async (r) => void stamped.push(r) });
    await expect(outcome).rejects.toThrow('451');
    expect(stamped).toEqual([]);
  });

  it('a mail that names its thread leaves with the Message-ID it was written with, on every try, and the thread beside it', async () => {
    const thread: EmailThread = { messageId: '<edm.0k3m4n5p6q7r8s9t0vwxyz12ab@hill.dev>', inReplyTo: '<CAF1+a1@mail.gmail.com>', references: ['<CAF1+a0@mail.gmail.com>', '<CAF1+a1@mail.gmail.com>'] };
    const first = await run({ withReport: true, thread, autoSubmitted: true, send: async () => Promise.reject(new Error('451 try later')) });
    await expect(first.outcome).rejects.toThrow('451');
    const again = await run({ withReport: true, thread, autoSubmitted: true });
    await again.outcome;
    for (const message of [...first.sent, ...again.sent]) {
      expect(message).toMatchObject({ messageId: thread.messageId, inReplyTo: thread.inReplyTo, references: thread.references, autoSubmitted: true });
    }
  });

  it('gives a mail with no row no outbox id and no stamp', async () => {
    const stamped: unknown[] = [];
    const { sent, outcome } = await run({ withReport: false, onAccepted: async (r) => void stamped.push(r) });
    await outcome;
    expect(outboxJobOfMessageId(sent[0]?.messageId)).toBeNull();
    expect(stamped).toEqual([]);
  });
});
