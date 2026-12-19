// SPDX-License-Identifier: MIT
/**
 * THE FILES A CUSTOMER SENDS THE DESK FROM THE WEB, on SQLite, Postgres and
 * MySQL: taken through the stranger's file door with the mail's own types,
 * held by the form's or the reply's write, written as files rows of its
 * message and made those rows' own once it commits. A file already taken,
 * one taken for another column, or one the store never gave is refused, and
 * nothing of the message is written; a press repeated holds nothing twice.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';

import { filesRepo, publicUploadsRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, helpDeskTables } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { trustedDigestKey } from '../src/desk/trusted.js';
import { createDeskCustomerDoor, type DeskCustomerDoor } from '../src/desk/customer.js';
import { createDeskIntake } from '../src/desk/intake.js';
import type { DeskTarget } from '../src/desk/mail/rows.js';
import { createDeskMailWiring } from '../src/desk/mail/wiring.js';
import { createDeskWebFiles, DESK_WEB_FILE_TYPES, deskFileBinding } from '../src/desk/web-files.js';
import { addressKey } from '../src/public-api/claim-code.js';
import { columnUploadKey } from '../src/public-uploads/columns.js';
import { COLUMN_UPLOAD_KIND, createPublicUploads, type PublicUploads } from '../src/public-uploads/store.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { createTestFileStore } from './helpers/file-store.js';
import { png } from './picture-images.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const SECRET = 'a-test-secret-of-some-length-0123456789';
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n', 'latin1');

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a customer's files from the web [${dialect}]`, () => {
    let s: WholeServer;
    let db: Kysely<SourceDatabase>;
    let door: DeskCustomerDoor;
    let desk: DeskTarget & { key: string };
    let uploads: PublicUploads;
    let dataDir = '';
    let customer = '';
    let filesTable = '';
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      if (dialect === 'mysql') return Number((await db.insertInto(real(ref) as never).values(values as never).executeTakeFirstOrThrow()).insertId);
      return Number(((await db.insertInto(real(ref) as never).values(values as never).returning('id' as never).executeTakeFirstOrThrow()) as { id: unknown }).id);
    };
    /** One file up, as the desk's file route takes it. */
    const take = async (name: string, bytes: Buffer, binding = deskFileBinding(s.connectionId, filesTable)): Promise<string> => {
      const taken = await uploads.take({ source: Readable.from([bytes]), name, binding, ip: '203.0.113.9', kinds: [], types: DESK_WEB_FILE_TYPES, maxBytes: 1024 * 1024 });
      if (!taken.ok) throw new Error(`refused: ${taken.code}`);
      return taken.upload.id;
    };
    const filesOf = async (ticketId: string) => s.rows(`SELECT id, message_id, file_id, name, type, size, scanned FROM ${real('ticket_files')} WHERE ticket_id = '${ticketId}' ORDER BY id`);
    const asker = () => ({ kind: 'customer' as const, customerId: customer });

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest({ tables: helpDeskTables() }), { people: { ana: ['agent'] } });
      db = (await s.manager.data(s.connectionId)).db as Kysely<SourceDatabase>;
      dataDir = await mkdtemp(join(tmpdir(), 'desk-web-files-'));
      uploads = createPublicUploads({ meta: s.meta, storage: createTestFileStore({ dataDir, meta: s.meta }), secret: SECRET });
      const reader = `desk:${s.connectionId}:${s.t('tickets')}`;
      const mail = createDeskMailWiring({
        meta: s.meta,
        secret: SECRET,
        manager: s.manager,
        viewFor: (connectionId) => factsViewFor(s.meta, connectionId),
        mailboxes: { byAccount: async () => null, list: async () => [{ reader, address: 'help@hearth.example' } as never] },
        addressSecret: addressKey(SECRET),
        ownAddresses: async () => ['help@hearth.example'],
      });
      const intake = createDeskIntake({ meta: s.meta, addressKey: (address) => mail.keys.addressKey(address), webFiles: createDeskWebFiles({ meta: s.meta }) });
      mail.joinIntake(intake);
      door = createDeskCustomerDoor({ meta: s.meta, digestKey: trustedDigestKey('a-test-secret-of-some-length-0123456789'), intake, links: mail.links, ownAddress: (address) => mail.ownAddress(address), mailReady: async () => true });
      desk = { ...(await mail.target(reader))!, key: reader };
      filesTable = s.t('ticket_files');
      const team = await insert('teams', { name: 'Kettles' });
      await insert('inboxes', { name: 'Help', address: 'help@hearth.example', team_id: String(team), priority: 'normal' });
      await insert('desk_settings', { per_person: 0, web_form_on: 1, reopen_days: 7, unconfirmed_days: 14 });
      customer = String(await insert('customers', { name: 'Marta Kovac', email: 'marta.kovac@lumen.example' }));
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      if (dataDir !== '') await rm(dataDir, { recursive: true, force: true });
    });

    const form = (retryKey: string, files: string[]) =>
      door.form(desk, { subject: 'It will not pair', body: 'Photo and manual attached.', name: null, email: null, topicId: null, columns: {}, language: null, retryKey, files }, { customerId: customer, keyId: 'key_web_files' });

    it("a form's files are written as its first message's and become those rows' own", async () => {
      const shot = await take('photo.png', png({ width: 4, height: 4 }).bytes);
      const manual = await take('manual.pdf', PDF);
      const made = await form('web-files-form-0001', [shot, manual]);
      expect(made).toMatchObject({ ok: true, created: true });
      if (!made.ok) return;
      const rows = await filesOf(made.ticketId);
      expect(rows.map((row) => [row['name'], row['type'], row['scanned']])).toEqual([
        ['photo.png', 'image/png', 'not_scanned'],
        ['manual.pdf', 'application/pdf', 'not_scanned'],
      ]);
      const [message] = await s.rows(`SELECT id FROM ${real('ticket_messages')} WHERE ticket_id = '${made.ticketId}'`);
      expect(rows.every((row) => String(row['message_id']) === String(message!['id']))).toBe(true);
      for (const row of rows) {
        const file = (await filesRepo(s.meta).findById(String(row['file_id'])))!;
        expect(file).toMatchObject({ kind: 'upload', entityConnectionId: s.connectionId, entityId: String(row['id']) });
        expect(file.attachedAt).not.toBeNull();
      }
      // Each upload row is closed: its file is the row's now, and no other write can name it.
      for (const upload of await publicUploadsRepo(s.meta).findMany([shot, manual])) expect(upload).toMatchObject({ fileId: null, removedAt: expect.any(Number) });
      // The same press again: where it landed, nothing held twice.
      expect(await form('web-files-form-0001', [shot, manual])).toMatchObject({ ok: true, ticketId: made.ticketId, created: false });
      expect(await filesOf(made.ticketId)).toHaveLength(2);
    });

    it("a reply's files join its message; a file already taken, one for another column or one never given is refused, and nothing is written", async () => {
      const first = await take('first.png', png({ width: 2, height: 2 }).bytes);
      const made = await form('web-files-form-0002', [first]);
      if (!made.ok || made.code === null) throw new Error('refused');
      const messages = async () => Number((await s.rows(`SELECT count(*) AS n FROM ${real('ticket_messages')} WHERE ticket_id = '${made.ticketId}'`))[0]!['n']);
      const before = await messages();
      // Already the first message's.
      expect(await door.reply(desk, asker(), made.code, { body: 'Again.', retryKey: 'web-files-reply-0001', files: [first] })).toEqual({ ok: false, reason: 'files' });
      // Taken for another table's file column: not a file for the desk.
      const elsewhere = await take('other.png', png({ width: 2, height: 2 }).bytes, { kind: COLUMN_UPLOAD_KIND, key: columnUploadKey(s.connectionId, s.t('customers'), 'file_id') });
      expect(await door.reply(desk, asker(), made.code, { body: 'Again.', retryKey: 'web-files-reply-0002', files: [elsewhere] })).toEqual({ ok: false, reason: 'files' });
      expect(await door.reply(desk, asker(), made.code, { body: 'Again.', retryKey: 'web-files-reply-0003', files: ['x'.repeat(32)] })).toEqual({ ok: false, reason: 'files' });
      expect(await messages()).toBe(before);
      // One sent for it: on the reply's own message.
      const second = await take('second.pdf', PDF);
      expect(await door.reply(desk, asker(), made.code, { body: 'One more.', retryKey: 'web-files-reply-0004', files: [second] })).toMatchObject({ ok: true });
      const [reply] = await s.rows(`SELECT id FROM ${real('ticket_messages')} WHERE ticket_id = '${made.ticketId}' AND body = 'One more.'`);
      const rows = await filesOf(made.ticketId);
      expect(rows.map((row) => [row['name'], String(row['message_id']) === String(reply!['id'])])).toEqual([
        ['first.png', false],
        ['second.pdf', true],
      ]);
      // The refused one taken for another column waits on, still its own.
      expect((await publicUploadsRepo(s.meta).findMany([elsewhere]))[0]).toMatchObject({ attachedAt: null, removedAt: null });
      // And the thread's file is the one who reads the request's to download.
      const found = await door.file(desk, asker(), made.code, String(rows[1]!['id']));
      expect(found).toMatchObject({ fileId: String(rows[1]!['file_id']), rowId: String(rows[1]!['id']) });
      expect(await door.file(desk, { kind: 'customer', customerId: '999999' }, made.code, String(rows[1]!['id']))).toBeNull();
    });
  });
}
