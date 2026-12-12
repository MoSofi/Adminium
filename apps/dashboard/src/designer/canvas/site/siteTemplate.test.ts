// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest';

import { packTemplate, readTemplateDraft, submitUrl } from './siteTemplate.js';

const calls: { method: string; path: string; body?: unknown }[] = [];
let refuse = false;

vi.mock('../../../app/api.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../app/api.js')>();
  return {
    ...real,
    api: {
      ...real.api,
      get: async (path: string) => {
        calls.push({ method: 'GET', path });
        return { key: 'template-rosa', again: null, description: { name: 'Rosa', description: '', version: '1.0.0', categories: [] }, check: { verdict: 'pass', findings: [], left: [] } };
      },
      post: async (path: string, body: unknown) => {
        calls.push({ method: 'POST', path, body });
        if (refuse)
          throw new real.ApiError(422, 'VALIDATION_FAILED', 'Refused', null, {
            reason: 'TEMPLATE_CHECK',
            findings: [
              { level: 'must-fix', code: 'name', where: 'name', words: 'The name can’t say Adminium.' },
              { level: 'note', code: 'x', where: '', words: 'A note.' },
            ],
          });
        return { key: 'template-rosa', version: '1.0.0', fileName: 'template-rosa-1.0.0.tgz', integrity: 'sha512-x', bytes: 10, tarball: 'AA==' };
      },
    },
  };
});

const ROSA = { name: 'Rosa & Co', description: '', version: '1.0.0', categories: ['food', 'shops'] as ('food' | 'shops')[] };

describe('site template calls', () => {
  it('reads the draft with its profile, and packs with the description', async () => {
    await readTemplateDraft('s 1', 'catalog');
    expect(calls.at(-1)).toEqual({ method: 'GET', path: '/api/v1/designer/sessions/s%201/site/template?profile=catalog' });
    const outcome = await packTemplate('s1', 'private', ROSA);
    expect(outcome.ok).toBe(true);
    expect(calls.at(-1)).toEqual({ method: 'POST', path: '/api/v1/designer/sessions/s1/site/template/pack', body: { ...ROSA, profile: 'private' } });
  });

  it('turns a refused pack into what must be fixed', async () => {
    refuse = true;
    const outcome = await packTemplate('s1', 'catalog', ROSA);
    expect(outcome).toEqual({ ok: false, message: 'Refused', findings: [{ level: 'must-fix', code: 'name', where: 'name', words: 'The name can’t say Adminium.' }] });
    refuse = false;
  });

  it('opens the catalog form with the name and the categories', () => {
    expect(submitUrl(ROSA)).toBe('https://adminium.dev/templates/submit/?name=Rosa+%26+Co&categories=food%2Cshops');
    expect(submitUrl({ ...ROSA, categories: [] })).toBe('https://adminium.dev/templates/submit/?name=Rosa+%26+Co');
  });
});
