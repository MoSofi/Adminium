// SPDX-License-Identifier: MIT
/**
 * MAIL THAT HOLDS ONLY WHAT ITS READER MAY READ (`readsAs`, `from.entry`,
 * `except`, `onlyWithRows`), on SQLite, Postgres and MySQL, over a whole
 * server: spaces a plan covers, and the mail about an answer and of a week.
 *
 * Asked as a member of the higher plan, one of the lower, one whose membership
 * ended and somebody who never had one; and for each thing that can change
 * between queueing and sending. The weekly list is held against the page it is
 * read through, person by person.
 */
import { emailTemplatesRepo, documentSequencesRepo, membershipsRepo, publicKeysRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { readerMail } from '../../../packages/manifest/test/reader-mail-fixture.js';
import { createWriteService } from '../src/crud/write-service.js';
import { clockMoment, clockSpan } from '../src/outbox/clock-moment.js';
import { createOutboxProducers } from '../src/outbox/producers.js';
import { NOT_THEIRS, NOTHING_TO_TELL, ONLY_IN_TEST } from '../src/outbox/sender.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailOf, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.14' }));

const DAY = 86_400_000;
const MINUTE = 60_000;
const when = (ms: number): string => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

describe('one mail a week or a day, on the venue’s clock', () => {
  const span = (weekly: boolean, moment: string, zone: string) => {
    const { from, to } = clockSpan(weekly, Date.parse(moment), zone);
    return [new Date(from).toISOString(), new Date(to).toISOString()];
  };
  it('is Monday to Sunday, and midnight to midnight', () => {
    expect(span(true, '2026-12-23T09:00:00Z', 'UTC')).toEqual(['2026-12-21T00:00:00.000Z', '2026-12-28T00:00:00.000Z']);
    expect(span(false, '2026-12-23T08:00:00Z', 'UTC')).toEqual(span(false, '2026-12-23T21:00:00Z', 'UTC'));
    // Late on a Sunday in Berlin is still that week there, though Monday has not come in London either.
    expect(span(true, '2026-12-27T22:30:00Z', 'Europe/Berlin')).toEqual(['2026-12-20T23:00:00.000Z', '2026-12-27T23:00:00.000Z']);
    expect(span(true, '2026-12-27T23:30:00Z', 'Europe/Berlin')[0]).toBe('2026-12-27T23:00:00.000Z');
  });
  it('keeps to the clock where it is changed: a day of 23 hours, and one with no midnight', () => {
    expect(span(false, '2026-03-29T12:00:00Z', 'Europe/Berlin')).toEqual(['2026-03-28T23:00:00.000Z', '2026-03-29T22:00:00.000Z']);
    expect(span(false, '2026-09-06T15:00:00Z', 'America/Santiago')).toEqual(['2026-09-06T04:00:00.000Z', '2026-09-07T03:00:00.000Z']);
  });
});

describe.each(LEGS)('mail judged for its reader — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let sent = 0;
  const memberships: Record<string, string> = {};
  const yes = dialect === 'postgres' ? 'true' : '1';
  const no = dialect === 'postgres' ? 'false' : '0';
  const send = (later = 0) => (shop.composed.app as unknown as { outboxSender: { sendApp(app: string, now?: number): Promise<number> } }).outboxSender.sendApp('studio', Date.now() + later);
  /** The mails sent since the last asked. */
  const mails = async () => {
    const all = (await mailOf(h.meta)).filter((one) => one.template.startsWith('studio-'));
    const fresh = all.slice(sent);
    sent = all.length;
    return fresh;
  };
  const queue = async (kind: string, person: number, comment: number | null, to?: string) => {
    const address = to ?? String((await h.rows(`select email from customers where id = ${String(person)}`))[0]!['email']);
    await h.rows(`insert into messages (kind, status, to_address, customer_id, comment_id, due) values ('${kind}', 'queued', '${address}', ${String(person)}, ${comment === null ? 'null' : String(comment)}, '${when(Date.now() - MINUTE)}')`);
  };
  /** What became of each message, by person. */
  const fates = async () => Object.fromEntries((await h.rows('select customer_id, status, error from messages order by id')).map((row) => [Number(row['customer_id']), row['status'] === 'sent' ? 'sent' : `${String(row['status'])}: ${String(row['error'])}`]));
  const skipped = `skipped: ${NOT_THEIRS}`;
  let membersTable = '';
  const start = async (customerKey: string, planKey: string, mode: 'live' | 'test' = 'live') => {
    const repo = membershipsRepo(h.meta);
    const made = await repo.start({ connectionId: h.connectionId, appKey: 'studio', membersTable, customerKey, way: 'link', provider: null, mode, planKey, priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
    if (!made.ok) throw new Error('slot taken');
    memberships[customerKey] = made.membership.id;
    return (await repo.move(made.membership.id, made.membership.version, { paidThrough: Date.now() + 20 * DAY }))!;
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, readerMail());
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    membersTable = tables.find((one) => one.name === 'memberships')!.id;
    await mailReady(h.meta);
    await h.rows(`insert into settings (id, shop_name, weekly_day, weekly_at) values (1, 'The Commons', null, null)`);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia Vale', 'mia@harbour-mail.net'), (2, 'Noor', 'noor@harbour-mail.net'), (3, 'Ola', 'ola@harbour-mail.net'), (4, 'Pia', 'pia@harbour-mail.net'), (5, 'Wil', 'wil@harbour-mail.net')`);
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods) values (7, 'Basic', 10.00, 'month', 1, null, ${yes}, null, null, null), (8, 'Plus', 30.00, 'month', 1, null, ${yes}, null, null, null)`);
    await h.rows(`insert into spaces (id, name) values (1, 'Commons'), (2, 'Plus room')`);
    await h.rows(`insert into plan_spaces (id, plan_id, space_id) values (1, 7, 1), (2, 8, 1), (3, 8, 2)`);
    const now = Date.now();
    await h.rows(
      `insert into posts (id, space_id, author_id, title, score, hidden, posted_at, desk_note) values (1, 1, 5, 'Welcome', 3, ${no}, '${when(now - DAY)}', 'reported twice'), (2, 1, 5, 'Scandal', 9, ${yes}, '${when(now - DAY)}', null), (3, 2, 5, 'Merger', 8, ${no}, '${when(now - 2 * DAY)}', null), (4, 1, 2, 'Bread', 5, ${no}, '${when(now - DAY)}', null), (5, 1, null, 'Long ago', 7, ${no}, '${when(now - 30 * DAY)}', null)`,
    );
    await h.rows(`insert into comments (id, post_id, space_id, author_id, body, desk_note) values (1, 1, 1, 5, 'Hello wheat', 'spam score 4'), (2, 3, 2, 5, 'Secret wheat', null), (3, 2, 1, 5, 'About the scandal', null)`);
    const repo = membershipsRepo(h.meta);
    await start('1', '8');
    await start('2', '7');
    const olas = await start('3', '8');
    await repo.move(olas.id, olas.version, { status: 'ended', paidThrough: Date.now() - DAY });
    await start('5', '7');
    shop = await servePublic(h, (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!);
    g = guest(shop, h);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
  });
  beforeEach(async () => {
    if (!available) return;
    await h.rows('delete from messages');
    await h.rows('delete from hidden_people');
    await mails();
  });

  it.skipIf(!available)('an answer is told to who may read it, and to nobody else', async () => {
    for (const person of [1, 2, 3, 4]) await queue('answered', person, 2);
    await send();
    expect(await fates()).toEqual({ 1: 'sent', 2: skipped, 3: skipped, 4: skipped });
    const out = await mails();
    expect(out.map((one) => one.to)).toEqual(['mia@harbour-mail.net']);
    expect(out[0]!.text).toContain('They wrote: Secret wheat');
    // The Commons is open to both plans.
    await h.rows('delete from messages');
    for (const person of [1, 2, 3, 4]) await queue('answered', person, 1);
    await send();
    expect(await fates()).toEqual({ 1: 'sent', 2: 'sent', 3: skipped, 4: skipped });
    expect((await mails()).length).toBe(2);
  });

  it.skipIf(!available)('a post hidden, a comment removed, a membership ended after it was queued: nothing goes', async () => {
    await queue('answered', 1, 3);
    await queue('answered', 2, 1);
    await h.rows(`update posts set hidden = ${yes} where id = 1`);
    await send();
    expect(await fates()).toEqual({ 1: skipped, 2: skipped });
    await h.rows(`update posts set hidden = ${no} where id = 1`);

    await h.rows('delete from messages');
    await queue('answered', 2, 1);
    const repo = membershipsRepo(h.meta);
    const noors = (await repo.get(memberships['2']!))!;
    expect(await repo.move(noors.id, noors.version, { status: 'ended', paidThrough: Date.now() - DAY })).not.toBeNull();
    await send();
    expect(await fates()).toEqual({ 2: skipped });
    // She joins again.
    await start('2', '7');

    // The message names nothing any more.
    await h.rows('delete from messages');
    await queue('answered', 2, null);
    await send();
    expect(await fates()).toEqual({ 2: skipped });
    expect(await mails()).toEqual([]);
  });

  it.skipIf(!available)('says why somebody who joined in test mode gets none, and still tells them nothing', async () => {
    const trying = await start('4', '8', 'test');
    await queue('answered', 4, 2);
    // Ola's membership ended: a test one is not what is missing.
    await queue('answered', 3, 2);
    await send();
    expect(await fates()).toEqual({ 3: skipped, 4: `skipped: ${ONLY_IN_TEST}` });
    expect(await mails()).toEqual([]);
    // Hidden from everybody, it is not theirs in test mode either.
    await h.rows('delete from messages');
    await h.rows(`update posts set hidden = ${yes} where id = 3`);
    await queue('answered', 4, 2);
    await send();
    expect(await fates()).toEqual({ 4: skipped });
    await h.rows(`update posts set hidden = ${no} where id = 3`);
    await membershipsRepo(h.meta).move(trying.id, trying.version, { status: 'ended', paidThrough: Date.now() - DAY });
  });

  it.skipIf(!available)('goes to the person’s own address, never to one somebody typed', async () => {
    await queue('answered', 1, 2, 'eve@elsewhere-mail.net');
    await send();
    expect(await fates()).toEqual({ 1: skipped });
    expect(await mails()).toEqual([]);
  });

  it.skipIf(!available)('leaves out the writer, and whoever hid them after it was queued', async () => {
    await queue('answered', 5, 1);
    await queue('answered', 1, 1);
    await queue('answered', 2, 1);
    await h.rows(`insert into hidden_people (person_id, hidden_id) values (1, 5), (5, 2)`);
    await send();
    expect(await fates()).toEqual({ 1: skipped, 2: 'sent', 5: skipped });
    expect((await mails()).map((one) => one.to)).toEqual(['noor@harbour-mail.net']);
  });

  it.skipIf(!available)('a template somebody edited prints nothing the entry does not show', async () => {
    const repo = emailTemplatesRepo(h.meta);
    const stored = (await repo.list()).find((one) => one.key === 'studio-answered')!;
    const row = await h.meta.db.selectFrom('adminium_email_templates').selectAll().where('id', '=', stored.id).executeTakeFirstOrThrow();
    await h.meta.db.updateTable('adminium_email_templates').set({ subject: 'Note [{{comment.desk_note}}] {{comment.body}}' }).where('id', '=', stored.id).execute();
    await queue('answered', 1, 1);
    await send();
    const [mail] = await mails();
    expect(mail!.subject).toBe('Note [] Hello wheat');
    expect(`${mail!.text}${mail!.html}`).not.toContain('spam score');
    // The post the comment is under, by its own name or through the comment; and any other row the message names.
    for (const name of ['post.desk_note', 'post.title', 'comment.post.title', 'author.email', 'customer.email']) {
      await h.rows('delete from messages');
      await h.meta.db.updateTable('adminium_email_templates').set({ subject: `Note [{{${name}}}]` }).where('id', '=', stored.id).execute();
      await queue('answered', 1, 1);
      await send();
      for (const one of await mails()) expect(one.subject, name).toBe('Note []');
    }
    await h.meta.db.updateTable('adminium_email_templates').set({ subject: row.subject }).where('id', '=', stored.id).execute();
  });

  it.skipIf(!available)('a week’s mail is the page as each reader sees it, and none with nothing in it', async () => {
    for (const person of [1, 2, 3, 4, 5]) await queue('weekly', person, null);
    await send();
    const nothing = `skipped: ${NOTHING_TO_TELL}`;
    expect(await fates()).toEqual({ 1: 'sent', 2: 'sent', 3: nothing, 4: nothing, 5: 'sent' });
    const out = Object.fromEntries((await mails()).map((one) => [one.to, one]));
    const titles = (address: string) => ['Scandal', 'Merger', 'Long ago', 'Bread', 'Welcome'].filter((title) => out[address]!.html.includes(title));
    expect(titles('mia@harbour-mail.net')).toEqual(['Merger', 'Bread', 'Welcome']);
    expect(titles('noor@harbour-mail.net')).toEqual(['Bread', 'Welcome']);
    expect(out['mia@harbour-mail.net']!.html.indexOf('Merger')).toBeLessThan(out['mia@harbour-mail.net']!.html.indexOf('Bread'));
    expect(out['mia@harbour-mail.net']!.text).toContain('Hello Mia');
    for (const one of Object.values(out)) expect(`${one.subject}${one.text}${one.html}`).not.toMatch(/reported twice|Plus room|Scandal/);

    // The page itself, person by person: the same rows in the same order, less those older than a week.
    for (const address of ['mia@harbour-mail.net', 'noor@harbour-mail.net', 'wil@harbour-mail.net']) {
      const page = await g.request('GET', '/records/posts_verified?limit=50', { session: await g.signIn(address) });
      expect(page.statusCode, page.body).toBe(200);
      const shown = (page.json() as { data: { title: string }[] }).data.map((row) => row.title).filter((title) => title !== 'Long ago');
      const at = shown.map((title) => out[address]!.html.indexOf(title));
      expect(at.every((one) => one >= 0), address).toBe(true);
      expect([...at].sort((a, b) => a - b)).toEqual(at);
    }
  });

  it.skipIf(!available)('a week’s mail leaves out the posts of somebody its reader hid', async () => {
    await h.rows(`insert into hidden_people (person_id, hidden_id) values (1, 5), (2, 5), (2, 2)`);
    await queue('weekly', 1, null);
    await queue('weekly', 2, null);
    await send();
    expect(await fates()).toEqual({ 1: 'sent', 2: `skipped: ${NOTHING_TO_TELL}` });
    const [mail] = await mails();
    expect(mail!.html).toContain('Bread');
    expect(mail!.html).not.toMatch(/Merger|Welcome/);
  });

  it.skipIf(!available)('is queued for who follows, less the writer and whoever hid them, and by the clock the shop set', async () => {
    const views = createPublicViews(h.meta);
    const fresh = () => createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes: createWriteService({ sequences: documentSequencesRepo(h.meta) }) });
    const view = (await views.viewFor(h.connectionId))!;
    const comments = view.table(view.model.tables.find((one) => one.name === 'comments')!.id);
    await h.rows(`insert into follows (post_id, person_id) values (1, 1), (1, 2), (1, 5)`);
    await h.rows(`insert into hidden_people (person_id, hidden_id) values (2, 5)`);
    await fresh().onRecordEvent({ connectionId: h.connectionId, table: comments, action: 'create', entity: { connectionId: h.connectionId, table: comments.id, pk: { id: 1 }, label: '' }, before: null, after: (await h.rows('select * from comments where id = 1'))[0]! } as never);
    const people = async (kind: string) => (await h.rows(`select customer_id from messages where kind = '${kind}' order by customer_id`)).map((row) => Number(row['customer_id']));
    expect(await people('answered')).toEqual([1]);

    // No day and no hour set: nobody. A time that is none: nobody.
    const monday = clockMoment('monday', '08:00', 'UTC', Date.now())!;
    await fresh().scan(monday + MINUTE);
    expect(await people('weekly')).toEqual([]);
    await h.rows(`update settings set weekly_day = 'monday', weekly_at = 'soon'`);
    await fresh().scan(monday + MINUTE);
    expect(await people('weekly')).toEqual([]);
    await h.rows(`update settings set weekly_at = '08:00'`);
    await h.rows(`update customers set weekly_mail = ${no} where id = 4`);
    await fresh().scan(monday + MINUTE);
    await fresh().scan(monday + 2 * MINUTE);
    expect(await people('weekly')).toEqual([1, 2, 3, 5]);
    // Moved to an hour later, and to the next day, after this week's went: not told twice.
    await h.rows(`update settings set weekly_at = '09:00'`);
    await fresh().scan(monday + 61 * MINUTE);
    await h.rows(`update settings set weekly_day = 'tuesday'`);
    await fresh().scan(monday + DAY + 61 * MINUTE);
    expect(await people('weekly')).toEqual([1, 2, 3, 5]);
    // The week after, it is.
    await fresh().scan(monday + 8 * DAY + 61 * MINUTE);
    expect(await people('weekly')).toHaveLength(8);
    // Moved on to the Friday of that week, more than half a week after: this week's went.
    await h.rows(`update settings set weekly_day = 'friday', weekly_at = '21:00'`);
    await fresh().scan(monday + 11 * DAY + 13 * 60 * MINUTE + MINUTE);
    expect(await people('weekly')).toHaveLength(8);
    // Back to the Monday, days after that: a week of its own, though the last went six days before.
    await h.rows(`update settings set weekly_day = 'monday', weekly_at = '08:00'`);
    await fresh().scan(monday + 14 * DAY + MINUTE);
    expect(await people('weekly')).toHaveLength(12);
  });

  it.skipIf(!available)('waits while nobody can say who may read it, and fails once the page is gone', async () => {
    await queue('answered', 1, 1);
    await h.rows('alter table plan_spaces rename to plan_spaces_away');
    await send();
    expect(String((await fates())[1])).toMatch(/^queued: Waiting/);
    await h.rows('alter table plan_spaces_away rename to plan_spaces');
    await send(30 * MINUTE);
    expect(await fates()).toEqual({ 1: 'sent' });
    expect(await mails()).toHaveLength(1);

    await h.rows('delete from messages');
    await queue('answered', 1, 1);
    await queue('weekly', 2, null);
    const keyId = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!;
    await publicKeysRepo(h.meta).revoke(keyId);
    await send();
    const out = await fates();
    expect([String(out[1]), String(out[2])]).toEqual([expect.stringMatching(/^failed: The page this email is judged by is not there/), expect.stringMatching(/^failed: The page this email is judged by is not there/)]);
    expect(await mails()).toEqual([]);
  });
});
