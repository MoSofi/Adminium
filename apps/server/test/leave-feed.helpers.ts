// SPDX-License-Identifier: AGPL-3.0-only
/** The leave feed's tests' company: type names, days off written as the save keeps them, the feed's settings and calls. */
import { settingsRepo } from '@adminium/meta';
import { expect } from 'vitest';

import { refOf, type Doc } from '../../../packages/manifest/test/leave-fixture.js';
import { leaveAppManifest, TYPE, type LeaveWorld } from './leave-world.helpers.js';

export const ORIGIN = 'https://people.example';

/** The app's leave types keep a name, as the real app's do: the engine's word asks only for a code. */
export function withTypeNames(doc: Doc = leaveAppManifest()): Doc {
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  const types = tables.find((one) => one['ref'] === refOf('types'))!;
  types['columns'] = [...(types['columns'] as Doc[]), { ref: 'name', type: 'text', maxLength: 80, nullable: true }];
  return doc;
}

/** The file's logical lines, unfolded. */
export const icsLines = (text: string): string[] => text.replace(/\r\n /g, '').split('\r\n').filter((line) => line !== '');

/** The entries of a feed: each title with its first day and the day after its last. */
export function entriesOf(body: string): { title: string; from: string; until: string }[] {
  const out: { title: string; from: string; until: string }[] = [];
  let current: Partial<{ title: string; from: string; until: string }> = {};
  for (const line of icsLines(body)) {
    if (line === 'BEGIN:VEVENT') current = {};
    else if (line.startsWith('SUMMARY:')) current.title = line.slice(8).replace(/\\([,;\\])/g, '$1');
    else if (line.startsWith('DTSTART;VALUE=DATE:')) current.from = line.slice(19);
    else if (line.startsWith('DTEND;VALUE=DATE:')) current.until = line.slice(17);
    else if (line === 'END:VEVENT') out.push(current as { title: string; from: string; until: string });
  }
  return out.sort((a, b) => (a.from === b.from ? (a.title < b.title ? -1 : 1) : a.from < b.from ? -1 : 1));
}

/** A day of leave as the save would have kept it: `part` am, pm or both. */
export async function dayOff(w: LeaveWorld, input: { person: number; who: string; type: number; day: string; state?: string; part?: 'am' | 'pm' | 'full'; request?: string | null }): Promise<void> {
  const parts = input.part === undefined || input.part === 'full' ? ['am', 'pm'] : [input.part];
  const request = input.request === undefined ? `'req-${String(input.person)}'` : input.request === null ? 'NULL' : `'${input.request}'`;
  for (const part of parts) {
    await w.rows(
      `INSERT INTO ${w.real('leave_days')} (employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind, request_id) VALUES ('${String(input.person)}', '${w.ids[input.who]!}', '${String(input.type)}', '${input.day}', '${part}', 500, 1, '${input.state ?? 'approved'}', 'leave', ${request})`,
    );
  }
}

/** The company's feed door, set up as a real install is: a public address and an install id. */
export async function feedWorld(w: LeaveWorld): Promise<void> {
  await settingsRepo(w.meta).set('system.publicOrigin', ORIGIN as never);
  if (typeof (await settingsRepo(w.meta).get('system.instanceId')) !== 'string') await settingsRepo(w.meta).set('system.instanceId', 'install-feed-test' as never);
  const names: Record<number, string> = { [TYPE.annual]: 'Annual leave', [TYPE.sick]: 'Sickness', [TYPE.unpaid]: 'Unpaid leave', [TYPE.toil]: 'Time in lieu', [TYPE.parental]: 'Parental leave' };
  for (const [id, name] of Object.entries(names)) await w.rows(`UPDATE ${w.real('leave_types')} SET name = '${name}' WHERE id = '${id}'`);
}

/** A person's own link, and what fetching it answers. */
export function feedCalls(w: LeaveWorld) {
  const link = async (who: string): Promise<string> => {
    const reply = await w.get(who, `/api/v1/leave/${w.connectionId}/feed`);
    expect(reply.statusCode, reply.body).toBe(200);
    const made = (JSON.parse(reply.body) as { data: { link: string | null } }).data.link;
    expect(made).toMatch(/^https:\/\/people\.example\/x\/cal\/[^/]+\.ics$/);
    return made!;
  };
  const fetch = (url: string, headers: Record<string, string> = {}) => w.app.inject({ method: 'GET', url: new URL(url).pathname, headers });
  const body = async (url: string): Promise<string> => {
    const reply = await fetch(url);
    expect(reply.statusCode, reply.body).toBe(200);
    return reply.body;
  };
  return { link, fetch, body };
}
