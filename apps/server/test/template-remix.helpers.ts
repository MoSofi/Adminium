// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site template to remix in a test: a blank site with a menu the site shows,
 * a picture its author took (`own`), made-up sample rows that add a picture,
 * packed as a catalog would ship it; and a catalog that lists it, or doesn't.
 */
import { createHash } from 'node:crypto';

import { blankSiteParts } from '../src/designer/site/blank.js';
import { packTemplate } from '../src/templates/pack.js';
import type { CatalogTemplate, RemixDeps } from '../src/templates/remix.js';
import type { TemplateFiles } from '../src/templates/review.js';
import { png } from './picture-images.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- fixtures are JSON edited by hand
export type Doc = Record<string, any>;
const text = (value: string): Uint8Array => new TextEncoder().encode(value);
export const json = (value: unknown): Uint8Array => text(`${JSON.stringify(value, null, 2)}\n`);
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

export const TEMPLATE_KEY = 'template-pizzeria';
export const TEMPLATE_VERSION = '1.2.0';

export const TEMPLATE_MANIFEST = {
  kind: 'add-on',
  manifestVersion: 1,
  key: TEMPLATE_KEY,
  name: 'Pizzeria',
  version: TEMPLATE_VERSION,
  publisher: { id: 'halden', name: 'Halden Studio' },
  license: 'MIT',
  description: { key: 'description', fallback: 'A pizza place, with its menu and a contact form.' },
  categories: ['template'],
  compatibility: { minAdminiumVersion: '0.3.95' },
  addOn: { attaches: [{ app: '*' }], connect: { kind: 'none' }, template: { app: 'app', site: 'site', seeds: 'seeds', pictures: 'assets/pictures' } },
};

const read = (files: Map<string, Uint8Array>, path: string): Doc => JSON.parse(new TextDecoder().decode(files.get(path))) as Doc;
export const edit = (files: Map<string, Uint8Array>, path: string, change: (doc: Doc) => void): void => {
  const doc = read(files, path);
  change(doc);
  files.set(path, json(doc));
};

/** The template's files: its app is `pizzeria`, as its author's project had it. */
export function pizzeria(change?: (files: Map<string, Uint8Array>, manifest: Doc) => void): TemplateFiles {
  const files = new Map<string, Uint8Array>();
  for (const [path, value] of Object.entries(blankSiteParts({ key: 'pizzeria', name: 'Pizzeria', version: '0.3.95' }))) files.set(path.replace(/^manifest\//, 'app/'), json(value));
  // A menu the site shows: its dishes' names and prices, and nothing else of them.
  files.set('app/tables/dishes.json', json({ ref: 'dishes', label: { 'en-US': 'Dish' }, labelPlural: { 'en-US': 'Dishes' }, keyField: 'name', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 80, default: '', rules: { personal: false } }, { ref: 'price', type: 'decimal', precision: 8, scale: 2, default: 0 }, { ref: 'note', type: 'text', maxLength: 200, nullable: true }] }));
  files.set('app/pages/pizzeria-dishes.json', json({ ref: 'pizzeria-dishes', template: 'page-crud', title: { key: 'pizzeria.dishes', fallback: 'Dishes' }, nav: { group: 'main', icon: 'list', order: 2 }, bindings: { rows: 'dishes' } }));
  edit(files, 'app/access.json', (access) => {
    access['publicAccess'].push({ table: 'dishes', key: 'site', methods: ['GET'], select: ['id', 'name', 'price'] });
  });
  // The author's own picture on the hero, and a sample row that brings one.
  const hero = png({ fill: 40 }).bytes;
  const oven = png({ fill: 90 }).bytes;
  files.set('assets/pictures/hero.png', hero);
  files.set('assets/pictures/spots.json', json({ hero: { label: 'Hero', shape: 'wide', shows: 'the oven', search: 'pizza oven', file: 'hero.png', alt: 'A wood-fired oven', decorative: false } }));
  files.set(
    'assets/pictures/CREDITS.json',
    json([
      { file: 'assets/pictures/hero.png', title: 'Oven', creator: 'Ana', creatorUrl: '', licence: 'Own picture', licenceUrl: '', source: 'Upload', page: '', licenceCode: 'own' },
      { file: 'seeds/oven.png', title: 'Oven', creator: 'Bo', creatorUrl: '', licence: 'CC0 1.0', licenceUrl: '', source: 'Openverse', page: '', licenceCode: 'cc0' },
    ]),
  );
  files.set('seeds/oven.png', oven);
  files.set(
    'seeds/sample.json',
    json({
      format: 'adminium.sample/1',
      app: 'pizzeria',
      assets: { oven: { file: 'seeds/oven.png', sha256: sha256(oven) } },
      tables: [
        { ref: 'dishes', rows: [{ name: 'Margherita', price: 9.5 }, { name: 'Marinara', price: 8 }] },
        { ref: 'messages', rows: [{ name: 'Dana', email: 'dana@example.com', message: 'A table for four?' }] },
      ],
    }),
  );
  files.set('app/sample.json', json({ sampleData: { file: 'seeds/sample.json' } }));
  edit(files, 'site/site.json', (site) => {
    site['pages'][0].sections[0].children.push({ id: 'hero-picture', kind: 'picture', picture: { src: 'hero', alt: 'hero.alt' }, ai: true });
    site['words'].en['hero.alt'] = 'A wood-fired oven';
  });
  const manifest = JSON.parse(JSON.stringify(TEMPLATE_MANIFEST)) as Doc;
  change?.(files, manifest);
  return { manifest, files };
}

/** The template packed as the catalog ships it. */
export async function pizzeriaTarball(change?: (files: Map<string, Uint8Array>, manifest: Doc) => void): Promise<{ tarball: Uint8Array; integrity: string }> {
  const packed = await packTemplate(pizzeria(change), { profile: 'private' });
  return { tarball: packed.tarball, integrity: packed.integrity };
}

/** A catalog that lists the given templates (by `key@version`) now; any other is not listed. */
export function catalogOf(listed: Record<string, Omit<CatalogTemplate, 'key' | 'version'>>, apps: readonly string[] = ['bookings', 'pizzeria']): Pick<RemixDeps, 'resolveCatalogTemplate' | 'listedKeys'> & { asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    resolveCatalogTemplate: (key, version) => {
      asked.push(`${key}@${version}`);
      const entry = listed[`${key}@${version}`];
      return Promise.resolve(entry === undefined ? null : { key, version, ...entry });
    },
    listedKeys: () => Promise.resolve([...apps, ...Object.keys(listed).map((at) => at.slice(0, at.indexOf('@')))]),
  };
}

/** A template as adminium.dev's templates list carries it, with its package. */
export interface SiteTemplate {
  key: string;
  version: string;
  name: Record<string, string>;
  tagline?: Record<string, string> | undefined;
  author: string;
  tarball: Uint8Array;
  integrity: string;
  minAdminiumVersion?: string;
}

/**
 * adminium.dev as the templates list's client reaches it: the list (`adminium-templates/1`) and each package from the
 * download host. Anything else is a 404. `calls` records every address asked, in order.
 */
export function templatesSite(
  templates: () => readonly SiteTemplate[],
  withdrawn: () => readonly string[] = () => [],
  /** Where it answers: adminium.dev's list and downloads unless a test moves them (a staging or local catalog). */
  hosts: { list: string; downloads: string } = { list: 'adminium.dev', downloads: 'downloads.adminium.dev' },
): { fetch: typeof globalThis.fetch; calls: string[] } {
  const calls: string[] = [];
  const fetch = (async (input: unknown) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    calls.push(`${url.host}${url.pathname}`);
    if (url.host === hosts.list && url.pathname === '/api/v1/marketplace/templates') {
      const document = {
        format: 'adminium-templates/1',
        generatedAt: '2026-12-08T00:00:00Z',
        templates: templates().map((one) => ({
          key: one.key,
          status: 'published',
          name: one.name,
          tagline: one.tagline ?? {},
          author: { name: one.author },
          publisher: 'adminium',
          license: 'MIT',
          release: { version: one.version, integrity: one.integrity, minAdminiumVersion: one.minAdminiumVersion ?? '0.3.95' },
          file: { size: one.tarball.byteLength },
        })),
        withdrawn: withdrawn().map((key) => ({ key, at: '2026-12-08T00:00:00Z', reason: 'Taken back' })),
      };
      return new Response(JSON.stringify(document), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    const listed = templates().find((one) => url.host === hosts.downloads && url.pathname === `/add-ons/${one.key}/${one.key}-${one.version}.tgz`);
    if (listed !== undefined) return new Response(new Uint8Array(listed.tarball), { status: 200, headers: { 'content-type': 'application/octet-stream' } });
    return new Response('not found', { status: 404 });
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}
