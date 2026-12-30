// SPDX-License-Identifier: MIT
/**
 * A message's row reads "sent" from the moment its email is queued. Whatever
 * ends that email without its going says so on the row: a cancelled job, a row
 * that could not be told the first time, a server that stopped in the middle.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { jobsRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { EMAIL_SEND_JOB_KIND } from '../src/email/send.js';
import { EMAIL_UNDELIVERED_JOB_KIND } from '../src/jobs/email-send.js';
import { OUTBOX_UNFINISHED_JOB_KIND } from '../src/outbox/sender.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

const manifest = {
  kind: 'app',
  manifestVersion: 1,
  key: 'staffapp',
  name: 'Staff',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Staff.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['outbox.relayAcceptedAt'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'people', keyField: 'email', columns: [id, { ref: 'email', type: 'text', maxLength: 254, nullable: true }] },
      {
        ref: 'messages',
        columns: [
          id,
          { ref: 'kind', type: 'enum', enum: ['notice'] },
          { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
          { ref: 'to_address', type: 'text', maxLength: 254 },
          { ref: 'error', type: 'text', maxLength: 500, nullable: true },
          { ref: 'person_id', type: 'fk', references: 'people', nullable: true },
          { ref: 'sent_at', type: 'timestamptz', nullable: true },
          { ref: 'accepted_at', type: 'timestamptz', nullable: true },
        ],
      },
    ],
  },
  outbox: {
    table: 'messages',
    columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', sentAt: 'sent_at', relayAcceptedAt: 'accepted_at' },
    recipient: { via: 'person_id', table: 'people', email: 'email' },
    kinds: { notice: 'staffapp-notice' },
    classes: { notice: 'service' },
  },
  emailTemplates: [{ key: 'staffapp-notice', name: 'Notice', locales: { 'en-US': { subject: 'A notice', blocks: [{ block: 'email.text', data: { text: 'Hello.' } }] } } }],
  pages: [{ ref: 'staff-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
};

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`"sent" is true [${dialect}]`, () => {
    let s: WholeServer;
    const quoted = (): string => {
      const [schema, name] = s.t('messages').includes('.') ? s.t('messages').split('.') : [null, s.t('messages')];
      return dialect === 'postgres' ? `"${schema!}"."${name!}"` : name!;
    };
    const message = async (to = 'ava@hill.dev'): Promise<number> => {
      const res = await s.make('owner', 'messages', { kind: 'notice', to_address: to });
      expect(said(res), res.body).toBe('ok');
      return Number((res.json() as { data: { id: unknown } }).data.id);
    };
    const row = async (key: number): Promise<Record<string, unknown>> => (await s.rows(`SELECT status, sent_at, error FROM ${quoted()} WHERE id = ${String(key)}`))[0]!;
    const waiting = async (kind: string) => await s.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', kind).where('status', '=', 'pending').execute();

    beforeAll(async () => {
      s = await wholeServer(dialect, manifest, { smtp: true });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('a cancelled email is not sent, and its row says so', async () => {
      const key = await message();
      await s.app.outboxSender.sendApp('staffapp');
      expect(await row(key)).toMatchObject({ status: 'sent' });
      const [job] = await waiting(EMAIL_SEND_JOB_KIND);
      const res = await s.send('owner', 'POST', `/api/v1/jobs/${job!.id}/cancel`);
      expect(res.statusCode, res.body).toBe(200);
      expect(await row(key)).toMatchObject({ status: 'failed', error: 'Not delivered: the email was cancelled before it was sent' });
    });

    it('a row that cannot be told at once is told a little later', async () => {
      const key = await message();
      await s.app.outboxSender.sendApp('staffapp');
      const [job] = await waiting(EMAIL_SEND_JOB_KIND);
      const away = vi.spyOn(s.app.outboxSender, 'markUndelivered').mockRejectedValue(new Error('the database is away'));
      expect((await s.send('owner', 'POST', `/api/v1/jobs/${job!.id}/cancel`)).statusCode).toBe(200);
      away.mockRestore();
      expect(await row(key)).toMatchObject({ status: 'sent' });
      expect(await waiting(EMAIL_UNDELIVERED_JOB_KIND)).toHaveLength(1);
      await s.jobs();
      expect(await row(key)).toMatchObject({ status: 'failed', error: 'Not delivered: the email was cancelled before it was sent' });
    });

    it('an address that no mail server can be given is saved, and its row says at once why nothing went', async () => {
      // One that reads like an address, and whose domain has no form that mail knows.
      const key = await message('ava@xn--\u00fc.dev');
      await s.app.outboxSender.sendApp('staffapp');
      expect(await row(key)).toMatchObject({ status: 'sent' });
      await s.handOver();
      expect(await row(key)).toMatchObject({ status: 'failed', error: 'Not delivered: the recipient is not an e-mail address that mail can be sent to' });
      // Not tried again: nothing of it would change.
      expect(await waiting(EMAIL_SEND_JOB_KIND)).toEqual([]);
    });

    it('a look that could not be queued costs one message, and not the whole pass', async () => {
      const keys = [await message(), await message(), await message()];
      const waited = (await waiting(EMAIL_SEND_JOB_KIND)).length;
      // The store fails once, just as the first of them asks for the look.
      let failed = 0;
      const real = s.meta.db.insertInto.bind(s.meta.db);
      const once = vi.spyOn(s.meta.db, 'insertInto').mockImplementation(((table: string) => {
        if (table === 'adminium_jobs' && failed === 0) {
          failed += 1;
          throw new Error('the store is away for a moment');
        }
        return real(table as never);
      }) as never);
      await s.app.outboxSender.sendApp('staffapp');
      once.mockRestore();
      expect(failed).toBe(1);
      const states = await Promise.all(keys.map(async (key) => (await row(key))['status']));
      expect(states.sort()).toEqual(['failed', 'sent', 'sent']);
      expect((await waiting(EMAIL_SEND_JOB_KIND)).length - waited).toBe(2);
      expect(await waiting(OUTBOX_UNFINISHED_JOB_KIND)).toEqual([]);
      await sql`delete from adminium_jobs where kind = ${EMAIL_SEND_JOB_KIND}`.execute(s.meta.db);
    });

    it('a server that stops between the two leaves a look behind, which says what did not go, and only that', async () => {
      const [went, lost] = [await message(), await message()];
      const now = Date.now();
      await s.app.outboxSender.sendApp('staffapp', now);
      // A pass that ended leaves nothing waiting.
      expect(await waiting(OUTBOX_UNFINISHED_JOB_KIND)).toEqual([]);
      const mails = await waiting(EMAIL_SEND_JOB_KIND);
      expect(mails).toHaveLength(2);
      // As if it had stopped before the second email was queued.
      const second = mails.find((one) => (typeof one.payload === 'string' ? one.payload : JSON.stringify(one.payload)).replaceAll(' ', '').includes(`"pk":{"id":${String(lost)}}`))!;
      await sql`delete from adminium_jobs where id = ${second.id}`.execute(s.meta.db);
      await jobsRepo(s.meta).enqueue({ kind: OUTBOX_UNFINISHED_JOB_KIND, payload: { app: 'staffapp', connectionId: s.connectionId, since: now } });
      await s.jobs({ except: [EMAIL_SEND_JOB_KIND] });
      expect(await row(went)).toMatchObject({ status: 'sent', error: null });
      expect(await row(lost)).toMatchObject({ status: 'failed', sent_at: null, error: 'Not sent: the server stopped before the email was ready' });
    });
  });
}
