// SPDX-License-Identifier: MIT
/** The workshop that sends estimates, with a visit of several bikes, a greeter who reads no price, and a picture on a line. */
import { expect } from 'vitest';

import { workshopWithAnswers, type Doc } from '../../../packages/manifest/test/status-pages-fixture.js';
import { png } from './picture-images.js';
import type { StatusWorld } from './status-page.helpers.js';

/** A card as the page draws it, as loosely as the assertions read it. */
export interface Card {
  state: 'open' | 'answered' | 'expired';
  proof?: string;
  about: { value: string } | null;
  version?: { value: string } | null;
  before?: string | null;
  terms?: string | null;
  button?: { pay: string; free: string };
  lines?: { title: { value: string } | null; note: { value: string } | null; marks: unknown[]; pictures: string[]; adds: { gross: string } | null }[];
  said?: { channel: string; gross: string | null; lines: { title: string; chosen: boolean; gross: string | null }[] } | null;
}

export function workshopVisits(): Doc {
  return workshopWithAnswers((doc) => {
    const { tables } = doc['requiredSchema'];
    const jobs = tables.find((table: Doc) => table['ref'] === 'jobs');
    tables.splice(1, 0, { ref: 'visits', keyField: 'id', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true }, { ref: 'collected_at', type: 'timestamptz', nullable: true }] });
    tables.find((table: Doc) => table['ref'] === 'parts').columns.push({ ref: 'stage', type: 'enum', enum: ['ordered', 'here'], default: 'ordered' });
    jobs.columns.push({ ref: 'visit_id', type: 'fk', references: 'visits', nullable: true });
    const [page] = doc['statusPages'];
    doc['statusPages'].push({
      id: 'visit',
      table: 'visits',
      title: { 'en-US': 'Your visit', 'de-DE': 'Ihr Besuch' },
      lines: { table: 'jobs', via: 'visit_id', steps: structuredClone(page.steps), show: [{ column: 'bike', label: { 'en-US': 'Bike', 'de-DE': 'Fahrrad' } }] },
      person: 'customer_id',
      until: { after: 'collected_at' },
      answers: structuredClone(page.answers),
    });
    doc['roles'][0].permissions.push('table:@visits:read', 'table:@visits:update');
    doc['roles'][1].permissions.push('table:@visits:read', 'table:@answer_lines:read', 'table:@invoices:read');
    doc['roles'].push({ key: 'greeter', name: 'Greeter', permissions: ['table:@jobs:read', 'page:@workshop-jobs:view'] });
  });
}

/** A picture uploaded for a line, as the desk does it, to be named by the line's next save. */
export async function pictureFor(w: StatusWorld, cookie: string, fill: number): Promise<string> {
  const query = new URLSearchParams({ connectionId: w.h.connectionId, table: await w.id('estimate_lines'), column: 'pictures', filename: `line-${String(fill)}.png` });
  const res = await w.served.composed.app.inject({ method: 'POST', url: `/api/v1/files?${query.toString()}`, headers: { cookie, 'content-type': 'image/png' }, payload: png({ fill }).bytes });
  expect(res.statusCode, res.body).toBe(201);
  return (res.json() as { data: { id: string } }).data.id;
}
