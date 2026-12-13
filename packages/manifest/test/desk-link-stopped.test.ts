// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A ticket's personal link, as an app's public key declares it: it ends on
 * its date and is stopped by its bool (an address change, a merge, an erase
 * stop it at once). A key that names no bool to stop it by is refused, since
 * the link would stay open whatever the desk did.
 */
import { describe, expect, it } from 'vitest';

import { validateManifest } from '../src/index.js';
import { deskManifest, deskTables, type Doc } from './ticket-desk-fixture.js';

const messages = (document: Doc): string[] => {
  const result = validateManifest(document);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

/** The desk, its link's columns as an app keeps them, and a key whose claim opens a ticket by its link. */
function linked(claim: Doc): Doc {
  const tables = deskTables().map((table) => {
    if (table['ref'] !== 'tickets') return table;
    const columns = (table['columns'] as Doc[]).map((column) => {
      if (column['ref'] === 'link_code') return { ...column, maxLength: 40, rules: { code: { length: 16, hiddenFromStaff: true } } };
      if (column['ref'] === 'link_expires_at') return { ...column, nullable: false, default: 'now' };
      if (column['ref'] === 'link_stopped') return { ref: 'link_stopped', type: 'bool', default: false };
      return column;
    });
    return { ...table, columns };
  });
  return deskManifest({ tables, extra: { publicKeys: { 'ticket-link': {} }, publicAccess: [{ key: 'ticket-link', table: 'tickets', methods: ['GET'], select: ['id', 'code', 'subject'], claim }] } });
}

const ABOUT_STOP = 'personal link can be stopped';

describe("a ticket's personal link", () => {
  it('validates when it names the date it ends on and the bool it is stopped by', () => {
    expect(messages(linked({ by: 'token', column: 'link_code', expires: 'link_expires_at', stopped: 'link_stopped' }))).toEqual([]);
  });

  it('is refused when it names no bool to stop it by', () => {
    const said = messages(linked({ by: 'token', column: 'link_code', expires: 'link_expires_at' }));
    expect(said.filter((line) => line.includes(ABOUT_STOP))).toEqual([
      `publicAccess.0.claim.stopped: a ticket's ${ABOUT_STOP}: the claim on "tickets" names the bool it is stopped by`,
    ]);
  });

  it('is refused when it names neither its end nor its stop', () => {
    const said = messages(linked({ by: 'token', column: 'link_code' })).join('\n');
    expect(said).toContain('names the column its end is kept in');
    expect(said).toContain(ABOUT_STOP);
  });
});
