// SPDX-License-Identifier: MIT
/**
 * People who post and comment, and what they may choose as they delete their
 * details: "remove" takes the words and the pictures, "keep" leaves the words
 * and lets go of the pictures and of the link. A post counts its comments and
 * a space its posts, a card copies the state of its person's admission, and
 * an admission leaves with the person in both. Used by the manifest's tests
 * and the server's.
 */
import { app as studio, type Doc } from './memberships-fixture.js';

const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}): Doc => ({ ref, type: 'text', maxLength, ...more });
const fk = (ref: string, references: string, more: Doc = {}): Doc => ({ ref, type: 'fk', references, ...more });
const SHOWN = { where: { column: 'state', eq: 'shown' } };
const states = (): Doc => ({ column: 'state', initial: 'shown', moves: { shown: [{ to: 'hidden' }], hidden: [{ to: 'shown' }], taken_back: [] }, lock: { when: ['hidden', 'taken_back'] } });
const PICTURE = { ref: 'picture', type: 'text', maxLength: 255, nullable: true, semantic: 'image', rules: { file: { accept: ['png', 'jpeg', 'webp'], maxBytes: 2_097_152 } } };

export function forgetChoicesApp(): Doc {
  const doc = studio();
  (doc['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.11';
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  const customers = tables.find((one) => one['ref'] === 'customers')!;
  for (const column of customers['columns'] as Doc[]) if (column['ref'] === 'name' || column['ref'] === 'email') column['nullable'] = true;
  (customers['columns'] as Doc[]).push({ ref: 'forgotten_at', type: 'timestamptz', nullable: true }, text('about', 200, { nullable: true }), { ref: 'listed', type: 'bool', default: true });
  tables.push(
    { ref: 'spaces', columns: [pk, text('name', 80), { ref: 'post_count', type: 'int', default: 0, rules: { rollup: { from: 'posts', via: 'space_id', count: true, ...SHOWN } } }] },
    {
      ref: 'posts',
      states: states(),
      columns: [
        pk,
        fk('space_id', 'spaces'),
        fk('author_id', 'customers', { nullable: true }),
        text('title', 120),
        text('body', 400, { nullable: true }),
        PICTURE,
        { ref: 'state', type: 'enum', enum: ['shown', 'hidden', 'taken_back'], default: 'shown' },
        { ref: 'posted_at', type: 'timestamptz' },
        { ref: 'comment_count', type: 'int', default: 0, rules: { rollup: { from: 'comments', via: 'post_id', count: true, ...SHOWN } } },
      ],
    },
    { ref: 'comments', states: states(), columns: [pk, fk('post_id', 'posts'), fk('author_id', 'customers', { nullable: true }), text('body', 200), { ref: 'state', type: 'enum', enum: ['shown', 'hidden', 'taken_back'], default: 'shown' }] },
    { ref: 'admissions', columns: [pk, fk('person_id', 'customers'), { ref: 'state', type: 'enum', enum: ['active', 'paused', 'left'], default: 'active' }] },
    { ref: 'cards', columns: [pk, fk('admission_id', 'admissions'), { ref: 'admission_state', type: 'enum', enum: ['active', 'paused', 'left'], nullable: true, rules: { copy: { from: 'state', via: 'admission_id', mode: 'always', follow: true } } }] },
  );
  const always = [
    { table: 'admissions', by: 'person_id', set: { state: 'left' } },
    { table: 'customers', self: true, empty: ['about'], set: { listed: false } },
  ];
  doc['publicAccess'] = [
    {
      table: 'customers',
      methods: ['GET'],
      select: ['name', 'email'],
      claim: { verify: 'email-link', email: 'email' },
      humanCheck: true,
      forget: {
        columns: ['name', 'email'],
        stamp: 'forgotten_at',
        choices: {
          remove: [
            { table: 'posts', by: 'author_id', empty: ['title', 'body', 'picture'], set: { state: 'taken_back' } },
            { table: 'comments', by: 'author_id', empty: ['body'], set: { state: 'taken_back' } },
            ...structuredClone(always),
          ],
          keep: [{ table: 'posts', by: 'author_id', empty: ['picture'], unlink: true }, { table: 'comments', by: 'author_id' }, ...structuredClone(always)],
        },
      },
    },
  ];
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  return doc;
}
