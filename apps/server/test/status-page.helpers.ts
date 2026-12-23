// SPDX-License-Identifier: MIT
/**
 * A WORKSHOP AND A DELIVERIES ADD-ON WITH A STATUS PAGE EACH, installed for
 * real on a database of each engine and served whole: the desk reads every
 * job, two mechanics only their own, and a stranger holds nothing but a link.
 *
 *   jobs   1 Ana's, Mike's, ready     2 Ben's, Nora's, on the stand
 *   parts  two of job 1, one of job 2
 */
import { appTablesRepo, documentSequencesRepo, rolesRepo, settingsRepo, statusLinksRepo, usersRepo } from '@adminium/meta';
import { Writable } from 'node:stream';
import { pino } from 'pino';
import { expect } from 'vitest';

import { workshop, type Doc } from '../../../packages/manifest/test/status-pages-fixture.js';
import { decryptSecret, encryptSecret } from '../src/config/secrets.js';
import { createWriteService } from '../src/crud/write-service.js';
import { bindWriteValue } from '../src/crud/write-values.js';
import { emailSecretKey } from '../src/email/config.js';
import type { MailDoorReachFacts } from '../src/email/door-reach.js';
import { emailEnvelopeKey } from '../src/email/send.js';
import { createOutboxProducers } from '../src/outbox/producers.js';
import { createOutboxSender, type OutboxSender } from '../src/outbox/sender.js';
import type { TextPrepareInput, TextSendPath } from '../src/sms/send/path.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { addOnHarness, type Dialect, type Harness } from './app-add-ons.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

export const PUBLIC = 'https://bikes.example';
export const DAY = 86_400_000;
export const STAFF = { desk: 'workshop-desk', mike: 'workshop-mechanic', nora: 'workshop-mechanic', gil: 'workshop-greeter' } as const;
export type Staff = keyof typeof STAFF | 'owner';

/** The workshop with a state on its parts, in two languages; the parts a part of the app the owner may switch off; and a greeter, who reads no price. */
export function workshopWithStages(change: (doc: Doc) => void = () => undefined): Doc {
  const doc = workshop();
  const parts = doc['requiredSchema'].tables.find((table: Doc) => table['ref'] === 'parts');
  parts.columns.push({ ref: 'stage', type: 'enum', enum: ['ordered', 'here'], default: 'ordered', rules: { enumLabels: { labels: { ordered: { 'en-US': 'On order', 'de-DE': 'Bestellt' }, here: { 'en-US': 'Arrived', 'de-DE': 'Eingetroffen' } } } } });
  doc['statusPages'][0].lines.show.push({ column: 'stage', label: { 'en-US': 'State', 'de-DE': 'Stand' } });
  // The page closes by a moment it does not show, which not everybody may read.
  delete doc['statusPages'][0].steps.path[3].at;
  // Three bikes brought at once: one page of the visit, a line for each bike with steps of its own.
  const { steps } = doc['statusPages'][0];
  doc['requiredSchema'].tables.splice(1, 0, { ref: 'visits', keyField: 'id', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true }, { ref: 'total', type: 'money', scale: 2, nullable: true }, { ref: 'collected_at', type: 'timestamptz', nullable: true }] });
  doc['requiredSchema'].tables.find((table: Doc) => table['ref'] === 'jobs').columns.push({ ref: 'visit_id', type: 'fk', references: 'visits', nullable: true });
  doc['roles'][0].permissions.push('table:@visits:read', 'table:@visits:update');
  doc['roles'][1].permissions.push('table:@visits:read');
  doc['statusPages'].push({
    id: 'visit',
    table: 'visits',
    title: { 'en-US': 'Your visit', 'de-DE': 'Ihr Besuch' },
    show: [{ column: 'total', label: { 'en-US': 'Total', 'de-DE': 'Summe' } }],
    lines: { table: 'jobs', via: 'visit_id', steps: structuredClone(steps), show: [{ column: 'bike', label: { 'en-US': 'Bike', 'de-DE': 'Fahrrad' } }, { column: 'total', label: { 'en-US': 'Price', 'de-DE': 'Preis' } }] },
    person: 'customer_id',
    until: { after: 'collected_at' },
  });
  doc['modules'] = [{ id: 'parts-list', label: { 'en-US': 'Parts' }, default: 'on' }];
  parts.module = 'parts-list';
  doc['roles'].push({ key: 'greeter', name: 'Greeter', permissions: ['table:@jobs:read', 'table:@parts:read', 'page:@workshop-jobs:view'], limits: { jobs: { readable: doc['requiredSchema'].tables.find((table: Doc) => table['ref'] === 'jobs').columns.map((column: Doc) => String(column['ref'])).filter((ref: string) => ref !== 'total') } } });
  change(doc);
  return doc;
}

export interface Answer {
  statusCode: number;
  body: string;
  headers: Record<string, unknown>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the assertions reach into it freely
  json: () => any;
}

export interface StatusWorld {
  h: Harness;
  served: Served;
  log: () => string;
  people: Record<Staff, string>;
  /** The real id of one of a package's tables. */
  id: (ref: string, owner?: string) => Promise<string>;
  /** One row, each value spelled for the database as a save would. */
  insert: (ref: string, values: Record<string, unknown>, owner?: string) => Promise<void>;
  set: (ref: string, key: number, values: Record<string, unknown>, owner?: string) => Promise<void>;
  call: (who: Staff, method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, payload?: unknown) => Promise<Answer>;
  /** The session of one of the staff, for a request `call` cannot make. */
  cookie: (who: Staff) => Promise<string>;
  /** What staff ask of a job's link. */
  ask: (who: Staff, what: '' | '/renew' | '/end', job: number, more?: Record<string, unknown>) => Promise<Answer>;
  /** The token of a job's link, as staff copy it. */
  copy: (job: number, who?: Staff) => Promise<string>;
  /** A stranger opens a link. */
  open: (token: string, more?: { language?: string; headers?: Record<string, string> }) => Promise<Answer>;
  links: () => ReturnType<typeof statusLinksRepo>;
  /** Sends what the outbox holds; answers every mail so far, opened. */
  send: (secret?: string) => Promise<{ to: string; text: string; html: string }[]>;
  /** What the sender is told of this server, as the composition tells it. */
  reach: MailDoorReachFacts;
  /** What the outbox handed to the texts' path. */
  texts: TextPrepareInput[];
  /** The texts' path itself, where a case needs one that sends. */
  texting: Pick<TextSendPath, 'prepare' | 'queue'> | null;
  /** The sender those mails and texts go through. */
  sender: (secret?: string) => OutboxSender;
  close: () => Promise<void>;
}

let signIns = 0;

export const tokenIn = (link: string): string => /^https:\/\/bikes\.example\/x\/status#([A-Za-z0-9_-]{32})$/.exec(link)![1]!;

export async function statusWorld(dialect: Dialect, manifest: Doc = workshopWithStages()): Promise<StatusWorld> {
  const h = await addOnHarness(dialect);
  await h.stageApp(manifest);
  const installed = await h.install('workshop', String(manifest['version']));
  expect(installed.statusCode, installed.body).toBe(200);
  const hash = await adminPasswordHash();
  const users = usersRepo(h.meta);
  const roles = rolesRepo(h.meta);
  const people = {} as Record<Staff, string>;
  for (const [name, slug] of [...Object.entries(STAFF), ['owner', 'super-admin']] as [Staff, string][]) {
    people[name] = (await users.create({ email: `${name}@bikes.test`, name, passwordHash: hash })).id;
    await roles.assignToUser(people[name], (await roles.findBySlug(slug))!.id);
  }
  await settingsRepo(h.meta).set('system.publicOrigin', PUBLIC, { updatedBy: null });
  await settingsRepo(h.meta).set('email.smtp', { host: 'localhost', port: 587, user: 'postmaster', passEncrypted: encryptSecret('hunter2', emailSecretKey(TEST_SECRET)), from: 'Bikes <hello@bikes.example>', secure: false } as never);

  const ids = new Map<string, string>();
  const id: StatusWorld['id'] = async (ref, owner = 'workshop') => {
    const key = `${owner}:${ref}`;
    if (!ids.has(key)) {
      const record = (await appTablesRepo(h.meta).forConnection(h.connectionId)).find((one) => one.appKey === owner && one.ref === ref)!;
      ids.set(key, (await factsViewFor(h.meta, h.connectionId))!.table(record.tableName).id);
    }
    return ids.get(key)!;
  };
  const bound = async (ref: string, values: Record<string, unknown>, owner?: string) => {
    const table = (await factsViewFor(h.meta, h.connectionId))!.table(await id(ref, owner));
    return { table, values: Object.fromEntries(Object.entries(values).map(([column, value]) => [column, value === null ? null : bindWriteValue(table.columns.get(column)!, value, dialect)])) };
  };
  const db = async () => (await h.manager.data(h.connectionId)).db;
  const insert: StatusWorld['insert'] = async (ref, values, owner) => {
    const row = await bound(ref, values, owner);
    await (await db()).insertInto(row.table.id as never).values(row.values as never).execute();
  };
  const set: StatusWorld['set'] = async (ref, key, values, owner) => {
    const row = await bound(ref, values, owner);
    await (await db()).updateTable(row.table.id as never).set(row.values as never).where('id' as never, '=', key as never).execute();
  };

  await insert('customers', { id: 1, name: 'Ana Agreed', email: 'ana@rider.dev', mobile: '+4915123456789' });
  await insert('customers', { id: 2, name: 'Ben Booked', email: 'ben@rider.dev', mobile: null });
  await insert('jobs', { id: 1, number: 'J-1', customer_id: 1, state: 'ready', bike: 'Red tourer', pickup_address: '1 Secret Lane', total: '89.50', margin: '31.07', from_at: '2026-11-05T09:00:00Z', to_at: '2026-11-05T17:00:00Z', due_on: '2026-11-04', ready_at: '2026-11-04T15:30:00Z', mechanic_id: people.mike, desk_key: 'desk-only', pickup_code: 'PICKUP77' });
  await insert('jobs', { id: 2, number: 'J-2', customer_id: 2, state: 'working', bike: 'Blue racer', total: null, mechanic_id: people.nora });
  await insert('parts', { id: 1, job_id: 1, name: 'Chain', qty: 1, stage: 'here' });
  await insert('parts', { id: 2, job_id: 1, name: 'Brake pads', qty: 2, stage: 'ordered' });
  await insert('parts', { id: 3, job_id: 2, name: 'Saddle', qty: 1, stage: 'ordered' });

  const lines: string[] = [];
  const logger = pino({ level: 'trace' }, new Writable({ write: (chunk, _encoding, done) => (lines.push(String(chunk)), done()) }));
  const served = await servePublic(h as never, null, { ADMINIUM_DATA_DIR: h.dataDir }, { logger: logger as never });
  const cookies = new Map<Staff, string>();
  const cookie = async (who: Staff): Promise<string> => {
    if (!cookies.has(who)) {
      signIns += 1;
      const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.9.0.${String(signIns % 250)}`, payload: { email: `${who}@bikes.test`, password: ADMIN_PASSWORD } });
      expect(login.statusCode, login.body).toBe(200);
      cookies.set(who, sessionCookie(login.headers['set-cookie']));
    }
    return cookies.get(who)!;
  };
  const call: StatusWorld['call'] = async (who, method, path, payload) => {
    return served.composed.app.inject({ method, url: `/api/v1/${path}`, headers: { cookie: await cookie(who) }, ...(payload === undefined ? {} : { payload: payload as never }) });
  };
  const ask: StatusWorld['ask'] = async (who, what, job, more = {}) => call(who, 'POST', `status-links${what}`, { connection: h.connectionId, table: await id('jobs'), row: String(job), ...more });
  const texts: TextPrepareInput[] = [];
  const reach: MailDoorReachFacts = { networkFeatures: true, desktop: false, trustProxy: false };
  const path = { prepare: async (input: TextPrepareInput) => (texts.push(input), { action: 'skip', reason: 'not-connected' }) } as unknown as TextSendPath;
  const sender: StatusWorld['sender'] = (secret = TEST_SECRET) => {
    const viewFor = (connectionId: string) => factsViewFor(h.meta, connectionId);
    const writes = createWriteService({ sequences: documentSequencesRepo(h.meta) });
    const producers = createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor, writes });
    return createOutboxSender({ meta: h.meta, manager: h.manager, viewFor, writes, live: () => producers.live(), secret, reach, texts: () => (world.texting as TextSendPath | null) ?? path });
  };
  const world: StatusWorld = {
    h,
    served,
    log: () => lines.join(''),
    people,
    id,
    insert,
    set,
    call,
    cookie,
    ask,
    copy: async (job, who = 'desk') => {
      const res = await ask(who, '', job);
      expect(res.statusCode, res.body).toBe(200);
      return tokenIn(res.json().data.link);
    },
    open: async (token, more = {}) => served.composed.app.inject({ method: 'POST', url: '/x/status/api/open', headers: { host: 'bikes.example', origin: PUBLIC, ...more.headers }, payload: { token, ...(more.language === undefined ? {} : { language: more.language }) } }),
    links: () => statusLinksRepo(h.meta),
    send: async (secret = TEST_SECRET) => {
      await sender(secret).sendApp('workshop', Date.now());
      return (await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', 'email.send').orderBy('createdAt').orderBy('id').execute()).flatMap((job) => {
        const payload = (typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as { envelope: string };
        try {
          return [JSON.parse(decryptSecret(payload.envelope, emailEnvelopeKey(secret))) as { to: string; text: string; html: string }];
        } catch {
          return [];
        }
      });
    },
    reach,
    texts,
    texting: null,
    sender,
    close: async () => {
      await served.close();
      await h.close();
    },
  };
  return world;
}
