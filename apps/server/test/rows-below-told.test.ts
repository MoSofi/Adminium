// SPDX-License-Identifier: MIT
/**
 * A ROW MADE BELOW ANOTHER IS TOLD AS ONE MADE ON ITS OWN.
 *
 * The desk writes down a customer's answer in one save: the answer, and a
 * line for each thing they said yes or no to. The work a yes is owed
 * (`issues`), and the e-mail about it, are the line's. They were heard when
 * the customer sent the same tree on the public page, and when the desk saved
 * a line alone, but not when the desk saved it below its answer. Now:
 *
 *  - every row made below is told, after the record, in the order written:
 *    by a create, by a change that adds a line, by a template's rows;
 *  - its table's rule still runs once;
 *  - a line the save changed or took away is the record's change, and is
 *    told as none of its own;
 *  - a row made while a person rehearses is entered as a sample row before
 *    anything hears of it, the ones below the record included.
 */
import Fastify from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { tellRowBelow } from '../src/crud/after-record-write.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });
const text = (ref: string, nullable = false) => ({ ref, type: 'text', maxLength: 120, nullable });
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, nullable });
const at = (ref: string) => ({ ref, type: 'timestamptz', nullable: true });
const mail = (key: string) => ({ key, name: key, locales: { 'en-US': { subject: key, blocks: [{ block: 'email.text', data: { text: 'Hello.' } }] } } });
const rule = (key: string, table: string, action: Doc) => ({
  key,
  name: en(key),
  enabled: true,
  trigger: { kind: 'record', event: 'created', table },
  graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: key }, { id: 'do', kind: 'action', title: key, action }] },
});

const app: Doc = {
  kind: 'app',
  manifestVersion: 1,
  key: 'answers',
  name: 'Answers',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'MIT',
  description: { key: 'd', fallback: 'd' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.4.10' },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'people', keyField: 'name', columns: [id, text('name'), text('email')] },
      { ref: 'approvals', columns: [id, fk('person_id', 'people'), fk('kit_id', 'kits', true)], fromTemplate: { column: 'kit_id', tasks: 'kit_lines', children: 'approval_lines', copy: ['part', 'said', 'person_id'] } },
      { ref: 'approval_lines', columns: [id, fk('approval_id', 'approvals'), fk('person_id', 'people'), text('part'), { ref: 'said', type: 'enum', enum: ['yes', 'no'] }] },
      { ref: 'line_notes', columns: [id, fk('line_id', 'approval_lines'), fk('person_id', 'people'), text('note')] },
      { ref: 'work', columns: [id, fk('line_id', 'approval_lines', true), text('part')] },
      { ref: 'marks', columns: [id, text('name')] },
      { ref: 'kits', columns: [id, text('name')] },
      { ref: 'kit_lines', columns: [id, fk('kit_id', 'kits'), fk('person_id', 'people'), text('part'), { ref: 'said', type: 'enum', enum: ['yes', 'no'] }] },
      { ref: 'calls', columns: [id, fk('person_id', 'people'), fk('kit_id', 'kits')] },
      { ref: 'messages', columns: [id, { ref: 'kind', type: 'enum', enum: ['thanks', 'agreed', 'noted'] }, { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' }, text('to_address', true), at('due_at'), at('sent_at'), text('error', true), fk('person_id', 'people', true), fk('approval_id', 'approvals', true), fk('line_id', 'approval_lines', true), fk('note_id', 'line_notes', true)] },
    ],
  },
  issues: [{ key: 'work', when: { table: 'approval_lines', column: 'said', to: ['yes'] }, make: 'work', link: 'line_id', values: { part: { from: 'part' } } }],
  outbox: {
    table: 'messages',
    columns: { kind: 'kind', status: 'status', to: 'to_address', due: 'due_at', sentAt: 'sent_at', error: 'error' },
    links: { approval: 'approval_id', line: 'line_id', note: 'note_id' },
    recipient: { via: 'person_id', table: 'people', email: 'email', name: 'name' },
    kinds: { thanks: 'answers-thanks', agreed: 'answers-agreed', noted: 'answers-noted' },
    classes: { thanks: 'service', agreed: 'service', noted: 'service' },
    producers: [
      { kind: 'agreed', link: 'line_id', onCreate: { table: 'approval_lines', where: { column: 'said', eq: 'yes' } } },
      { kind: 'thanks', link: 'approval_id', onCreate: { table: 'approvals' } },
      { kind: 'noted', link: 'note_id', onCreate: { table: 'line_notes' } },
    ],
  },
  emailTemplates: ['answers-thanks', 'answers-agreed', 'answers-noted'].map(mail),
  automations: [rule('marked', 'approval_lines', { kind: 'record.create', table: 'marks', values: { name: '{{record.part}}' } }), rule('called', 'calls', { kind: 'record.create', table: 'approvals', values: { person_id: '{{record.person_id}}', kit_id: '{{record.kit_id}}' } })],
  roles: [{ key: 'desk', name: 'Desk', permissions: ['table:@people:read', ...['approvals', 'approval_lines', 'line_notes'].flatMap((table) => ['read', 'create', 'update', 'delete'].map((right) => `table:@${table}:${right}`)), 'page:@ans-people:view'] }],
  pages: [{ ref: 'ans-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
};

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`rows made below a record, told [${dialect}]`, () => {
    let s: WholeServer;
    let ava = 0;
    const real = (ref: string) => s.t(ref).split('.').pop()!;
    const add = async (ref: string, values: Doc): Promise<number> => {
      const res = await s.make('owner', ref, values);
      expect(said(res), res.body).toBe('ok');
      return Number((res.json() as { data: { id: unknown } }).data.id);
    };
    const line = (part: string, answer: string, more: Doc = {}) => ({ values: { person_id: ava, part, said: answer }, ...more });
    const save = async (method: 'POST' | 'PATCH', rest: string, body: Doc): Promise<number> => {
      const res = await s.send('dana', method, `/api/v1/data/${s.connectionId}/${s.t('approvals')}${rest}`, body);
      expect(said(res), res.body).toBe('ok');
      return Number((res.json() as { data: { id: unknown } }).data.id);
    };
    /** What the last save set off, and nothing before it: the messages in the order queued, the work owed, the rule's marks. */
    const seen = { messages: 0, work: 0, marks: 0 };
    const since = async () => {
      await s.jobs({ all: true });
      const of = async (ref: 'messages' | 'work' | 'marks', column: string) => {
        const rows = await s.rows(`SELECT id, ${column} AS v FROM ${real(ref)} WHERE id > ${String(seen[ref])} ORDER BY id`);
        seen[ref] = Number(rows.at(-1)?.['id'] ?? seen[ref]);
        return rows.map((row) => String(row['v']));
      };
      return { messages: await of('messages', 'kind'), work: (await of('work', 'part')).sort(), marks: (await of('marks', 'name')).sort() };
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, app, { people: { dana: ['desk'] }, smtp: true });
      ava = await add('people', { name: 'Ava', email: 'ava@hill.dev' });
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    });

    it('a create: the record first, then each row below it a level at a time, each heard once', async () => {
      const [lines, notes] = ['approval_lines', 'line_notes'];
      const approval = await save('POST', '', { values: { person_id: ava }, children: { [lines]: [line('Screen', 'yes', { children: { [notes]: [{ values: { person_id: ava, note: 'Today' } }] } }), line('Battery', 'no'), line('Back', 'yes')] } });
      expect(await since()).toEqual({ messages: ['thanks', 'agreed', 'agreed', 'noted'], work: ['Back', 'Screen'], marks: ['Back', 'Battery', 'Screen'] });
      // The very line, saved alone, is told the same.
      await s.send('dana', 'POST', `/api/v1/data/${s.connectionId}/${s.t(lines)}`, { values: { approval_id: approval, person_id: ava, part: 'Camera', said: 'yes' } });
      expect(await since()).toEqual({ messages: ['agreed'], work: ['Camera'], marks: ['Camera'] });
    });

    it('a change that adds a line tells the line; one it changes or takes away is told as nothing of its own', async () => {
      const approval = await save('POST', '', { values: { person_id: ava }, children: { approval_lines: [line('Port', 'no'), line('Glass', 'no')] } });
      expect(await since()).toEqual({ messages: ['thanks'], work: [], marks: ['Glass', 'Port'] });
      const [port] = await s.rows(`SELECT id FROM ${real('approval_lines')} WHERE part = 'Port'`);
      await save('PATCH', `/${String(approval)}`, { values: {}, children: { approval_lines: [{ key: { id: Number(port!['id']) }, values: { part: 'Port cover' } }, line('Speaker', 'yes')] } });
      expect((await s.rows(`SELECT part FROM ${real('approval_lines')} WHERE approval_id = ${String(approval)} ORDER BY id`)).map((row) => row['part'])).toEqual(['Port cover', 'Speaker']);
      expect(await since()).toEqual({ messages: ['agreed'], work: ['Speaker'], marks: ['Speaker'] });
    });

    it("a template's rows are told, whoever makes the record from it: a person, or a rule", async () => {
      const kit = await add('kits', { name: 'Usual' });
      await add('kit_lines', { kit_id: kit, person_id: ava, part: 'Clean', said: 'yes' });
      await save('POST', '', { values: { person_id: ava, kit_id: kit } });
      expect(await since()).toEqual({ messages: ['thanks', 'agreed'], work: ['Clean'], marks: ['Clean'] });
      await add('calls', { person_id: ava, kit_id: kit });
      expect(await since()).toEqual({ messages: ['thanks', 'agreed'], work: ['Clean'], marks: ['Clean'] });
    });
  });
}

describe('a row made below while a person rehearses', () => {
  it('is entered as a sample row before anything hears of it; a stranger’s is entered by its own door', async () => {
    const order: string[] = [];
    const server = Fastify();
    server.decorate('rehearsalRows', { onCreate: async (row: { userId: string }) => void order.push(`sample for ${row.userId}`) } as never);
    server.decorate('outbox', { onRecordEvent: async () => void order.push('mail') } as never);
    const table = { id: 'main.lines', name: 'lines', primaryKey: ['id'], columns: new Map() } as never;
    const one = { connectionId: 'c', table, row: { id: 7 } };
    await tellRowBelow(server, { ...one, origin: 'dashboard', request: { user: { id: 'usr_1' } } as never });
    await tellRowBelow(server, { ...one, origin: 'public', request: { user: { id: 'usr_1' } } as never });
    expect(order).toEqual(['sample for usr_1', 'mail', 'mail']);
    await server.close();
  });
});
