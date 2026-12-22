// SPDX-License-Identifier: MIT
/** Shows and their tickets: a ticket's door time and price follow its show, the evening before and what it owes are worked out from them, and the show adds up what is owed. */
import type { WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });
const follows = (from: string) => ({ rules: { copy: { via: 'show_id', from, mode: 'always', follow: true } } });

export function gigs(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'gig',
    name: 'Gig',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.gig.desc', fallback: 'Gigs.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.4.10', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'gigs', label: en('Gigs'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'shows',
          columns: [
            id,
            { ref: 'name', type: 'text', maxLength: 80 },
            { ref: 'doors_at', type: 'timestamptz', nullable: true },
            { ref: 'price', type: 'decimal', nullable: true, rules: { validation: { max: 900 } } },
            { ref: 'owed', type: 'decimal', nullable: true, rules: { rollup: { from: 'tickets', via: 'show_id', sum: 'due' } } },
          ],
        },
        {
          ref: 'tickets',
          columns: [
            id,
            { ref: 'show_id', type: 'fk', references: 'shows' },
            { ref: 'places', type: 'int', default: 1 },
            { ref: 'note', type: 'text', maxLength: 40, nullable: true },
            { ref: 'doors_at', type: 'timestamptz', nullable: true, ...follows('doors_at') },
            { ref: 'eve_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: { moment: { column: 'doors_at', minus: { days: 1 } } }, on: { columns: ['doors_at'] } } } },
            { ref: 'price', type: 'decimal', nullable: true, ...follows('price') },
            { ref: 'due', type: 'decimal', nullable: true, rules: { formula: { mul: ['price', 'places'] } } },
          ],
        },
      ],
    },
    roles: [],
    pages: [{ ref: 'gig-shows', template: 'page-crud', title: { key: 't.shows', fallback: 'Shows' }, nav: { group: 'gigs', icon: 'list', order: 1 }, bindings: { rows: 'shows' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

/** Run `during` while the database itself refuses every change of a row of `table` that `when` names. */
export async function refusing<T>(s: WholeServer, { table, when, event = 'UPDATE' }: { table: string; when: string; event?: 'UPDATE' | 'INSERT' }, during: () => Promise<T>): Promise<T> {
  const [on, off] = {
    sqlite: [`CREATE TRIGGER stop_it BEFORE ${event} ON ${table} WHEN ${when} BEGIN SELECT RAISE(ABORT, 'stopped'); END`, 'DROP TRIGGER stop_it'],
    postgres: [
      `CREATE OR REPLACE FUNCTION stop_it() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF ${when} THEN RAISE EXCEPTION 'stopped'; END IF; RETURN NEW; END $$; CREATE TRIGGER stop_it BEFORE ${event} ON ${table} FOR EACH ROW EXECUTE FUNCTION stop_it()`,
      `DROP TRIGGER stop_it ON ${table}`,
    ],
    mysql: [`CREATE TRIGGER stop_it BEFORE ${event} ON ${table} FOR EACH ROW IF ${when} THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'stopped'; END IF`, 'DROP TRIGGER stop_it'],
  }[s.dialect] as [string, string];
  await s.rows(on);
  try {
    return await during();
  } finally {
    await s.rows(off);
  }
}
