// SPDX-License-Identifier: MIT
/**
 * A community's mail on the studio's memberships: spaces a plan covers, posts
 * and comments in them, people who follow a post or hid somebody, an "answered"
 * mail judged for its reader and a weekly one made of the reader's own rows.
 * Used by the manifest's tests and the server's.
 */
import { app as studio, type Doc } from './memberships-fixture.js';

const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}): Doc => ({ ref, type: 'text', maxLength, ...more });
const fk = (ref: string, references: string, more: Doc = {}): Doc => ({ ref, type: 'fk', references, ...more });
const COVER = { membership: { table: 'memberships', cover: { table: 'plan_spaces', plan: 'plan_id', column: 'space_id', row: 'space_id' } } };

/** Whoever hid somebody, as an `except` line on a row that names its writer. */
export const HID_THEM = { table: 'hidden_people', person: 'person_id', other: 'hidden_id', is: 'author_id' };

export function readerMail(): Doc {
  const doc = studio();
  (doc['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.11';
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  (tables.find((one) => one['ref'] === 'customers')!['columns'] as Doc[]).push({ ref: 'weekly_mail', type: 'bool', default: true });
  tables.push(
    { ref: 'settings', columns: [pk, text('shop_name', 80), { ref: 'weekly_day', type: 'enum', enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], nullable: true }, text('weekly_at', 5, { nullable: true })] },
    { ref: 'spaces', columns: [pk, text('name', 80)] },
    { ref: 'plan_spaces', columns: [pk, fk('plan_id', 'membership_plans'), fk('space_id', 'spaces')] },
    {
      ref: 'posts',
      columns: [pk, fk('space_id', 'spaces'), fk('author_id', 'customers', { nullable: true }), text('title', 120), { ref: 'score', type: 'int', default: 0 }, { ref: 'hidden', type: 'bool', default: false }, { ref: 'posted_at', type: 'timestamptz' }, text('desk_note', 200, { nullable: true })],
    },
    { ref: 'comments', columns: [pk, fk('post_id', 'posts'), fk('space_id', 'spaces'), fk('author_id', 'customers', { nullable: true }), text('body', 200), text('desk_note', 200, { nullable: true })] },
    { ref: 'follows', columns: [pk, fk('post_id', 'posts'), fk('person_id', 'customers')] },
    { ref: 'hidden_people', columns: [pk, fk('person_id', 'customers'), fk('hidden_id', 'customers')] },
    {
      ref: 'messages',
      columns: [
        pk,
        { ref: 'kind', type: 'enum', enum: ['answered', 'weekly'] },
        { ref: 'status', type: 'enum', enum: ['held', 'queued', 'sent', 'failed', 'skipped'], default: 'queued' },
        text('to_address', 254, { nullable: true }),
        fk('customer_id', 'customers', { nullable: true }),
        fk('comment_id', 'comments', { nullable: true }),
        text('error', 200, { nullable: true }),
        { ref: 'sent_at', type: 'timestamptz', nullable: true },
        { ref: 'due', type: 'timestamptz', nullable: true },
      ],
    },
  );
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  doc['publicAccess'] = [
    { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
    {
      table: 'posts',
      name: 'feed',
      methods: ['GET'],
      select: ['id', 'space_id', 'author_id', 'title', 'score', 'posted_at'],
      level: 'verified',
      filters: [{ column: 'hidden', op: 'eq', value: false }],
      holds: COVER,
      orderable: ['score'],
      pagination: { defaultLimit: 50, maxLimit: 50, order: 'score.desc' },
    },
    { table: 'comments', name: 'talk', methods: ['GET'], select: ['id', 'post_id', 'author_id', 'body'], level: 'verified', visibleWith: { table: 'posts', via: 'post_id', entry: 'feed', holds: true } },
  ];
  doc['outbox'] = {
    table: 'messages',
    columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', sentAt: 'sent_at', due: 'due' },
    classes: { answered: 'service', weekly: 'service' },
    links: { customer: 'customer_id', comment: 'comment_id' },
    recipient: { via: 'customer_id', table: 'customers', email: 'email', name: 'name' },
    settings: { table: 'settings', name: 'shop_name' },
    kinds: { answered: 'studio-answered', weekly: 'studio-weekly' },
    producers: [
      {
        kind: 'answered',
        link: 'comment_id',
        onCreate: { table: 'comments' },
        each: { from: 'post_id', through: [{ table: 'follows', from: 'post_id', to: 'person_id' }] },
        readsAs: 'talk',
        except: [{ is: 'author_id' }, HID_THEM],
      },
      {
        kind: 'weekly',
        link: 'customer_id',
        every: { table: 'customers', day: { setting: { table: 'settings', column: 'weekly_day' } }, at: { setting: { table: 'settings', column: 'weekly_at' } }, where: { column: 'weekly_mail', eq: true } },
        onlyWithRows: true,
      },
    ],
  };
  const list = { block: 'email.rows', data: { from: { entry: 'feed', since: { column: 'posted_at', days: 7 }, orderBy: 'score.desc', limit: 10, except: [HID_THEM] }, row: { title: '{{row.title}}', meta: '{{row.score}}' } } };
  doc['emailTemplates'] = [
    { key: 'studio-answered', name: 'An answer', locales: { 'en-US': { subject: 'A new answer', blocks: [{ block: 'email.text', data: { text: 'They wrote: {{comment.body}}' } }] } } },
    { key: 'studio-weekly', name: 'Your week', locales: { 'en-US': { subject: 'Your week', blocks: [{ block: 'email.text', data: { text: 'Hello {{recipient.first_name}}' } }, list] } } },
  ];
  return doc;
}
