// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `@adminium/add-on-contracts/site` is the engine's own site format: a page an
 * add-on checks with it is read the way the seal and the pages door read it.
 */
import { describe, expect, it } from 'vitest';

import * as site from '../src/site.js';

describe('the site format, for an add-on', () => {
  it('is the engine’s parser and converter', () => {
    const page = site.siteFromV1({ v: 1, title: 'Open day', description: 'Come in.', blocks: [{ id: 'h', kind: 'heading', text: 'Open day' }] }, { profile: 'landing', language: 'en' });
    expect(site.parseSite(page, { profile: 'landing', mode: 'write' }).ok).toBe(true);
    expect(site.parseSite({ v: 2 }, { profile: 'landing', mode: 'write' }).ok).toBe(false);
  });
});
