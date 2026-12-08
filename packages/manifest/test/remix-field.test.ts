// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A remix's credit (`remix: {from: {key, version, name, author}}`): plain
 * words, strict, any publisher's, read from the release that reads sites,
 * kept by splitting and composing the manifest, and never a site's refusal.
 */
import { describe, expect, it } from 'vitest';

import {
  composeManifest,
  INSTALL_FLOOR_WORD_NAMES,
  installFloorWords,
  plainCreditWords,
  splitManifest,
  templateManifestIssues,
  validateManifest,
  WORD_FLOORS,
} from '../src/index.js';

type Doc = Record<string, unknown>;

const FROM = { key: 'template-pizza-place', version: '1.2.0', name: 'Pizzeria', author: 'Halden Studio', reviewed: true };

function site(over: Doc = {}): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'pepperwell',
    name: 'Pepperwell Pizza',
    version: '0.1.0',
    publisher: { id: 'local', name: 'Local' },
    license: 'MIT',
    description: { key: 'd', fallback: 'A pizza place.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.3.95' },
    requiredSchema: { tables: [{ ref: 'messages', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 80 }] }] },
    pages: [{ ref: 'pepperwell-messages', template: 'page-crud', title: { key: 't', fallback: 'Messages' }, nav: { group: 'main', icon: 'inbox', order: 1 }, bindings: { rows: 'messages' } }],
    frontends: [{ side: 'staff', kind: 'none' }],
    remix: { from: FROM },
    ...over,
  };
}

const issues = (m: Doc, local = true): string => {
  const result = validateManifest(m, { allowLocalPublisher: local, allowThirdPartyPublishers: true });
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};

describe('a remix\'s credit', () => {
  it('is taken as written, on a self-made app and on any publisher\'s', () => {
    const validated = validateManifest(site(), { allowLocalPublisher: true });
    expect(validated.ok && validated.manifest.kind === 'app' ? validated.manifest.remix : null).toEqual({ from: FROM });
    expect(issues(site({ remix: { from: { ...FROM, reviewed: undefined } } }))).toBe('');
    // A remix published again as a template of its own keeps its credit: it is not a self-made app's alone.
    expect(issues(site({ publisher: { id: 'halden', name: 'Halden Studio' } }))).toBe('');
  });

  it('is strict, and its words are plain: no address, no markup, no hidden mark', () => {
    expect(issues(site({ remix: { from: FROM, note: 'x' } }))).toContain('remix');
    expect(issues(site({ remix: { from: { ...FROM, url: 'https://example.com' } } }))).toContain('remix.from');
    expect(issues(site({ remix: { from: { ...FROM, key: 'Pizza' } } }))).toContain('remix.from.key');
    expect(issues(site({ remix: { from: { ...FROM, version: 'latest' } } }))).toContain('remix.from.version');
    for (const bad of ['', ' Halden', 'see https://evil.example', 'www.evil.example', 'mail me@evil.example', '<b>Halden</b>', 'Hal‮den', 'Hal​den', 'x'.repeat(81)]) {
      expect(issues(site({ remix: { from: { ...FROM, author: bad } } })), bad).toContain('remix.from.author');
    }
    for (const good of ['Halden Studio', 'Café Ü & Söhne', 'مطعم البيتزا', 'A.B. Studio']) expect(plainCreditWords(good), good).toBe(true);
  });

  it('is read from the release that reads sites, and found where it is written', () => {
    expect(INSTALL_FLOOR_WORD_NAMES).toContain('app.remix');
    expect(WORD_FLOORS['app.remix']).toBe('0.3.95');
    expect(installFloorWords(site()).filter((word) => word.word === 'app.remix')).toEqual([{ word: 'app.remix', path: 'remix' }]);
    expect(issues(site({ compatibility: { minAdminiumVersion: '0.3.94' } }))).toContain('"app.remix" is read by Adminium 0.3.95');
  });

  it('is a field a site may hold, kept in app.json when the manifest is split and composed again', () => {
    expect(templateManifestIssues(site())).toEqual([]);
    const parts = splitManifest(site());
    const app = JSON.parse(parts.find((part) => part.path === 'app.json')?.text ?? '{}') as Doc;
    expect(app['remix']).toEqual({ from: FROM });
    const composed = composeManifest(parts);
    expect(composed.ok ? composed.document['remix'] : null).toEqual({ from: FROM });
  });
});
