// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The site templates' variables, as the boot reads them:
 *
 *  - `ADMINIUM_DESIGNER_START_TEMPLATE`: a catalog key (`template-<name>`),
 *    with or without `@x.y.z`, held as `{key, version}`; anything else fails
 *    the boot. It is the operator's word: a trial reads it, a project's
 *    `.env` never decides it.
 *  - `ADMINIUM_TEMPLATES_CATALOG_URL` and `ADMINIUM_TEMPLATES_DOWNLOAD_URL`:
 *    https, or plain http to the loopback on a test or development server
 *    only. Never a query, a name or a password.
 */
import { describe, expect, it } from 'vitest';

import { HOST_DECIDED_ENV } from '../src/config/host-decided.js';
import { EnvValidationError, loadEnv, OPERATOR_DECIDED_ENV, parseStartTemplate, type Env } from '../src/config/env.js';
import { TEST_SECRET } from './helpers.js';

const silent = { write: () => true };

function boot(raw: Record<string, string | undefined>): { ok: true; env: Env } | { ok: false; variables: string[] } {
  try {
    return { ok: true, env: loadEnv({ ADMINIUM_SECRET: TEST_SECRET, ...raw }, silent) };
  } catch (error) {
    if (!(error instanceof EnvValidationError)) throw error;
    return { ok: false, variables: error.issues.map((issue) => String(issue.path[0] ?? '(env)')) };
  }
}

describe('ADMINIUM_DESIGNER_START_TEMPLATE', () => {
  it('reads a catalog key, with or without one version', () => {
    expect(parseStartTemplate('template-pizzeria')).toEqual({ key: 'template-pizzeria', version: null });
    expect(parseStartTemplate('template-pizzeria@1.2.0')).toEqual({ key: 'template-pizzeria', version: '1.2.0' });
    const booted = boot({ ADMINIUM_DESIGNER_START_TEMPLATE: 'template-harbor-pizza@2.0.10' });
    expect(booted.ok && booted.env.ADMINIUM_DESIGNER_START_TEMPLATE).toEqual({ key: 'template-harbor-pizza', version: '2.0.10' });
  });

  it('fails the boot on anything else', () => {
    for (const value of ['pizzeria', 'template-', 'template-Pizzeria', 'template-pizzeria@1.2', 'template-pizzeria@1.2.0-rc.1', 'template-pizzeria@01.2.0', 'template-a/b', `template-${'a'.repeat(71)}`, 'template-pizzeria@1.2.0@1.2.1']) {
      expect(parseStartTemplate(value), value).toBeNull();
      expect(boot({ ADMINIUM_DESIGNER_START_TEMPLATE: value }), value).toMatchObject({ ok: false, variables: ['ADMINIUM_DESIGNER_START_TEMPLATE'] });
    }
    expect(boot({ ADMINIUM_DESIGNER_START_TEMPLATE: '' })).toMatchObject({ ok: true });
  });

  it("is the operator's word, never a folder's", () => {
    expect(OPERATOR_DECIDED_ENV).toContain('ADMINIUM_DESIGNER_START_TEMPLATE');
    expect(HOST_DECIDED_ENV).toContain('ADMINIUM_DESIGNER_START_TEMPLATE');
  });
});

describe('the templates catalog addresses', () => {
  it('take https, and keep the default when unset', () => {
    const booted = boot({ ADMINIUM_TEMPLATES_CATALOG_URL: 'https://staging.example.com/api/v1/marketplace/templates', ADMINIUM_TEMPLATES_DOWNLOAD_URL: 'https://files.example.com' });
    expect(booted.ok && booted.env.ADMINIUM_TEMPLATES_CATALOG_URL).toBe('https://staging.example.com/api/v1/marketplace/templates');
    expect(booted.ok && booted.env.ADMINIUM_TEMPLATES_DOWNLOAD_URL).toBe('https://files.example.com/');
    const plain = boot({});
    expect(plain.ok && plain.env.ADMINIUM_TEMPLATES_CATALOG_URL).toBeUndefined();
  });

  it('take plain http to the loopback on a test or development server only', () => {
    const local = { ADMINIUM_TEMPLATES_CATALOG_URL: 'http://127.0.0.1:4799/api/v1/marketplace/templates', ADMINIUM_TEMPLATES_DOWNLOAD_URL: 'http://localhost:4799' };
    expect(boot({ ...local, NODE_ENV: 'test' })).toMatchObject({ ok: true });
    expect(boot({ ...local, NODE_ENV: 'development' })).toMatchObject({ ok: true });
    for (const nodeEnv of ['production', undefined]) {
      const refused = boot({ ...local, NODE_ENV: nodeEnv });
      expect(refused, String(nodeEnv)).toMatchObject({ ok: false });
      expect(refused.ok ? [] : refused.variables.sort()).toEqual(['ADMINIUM_TEMPLATES_CATALOG_URL', 'ADMINIUM_TEMPLATES_DOWNLOAD_URL']);
    }
  });

  it('refuse plain http elsewhere, a query, a name and password, and a metadata address', () => {
    for (const value of ['http://staging.example.com/list', 'http://10.0.0.2/list', 'https://staging.example.com/list?x=1', 'https://me:pw@staging.example.com/', 'https://169.254.169.254/', 'ftp://example.com/', 'not an address']) {
      expect(boot({ ADMINIUM_TEMPLATES_CATALOG_URL: value, NODE_ENV: 'test' }), value).toMatchObject({ ok: false, variables: ['ADMINIUM_TEMPLATES_CATALOG_URL'] });
    }
  });

  it('are never a folder’s to choose', () => {
    expect(HOST_DECIDED_ENV).toEqual(expect.arrayContaining(['ADMINIUM_TEMPLATES_CATALOG_URL', 'ADMINIUM_TEMPLATES_DOWNLOAD_URL']));
  });
});
