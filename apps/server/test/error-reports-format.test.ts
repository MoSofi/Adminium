// SPDX-License-Identifier: MIT
/**
 * THE FIRST PRIVACY TEST: what an error report holds is this list.
 *
 * The lists below are written out here on purpose and never read from the
 * code. The owner of a deployment is promised them (Settings → Error reports,
 * and the operator's own dialog, name every field), so a field added to a
 * report fails here until somebody has decided it, changed those pages, and
 * then changed this file.
 */
import { describe, expect, it } from 'vitest';

import {
  ERROR_BATCH_KEYS,
  ERROR_REPORT_KEYS,
  SPEED_ROW_KEYS,
  errorBatchSchema,
  errorReportSchema,
  speedRowSchema,
  type ErrorReport,
} from '../src/error-reports/format.js';

const REPORT: ErrorReport = {
  where: 'server',
  kind: 'DatabaseError 23505',
  places: ['crud/write.js:412', '@adminium/meta/repos/jobs.js:90'],
  route: '/api/v1/data/:connectionId/:table',
  version: '0.4.29',
  app: 'bookings 0.2.15',
  browser: null,
  count: 3,
};
const SPEED = { route: '/api/v1/bootstrap', hour: 1_798_675_200_000, requests: 12, typical: 20, slow: 75, slowest: 80 };
const refused = (over: Record<string, unknown>): boolean => !errorReportSchema.safeParse({ ...REPORT, ...over }).success;

describe('what a report holds', () => {
  it('is these fields and no other', () => {
    expect(Object.keys(errorReportSchema.shape)).toEqual(['where', 'kind', 'places', 'route', 'version', 'app', 'browser', 'count']);
    expect(Object.keys(speedRowSchema.shape)).toEqual(['route', 'hour', 'requests', 'typical', 'slow', 'slowest']);
    expect(Object.keys(errorBatchSchema.shape)).toEqual(['v', 'version', 'errors', 'speed']);
    expect(ERROR_REPORT_KEYS).toEqual(Object.keys(errorReportSchema.shape));
    expect(SPEED_ROW_KEYS).toEqual(Object.keys(speedRowSchema.shape));
    expect(ERROR_BATCH_KEYS).toEqual(Object.keys(errorBatchSchema.shape));
  });

  it('refuses a field nobody decided on, at every level', () => {
    expect(errorBatchSchema.safeParse({ v: 1, version: '0.4.29', errors: [REPORT], speed: [SPEED] }).success).toBe(true);
    expect(refused({ message: 'x' })).toBe(true);
    expect(errorBatchSchema.safeParse({ v: 1, version: '0.4.29', errors: [], speed: [], installation: 'i-7f3a9c' }).success).toBe(false);
    expect(errorBatchSchema.safeParse({ v: 1, version: '0.4.29', errors: [], speed: [{ ...SPEED, person: 'x' }] }).success).toBe(false);
  });

  it('has a shape for every text, which nothing a person typed fits', () => {
    for (const kind of ['Error: no such customer', 'Dana', 'TypeError Dana', 'DatabaseError SMITH', 'TypeError 23505 more']) expect(refused({ kind }), kind).toBe(true);
    for (const place of ['Dana Price', '/Users/dana/site/pay.js:3', '../secret.js:1', 'crud/write.js', 'crud/write.js:412?token=1', 'C:\\site\\a.js:1']) expect(refused({ places: [place] }), place).toBe(true);
    for (const route of ['/api/v1/data?q=dana', '/people/dana@hollis.example', 'dana price', '/a#b']) expect(refused({ route }), route).toBe(true);
    for (const app of ['Hollis Bakery', 'hollis', 'hollis-shop 1', 'private app 1.0.0']) expect(refused({ app }), app).toBe(true);
    for (const browser of ['Mozilla/5.0 (Macintosh)', 'Safari', 'Safari 26.1', 'Hollis 3']) expect(refused({ browser }), browser).toBe(true);
    for (const version of ['0.4.29-dana', 'dana']) expect(refused({ version }), version).toBe(true);
    expect(refused({ where: 'a customer' })).toBe(true);
    expect(refused({ places: Array.from({ length: 11 }, () => 'a.js:1') })).toBe(true);
  });
});
