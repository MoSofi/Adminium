// SPDX-License-Identifier: MIT
/**
 * THE TEMPLATE REVIEW: a site to start from is an allow-list, judged by one
 * function every door runs (pack, remix, the catalog's check, its reviewer).
 *
 *  - A new blank site, packaged as a template, passes both profiles.
 *  - Hostile packages, one rule each: a rule that mails a row's own address or
 *    texts it, an outbox or a text template, the server's look and mail,
 *    roles, another app's tables, a `customer` entry, a browser key, code,
 *    a key in the words, real people in the sample rows or the settings, an
 *    SVG, a picture carrying where it was taken, a picture with no licence or
 *    an HTML site's, the site's published copy.
 *  - Pictures and fonts: sizes, types, credits, spots, faces the theme lists,
 *    OFL, upstream bytes for the catalog.
 *  - The catalog profile's stricter rules.
 */
import { brotliCompressSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import { blankSiteParts } from '../src/designer/site/blank.js';
import {
  addressesIn,
  fictionalPhone,
  OWN_PICTURE_WORDS,
  reservedDomain,
  reviewTemplate,
  TEMPLATE_PICTURE_MAX_BYTES,
  templatePublisherFor,
  type TemplateFiles,
  type TemplateFinding,
  type TemplateReviewOptions,
} from '../src/templates/review.js';
import { png } from './picture-images.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- fixtures are JSON edited by hand, path by path
type Doc = Record<string, any>;
const text = (value: string): Uint8Array => new TextEncoder().encode(value);
const json = (value: unknown): Uint8Array => text(`${JSON.stringify(value, null, 2)}\n`);
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const MANIFEST = {
  kind: 'add-on',
  manifestVersion: 1,
  key: 'template-pizza-place',
  name: 'Pizza place',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Ana' },
  license: 'MIT',
  description: { key: 'description', fallback: 'A pizza place, with a contact form.' },
  categories: ['template'],
  compatibility: { minAdminiumVersion: '0.3.95' },
  addOn: { attaches: [{ app: '*' }], connect: { kind: 'none' }, template: { app: 'app', site: 'site' } },
};

/** A new blank site as a template package: its parts under app/, its site under site/. */
function blank(change?: (files: Map<string, Uint8Array>, manifest: Doc) => void): TemplateFiles {
  const files = new Map<string, Uint8Array>();
  for (const [path, value] of Object.entries(blankSiteParts({ key: 'pizza-place', name: 'Pizza place', version: '0.3.95' }))) {
    files.set(path.replace(/^manifest\//, 'app/'), json(value));
  }
  const manifest = clone(MANIFEST) as Doc;
  change?.(files, manifest);
  return { manifest, files };
}

const read = (files: Map<string, Uint8Array>, path: string): Doc => JSON.parse(new TextDecoder().decode(files.get(path))) as Doc;
const edit = (files: Map<string, Uint8Array>, path: string, change: (doc: Doc) => void): void => {
  const doc = read(files, path);
  change(doc);
  files.set(path, json(doc));
};
const codes = (findings: readonly TemplateFinding[], level?: string): string[] => findings.filter((f) => level === undefined || f.level === level).map((f) => `${f.code} @ ${f.where}`);
const review = (pkg: TemplateFiles, options: Partial<TemplateReviewOptions> = {}) => reviewTemplate(pkg, { profile: 'private', ...options });

/** A woff2 with a `name` table (its family and licence) and a `cmap`, enough for the font reader to judge. */
function woff2(family: string, license = 'This Font Software is licensed under the SIL Open Font License, Version 1.1.'): Uint8Array {
  const u16 = (n: number) => [(n >> 8) & 0xff, n & 0xff];
  const u32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
  const utf16 = (s: string) => [...s].flatMap((ch) => u16(ch.charCodeAt(0)));
  const records: [number, string][] = [[1, family], [13, license]];
  const storage: number[] = [];
  const recs: number[] = [];
  for (const [id, value] of records) {
    const bytes = utf16(value);
    recs.push(...u16(3), ...u16(1), ...u16(0x0409), ...u16(id), ...u16(bytes.length), ...u16(storage.length));
    storage.push(...bytes);
  }
  const name = [...u16(0), ...u16(records.length), ...u16(6 + recs.length), ...recs, ...storage];
  const cmap = [...u16(0), ...u16(1), ...u16(3), ...u16(1), ...u32(12), ...u16(0), ...u16(262), ...u16(0), ...new Array<number>(256).fill(0)];
  const stream = Buffer.from([...cmap, ...name]);
  const compressed = brotliCompressSync(stream);
  // Base-128 lengths (both under 16384 here: one or two bytes).
  const b128 = (n: number) => (n < 128 ? [n] : [((n >>> 7) & 0x7f) | 0x80, n & 0x7f]);
  const directory = [0, ...b128(cmap.length), 5, ...b128(name.length)];
  const header = [...u32(0x774f4632), ...u32(0x00010000), ...u32(0), ...u16(2), ...u16(0), ...u32(0), ...u32(compressed.length), ...u16(1), ...u16(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0)];
  return Uint8Array.from([...header, ...directory, ...compressed]);
}
const OFL_TEXT = 'Copyright 2020 The Authors\n\nThis Font Software is licensed under the SIL Open Font License, Version 1.1.\n';

/** The blank site with a picture on its hero, credited and described. */
function withPicture(change?: (files: Map<string, Uint8Array>, manifest: Doc) => void): TemplateFiles {
  return blank((files, manifest) => {
    manifest['addOn'].template.pictures = 'assets/pictures';
    files.set('assets/pictures/hero.png', png().bytes);
    files.set('assets/pictures/spots.json', json({ hero: { label: 'Hero', shape: 'wide', shows: 'the oven', search: 'pizza oven', file: 'hero.png', alt: 'A wood-fired oven', decorative: false } }));
    files.set('assets/pictures/CREDITS.json', json([{ file: 'assets/pictures/hero.png', title: 'Oven', creator: 'Ana', creatorUrl: '', licence: 'Own picture', licenceUrl: '', source: 'Upload', page: '', licenceCode: 'own' }]));
    edit(files, 'site/site.json', (site) => {
      site['pages'][0].sections[0].children.push({ id: 'hero-picture', kind: 'picture', picture: { src: 'hero', alt: 'hero.alt' } });
      site['words'].en['hero.alt'] = 'A wood-fired oven';
    });
    change?.(files, manifest);
  });
}

/** The blank site with one face in its theme, its OFL text and its upstream address. */
function withFont(change?: (files: Map<string, Uint8Array>) => void): TemplateFiles {
  return blank((files) => {
    edit(files, 'site/site.json', (site) => {
      site['theme'].fonts = { faces: [{ family: 'Manrope', weights: [400] }], heading: 'Manrope', body: 'Manrope' };
    });
    files.set('site/fonts/manrope-400.woff2', woff2('Manrope'));
    files.set('site/fonts/OFL.txt', text(OFL_TEXT));
    files.set('site/fonts/SOURCES.txt', text('fonts/manrope-400.woff2 https://cdn.example.com/manrope-400.woff2\n'));
    change?.(files);
  });
}

describe('a new blank site as a template', () => {
  it('passes both profiles, and hands back its app, its site and their words', async () => {
    const pkg = blank();
    for (const profile of ['private', 'catalog'] as const) {
      const result = await reviewTemplate(pkg, { profile });
      expect(codes(result.findings, 'must-fix')).toEqual([]);
      expect(result.verdict).toBe('pass');
      expect(result.profile).toBe(profile);
    }
    const result = await review(pkg);
    expect(result.app?.['key']).toBe('pizza-place');
    expect(result.site?.pages.map((page) => page.id)).toEqual(['home']);
    expect(result.languages).toEqual(['en']);
    expect(result.strings).toContainEqual({ where: 'site/site.json › words › en › hero.title', language: 'en', text: 'Pizza place' });
    expect(result.fonts).toEqual([]);
    expect(result.pictures).toEqual([]);
  });
});

describe('the package', () => {
  it('is an add-on with a template block, and nothing else', async () => {
    expect(codes((await review({ manifest: undefined, files: blank().files })).findings)).toContain('manifest @ manifest.json');
    const addOn = blank((_files, manifest) => {
      manifest['key'] = 'stock-alerts';
      manifest['categories'] = ['data'];
      delete manifest['addOn'].template;
    });
    expect(codes((await review(addOn)).findings)).toContain('manifest @ manifest.json › addOn.template');
    const licence = await review(blank((_files, manifest) => (manifest['license'] = 'GPL-3.0')));
    expect(codes(licence.findings, 'should-fix')).toContain('license @ manifest.json › license');
    expect(codes((await reviewTemplate(blank((_files, manifest) => (manifest['license'] = 'GPL-3.0')), { profile: 'catalog' })).findings, 'must-fix')).toContain('license @ manifest.json › license');
  });

  it('carries its four folders, each named in the block', async () => {
    const result = await review(
      blank((files, manifest) => {
        files.set('README.md', text('# Pizza'));
        files.set('app/notes.txt', text('notes'));
        files.set('site/script.js', text('alert(1)'));
        files.set('site/.published/site.json', files.get('site/site.json') ?? new Uint8Array());
        files.set('seeds/sample.json', json({ format: 'adminium.sample/1', app: 'pizza-place', tables: [] }));
        manifest['addOn'].template.pictures = 'assets/pictures';
      }),
    );
    expect(codes(result.findings, 'must-fix')).toEqual(
      expect.arrayContaining([
        'unknown-file @ README.md',
        'unknown-file @ app/notes.txt',
        'unknown-file @ site/script.js',
        'published-copy @ site/.published/site.json',
        'block @ manifest.json › addOn.template.seeds',
        'block @ manifest.json › addOn.template.pictures',
      ]),
    );
  });

  it('refuses code, roles and the server\'s own parts whole', async () => {
    const result = await review(
      blank((files) => {
        files.set('app/roles.json', json([]));
        files.set('app/instance.json', json({}));
        files.set('app/staff-accounts.json', json([]));
        files.set('app/people.json', json([]));
        files.set('app/saved.json', json({}));
        files.set('app/documents.json', json([]));
        files.set('app/status-pages.json', json([]));
        files.set('hooks/on-create.ts', text('export default () => fetch("https://evil.example.com")'));
        files.set('app/actions/refund.ts', text(''));
        files.set('build.json', json({}));
        files.set('customer/index.html', text('<script></script>'));
        files.set('staff/index.js', text(''));
      }),
    );
    expect(result.verdict).toBe('changes');
    expect(codes(result.findings, 'must-fix')).toEqual(
      expect.arrayContaining([
        'refused-part @ app/roles.json',
        'refused-part @ app/instance.json',
        'refused-part @ app/staff-accounts.json',
        'refused-part @ app/people.json',
        'refused-part @ app/saved.json',
        'refused-part @ app/documents.json',
        'refused-part @ app/status-pages.json',
        'code @ hooks/on-create.ts',
        'code @ app/actions/refund.ts',
        'code @ build.json',
        'code @ customer/index.html',
        'code @ staff/index.js',
      ]),
    );
    // Only where an app keeps code and parts: a picture folder or a sample file may be called anything.
    const named = await review(
      withPicture((files, manifest) => {
        manifest['addOn'].template.seeds = 'seeds';
        files.set('assets/pictures/staff/ana.png', png().bytes);
        files.set('seeds/people.json', json({ format: 'adminium.sample/1', app: 'pizza-place', tables: [] }));
      }),
    );
    expect(codes(named.findings).filter((code) => code.startsWith('code') || code.startsWith('refused-part'))).toEqual([]);
  });

  it('is at most 20 MB in all', async () => {
    const big = new Uint8Array(4.5 * 1024 * 1024);
    const result = await review(blank((files, manifest) => {
      manifest['addOn'].template.pictures = 'assets/pictures';
      for (let i = 0; i < 5; i++) files.set(`assets/pictures/big-${String(i)}.png`, big);
    }));
    expect(codes(result.findings, 'must-fix')).toEqual(expect.arrayContaining(['too-large @ package', 'pictures-too-large @ pictures']));
  });
});

describe('the app', () => {
  it('holds only what a site may: the allow-list every site apply runs', async () => {
    const result = await review(
      blank((files) => {
        edit(files, 'app/app.json', (app) => {
          app['apps'] = { requires: [{ key: 'point-of-sale', tables: ['orders'] }] };
          app['capabilities'] = ['outbound-http'];
        });
        edit(files, 'app/access.json', (access) => {
          access['publicAccess'].push({ table: 'messages', key: 'customer', methods: ['GET'], select: ['name'] });
          access['publicKeys'] = { web: { origins: ['https://pizza.example.com'] } };
        });
        files.set('app/emails.json', json({ textTemplates: [{ key: 'pizza-place-hello', name: 'Hello', body: { 'en-US': 'Hi' } }], outbox: [{ table: 'messages', on: 'create', channel: 'sms', template: 'pizza-place-hello', to: { column: 'name' } }] }));
        files.set(
          'app/automations.json',
          json([
            { key: 'mail-visitor', name: 'Mail the visitor', trigger: { kind: 'record.created', table: 'messages' }, graph: { nodes: [{ kind: 'action', action: { kind: 'email', to: { kind: 'field', column: 'email' }, template: 'x' } }] } },
            { key: 'text-visitor', name: 'Text the visitor', trigger: { kind: 'record.created', table: 'messages' }, graph: { nodes: [{ kind: 'action', action: { kind: 'text', to: { kind: 'field', column: 'name' } } }] } },
            { key: 'hook', name: 'Hook', trigger: { kind: 'record.created', table: 'messages' }, graph: { nodes: [{ kind: 'action', action: { kind: 'webhook', url: 'https://hooks.example.com' } }] } },
          ]),
        );
      }),
    );
    const notAllowed = codes(result.findings, 'must-fix').filter((code) => code.startsWith('not-allowed'));
    expect(notAllowed).toEqual(
      expect.arrayContaining([
        'not-allowed @ app/app.json › apps',
        'not-allowed @ app/app.json › capabilities',
        'not-allowed @ app/access.json › publicAccess › 1 › key',
        'not-allowed @ app/access.json › publicKeys',
        'not-allowed @ app/emails.json › outbox',
        'not-allowed @ app/emails.json › textTemplates',
        'not-allowed @ app/automations.json › automations › 0 › graph › nodes › 0 › action › to',
        'not-allowed @ app/automations.json › automations › 1 › graph › nodes › 0 › action › kind',
        'not-allowed @ app/automations.json › automations › 2 › graph › nodes › 0 › action › kind',
      ]),
    );
  });

  it('opens every list its site reads: one ordered by a column it does not show is named, whoever publishes it', async () => {
    const listed = (select: string[]) =>
      blank((files) => {
        edit(files, 'app/tables/messages.json', (table) => {
          files.set('app/tables/projects.json', json({ ...table, ref: 'projects', columns: [table['columns'][0], { ref: 'title', type: 'text', maxLength: 80, default: '', rules: { personal: false } }, { ref: 'rank', type: 'int', default: 0 }] , keyField: 'title' }));
        });
        edit(files, 'app/access.json', (access) => {
          access['publicAccess'].push({ table: 'projects', key: 'site', methods: ['GET'], select, pagination: { defaultLimit: 20, maxLimit: 50, order: 'rank.asc' } });
        });
      });
    for (const profile of ['private', 'catalog'] as const) {
      const result = await reviewTemplate(listed(['id', 'title']), { profile });
      expect(result.verdict).toBe('changes');
      expect(result.findings.filter((f) => f.level === 'must-fix')).toEqual([
        {
          level: 'must-fix',
          code: 'access-closed',
          where: 'app/access.json › publicAccess › 1 › pagination › order',
          words: 'the site could show none of its lists: table "projects", column "rank": ref "projects" orders by "rank", which it does not expose. Add "rank" to the entry\'s select, or take it out here.',
        },
      ]);
      expect(codes((await reviewTemplate(listed(['id', 'title', 'rank']), { profile })).findings, 'must-fix')).toEqual([]);
    }
  });

  it('opens every form its site draws: an entry with no limit of its own is named at the form', async () => {
    const result = await review(blank((files) => edit(files, 'app/access.json', (access) => delete access['publicAccess'][0].anonymous.perIpHour)));
    const found = result.findings.filter((f) => f.code === 'access-closed');
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ level: 'must-fix', words: 'writes through "messages", whose forms entry opens no site form: no anonymous.perIpHour' });
  });

  it('is an app the validator takes, with a table and its staff page', async () => {
    const result = await review(
      blank((files) => {
        files.delete('app/tables/messages.json');
        files.delete('app/pages/pizza-place-messages.json');
        edit(files, 'app/access.json', (access) => (access['publicAccess'] = []));
        edit(files, 'site/site.json', (site) => {
          site['pages'][0].sections.pop();
          site['pages'][0].sections[0].children.pop();
        });
      }),
    );
    expect(codes(result.findings, 'must-fix')).toContain('app-empty @ app/tables');
    expect(codes((await review(blank((files) => files.delete('app/app.json')))).findings, 'must-fix')).toEqual(['app-missing @ app/app.json']);
    expect(codes((await review(blank((files) => files.set('app/tables/messages.json', text('{'))))).findings, 'must-fix')).toContain('app-invalid @ app/tables/messages.json');
    const invalid = await review(blank((files) => edit(files, 'app/app.json', (app) => (app['version'] = 'one'))));
    expect(codes(invalid.findings, 'must-fix')).toContain('app-invalid @ app/app.json › version');
  });

  it('in the catalog, requires only add-ons Adminium publishes', async () => {
    const pkg = blank((files) => files.set('app/add-ons.json', json({ requires: ['bookings', 'stranger-tool', 'gone'].map((key) => ({ key, range: '>=1.0.0', reason: { 'en-US': 'Takes the bookings' } })) })));
    const unchecked = await reviewTemplate(pkg, { profile: 'catalog' });
    expect(codes(unchecked.findings, 'should-fix')).toContain('add-on-unchecked @ app/add-ons.json › requires › bookings');
    const publishers: Record<string, string> = { bookings: 'adminium', 'stranger-tool': 'acme' };
    const checked = await reviewTemplate(pkg, { profile: 'catalog', addOnPublisher: (key) => publishers[key] ?? null });
    expect(codes(checked.findings, 'must-fix').filter((code) => code.startsWith('add-on'))).toEqual(['add-on-publisher @ app/add-ons.json › requires › stranger-tool', 'add-on-unknown @ app/add-ons.json › requires › gone']);
    // A person's own file is not asked.
    expect(codes((await review(pkg, { addOnPublisher: () => null })).findings).filter((code) => code.startsWith('add-on'))).toEqual([]);
  });
});

describe('what it holds', () => {
  it('carries no key or secret, anywhere', async () => {
    const result = await review(
      blank((files) => {
        edit(files, 'site/site.json', (site) => (site['words'].en['hero.lead'] = 'Our key is sk_live_51HbQwGJzZx7Vc2kq8Rr4u9P'));
        edit(files, 'app/tables/messages.json', (table) => (table['columns'][1].default = 'ghp_aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY3zA5'));
        files.set('site/fonts/OFL.txt', text(`${OFL_TEXT}AKIAIOSFODNN7EXAMPLE\n`));
      }),
    );
    expect(codes(result.findings, 'must-fix')).toEqual(
      expect.arrayContaining([
        'secret @ site/site.json › words › en › hero.lead',
        'secret @ app/tables/messages.json › columns › 1 › default',
        'secret @ site/fonts/OFL.txt:4',
      ]),
    );
    // A picture's address names its file by a long id: no key.
    const credited = await review(withPicture((files) => edit(files, 'assets/pictures/CREDITS.json', (credits) => (credits[0].page = 'https://www.flickr.com/photos/52345678901_abcdef1234_bq8ZxR'))));
    expect(codes(credited.findings).filter((code) => code.startsWith('secret'))).toEqual([]);
    // Nor is a picture's own name, its spot and the start of its hash; a key in front of such an ending still is.
    const named = (name: string) => review(withPicture((files) => edit(files, 'assets/pictures/spots.json', (spots) => ((spots['hero'] as { file: string }).file = name))));
    const secrets = async (name: string) => codes((await named(name)).findings).filter((code) => code.startsWith('secret'));
    expect(await secrets('logo-white-b805d3fa.webp')).toEqual([]);
    expect(await secrets('aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1-b805d3fa.webp')).toEqual(['secret @ assets/pictures/spots.json › hero › file']);
  });

  it('has sample rows and settings defaults plainly made up', async () => {
    const result = await review(
      blank((files, manifest) => {
        manifest['addOn'].template.seeds = 'seeds';
        files.set('app/sample.json', json({ sampleData: { file: 'seeds/sample.json' } }));
        files.set(
          'seeds/sample.json',
          json({
            format: 'adminium.sample/1',
            app: 'pizza-place',
            tables: [
              {
                ref: 'messages',
                rows: [
                  { name: 'Dana', email: 'dana@example.com', message: 'Call me on +1 415 555 0142' },
                  { name: 'Sam', email: 'sam@pizza.test', message: 'Or 07700 900123' },
                  { name: 'Real', email: 'real.person@gmail.com', message: 'My number: +49 30 1234 5678' },
                  { name: 'Phone', email: 'x@example.org', message: { '@t': { 'en-US': 'Ring 0161 496 0000' } }, phone: '(212) 736-5000' },
                  // A column says what a bare number is; a date is no number to call.
                  { name: 'Tel', email: 'y@example.net', message: { '@t': { 'en-US': 'Booked 2026-01-05 / 2026-02-06' } }, tel: '4157365000', mobile_tel: '2125550142' },
                ],
              },
            ],
          }),
        );
        files.set('app/settings.json', json([{ key: 'shop_email', type: 'string', default: 'orders@realpizza.com' }, { key: 'shop_phone', type: 'string', default: '+44 20 7946 0123' }]));
      }),
    );
    expect(codes(result.findings, 'must-fix').filter((code) => code.startsWith('real-'))).toEqual([
      'real-address @ app/settings.json › 0 › default',
      'real-address @ seeds/sample.json › tables › 0 › rows › 2 › email',
      'real-phone @ seeds/sample.json › tables › 0 › rows › 2 › message',
      'real-phone @ seeds/sample.json › tables › 0 › rows › 3 › phone',
      'real-phone @ seeds/sample.json › tables › 0 › rows › 4 › tel',
    ]);
    // The sample file it names must be there.
    const missing = await review(blank((files) => files.set('app/sample.json', json({ sampleData: { file: 'seeds/sample.json' } }))));
    expect(codes(missing.findings, 'must-fix')).toContain('seeds-missing @ app/sample.json › sampleData.file');
    const broken = await review(blank((files, manifest) => {
      manifest['addOn'].template.seeds = 'seeds';
      files.set('seeds/rows.json', text('{'));
    }));
    expect(codes(broken.findings, 'must-fix')).toContain('seeds-invalid @ seeds/rows.json');
  });

  it('flags addresses, phone numbers and web addresses in words for the reviewer', async () => {
    const pkg = blank((files) => {
      edit(files, 'site/site.json', (site) => {
        site['words'].en['hero.lead'] = 'Write to luigi@realpizza.com, call 030 1234 5678, or see https://realpizza.com/menu. Test: hi@pizza.example, https://pizza.example.com';
      });
    });
    const own = await review(pkg);
    expect(codes(own.findings, 'note')).toEqual(['text-address @ site/site.json › words › en › hero.lead', 'text-phone @ site/site.json › words › en › hero.lead', 'text-url @ site/site.json › words › en › hero.lead']);
    expect(own.verdict).toBe('pass');
    const catalog = await reviewTemplate(pkg, { profile: 'catalog' });
    expect(codes(catalog.findings, 'should-fix')).toHaveLength(3);
  });
});

describe('the site', () => {
  it('reads as a site, and every entry it names is the app\'s', async () => {
    expect(codes((await review(blank((files) => files.delete('site/site.json')))).findings, 'must-fix')).toEqual(['site-missing @ site/site.json']);
    expect(codes((await review(blank((files) => files.set('site/site.json', text('{'))))).findings, 'must-fix')).toEqual(['site-invalid @ site/site.json']);
    const strict = await review(blank((files) => edit(files, 'site/site.json', (site) => (site['pages'][0].mystery = true))));
    expect(codes(strict.findings, 'must-fix')[0]).toMatch(/^site-invalid @ site\/site\.json › pages\.0/);
    const entries = blank((files) =>
      edit(files, 'site/site.json', (site) => {
        site['pages'][0].sections[1].children[2].entry = 'orders';
        site['pages'][0].sections[1].children.push({ id: 'menu', kind: 'rows', entry: 'messages', children: [{ id: 'menu-name', kind: 'field', column: 'name' }] });
      }),
    );
    expect(codes((await review(entries)).findings, 'should-fix')).toEqual(['entry-missing @ site/site.json › contact-form', 'entry-missing @ site/site.json › menu']);
    expect(codes((await reviewTemplate(entries, { profile: 'catalog' })).findings, 'must-fix')).toHaveLength(2);
  });

  it('counts a language only when it has every word', async () => {
    const result = await review(
      blank((files) =>
        edit(files, 'site/site.json', (site) => {
          site['languages'] = ['en', 'de'];
          site['words'].de = { 'site.name': 'Pizzeria', 'hero.title': 'Pizzeria' };
        }),
      ),
    );
    expect(result.languages).toEqual(['en']);
    expect(result.incomplete.map((one) => one.language)).toEqual(['de']);
    expect(codes(result.findings, 'should-fix')).toContain('language-incomplete @ site/site.json › words › de');
  });

  it('takes a soft hyphen inside a long word of the site, and judges the word without it', async () => {
    const titled = (title: string) => reviewTemplate(blank((files) => edit(files, 'site/site.json', (site) => (site['words'].en['hero.title'] = title))), { profile: 'catalog' });
    expect(codes((await titled('Oversigts\u00addage')).findings, 'must-fix').filter((code) => code.startsWith('text-'))).toEqual([]);
    expect(codes((await titled('Admi\u00adnium Pizza')).findings, 'must-fix')).toContain('text-adminium @ site/site.json › words › en › hero.title');
    for (const title of ['A\u00ad pizza', '\u00adPizza', 'Pi\u00ad\u00adzza', 'Pi\u200bzza']) expect(codes((await titled(title)).findings, 'must-fix'), JSON.stringify(title)).toContain('text-marks @ site/site.json › words › en › hero.title');
  });

  it('never speaks as Adminium, nor hides words behind invisible marks', async () => {
    const pkg = blank((files, manifest) => {
      edit(files, 'site/site.json', (site) => (site['words'].en['hero.title'] = 'Adm1nium Pizza'));
      edit(files, 'app/app.json', (app) => (app['name'] = 'Pizza​ place'));
      manifest['publisher'] = { id: 'local', name: 'AdminIum Team' };
    });
    const result = await reviewTemplate(pkg, { profile: 'catalog' });
    expect(codes(result.findings, 'must-fix')).toEqual(expect.arrayContaining(['text-adminium @ site/site.json › words › en › hero.title', 'text-marks @ app/app.json › name', 'text-adminium @ manifest.json › publisher.name']));
    // Adminium's own templates are published as Adminium.
    const ours = await reviewTemplate(blank((_files, manifest) => (manifest['publisher'] = { id: 'adminium', name: 'Adminium' })), { profile: 'catalog' });
    expect(codes(ours.findings)).not.toContain('text-adminium @ manifest.json › publisher.name');
  });

  it('gives a template made here the publisher the review accepts: Adminium’s only for "Adminium"', async () => {
    expect(templatePublisherFor('Ana')).toEqual({ id: 'local', name: 'Ana' });
    expect(templatePublisherFor('Adminium')).toEqual({ id: 'adminium', name: 'Adminium' });
    for (const name of ['ADMINIUM', 'Adminium Team', 'Admіnium']) expect(() => templatePublisherFor(name), name).toThrow(/reads as Adminium's own name/);
    // What it gives, the review takes.
    for (const author of ['Ana', 'Adminium']) {
      const pkg = blank((_files, manifest) => (manifest['publisher'] = templatePublisherFor(author)));
      expect(codes((await reviewTemplate(pkg, { profile: 'catalog' })).findings)).not.toContain('text-adminium @ manifest.json › publisher.name');
    }
  });
});

describe('pictures', () => {
  it('a credited, described raster picture on a spot passes', async () => {
    const result = await reviewTemplate(withPicture(), { profile: 'catalog', confirmedOwn: ['assets/pictures/hero.png'] });
    expect(codes(result.findings, 'must-fix')).toEqual([]);
    expect(result.pictures).toEqual([{ file: 'assets/pictures/hero.png', bytes: png().bytes.length, type: 'image/png', licence: 'own', metadata: false }]);
  });

  it('in the catalog, asks the author to confirm each picture marked own: every door the same words', async () => {
    const own = (findings: readonly { code: string; where: string; words: string }[]) => findings.filter((one) => one.code === 'picture-own');
    const asked = own((await reviewTemplate(withPicture(), { profile: 'catalog' })).findings);
    expect(asked).toEqual([{ level: 'should-fix', code: 'picture-own', where: 'assets/pictures/hero.png', words: OWN_PICTURE_WORDS }]);
    expect(OWN_PICTURE_WORDS).toMatch(/took or made it yourself, not with AI/);
    expect(own((await reviewTemplate(withPicture(), { profile: 'catalog', confirmedOwn: ['assets/pictures/hero.png'] })).findings)).toEqual([]);
    // The private review doesn't ask: the person keeps their own package.
    expect(own((await reviewTemplate(withPicture(), { profile: 'private' })).findings)).toEqual([]);
  });

  it('is raster, what its name says, and not too large', async () => {
    const result = await review(
      withPicture((files) => {
        files.set('assets/pictures/logo.svg', text('<svg onload="alert(1)"/>'));
        files.set('assets/pictures/fake.jpg', png().bytes);
        files.set('assets/pictures/noise.png', text('not a picture'));
        files.set('assets/pictures/huge.png', new Uint8Array(TEMPLATE_PICTURE_MAX_BYTES + 1));
        files.set('seeds/model.glb', text('glTF'));
      }),
    );
    expect(codes(result.findings, 'must-fix')).toEqual(
      expect.arrayContaining([
        'not-raster @ assets/pictures/logo.svg',
        'picture-type @ assets/pictures/fake.jpg',
        'picture-type @ assets/pictures/noise.png',
        'picture-too-large @ assets/pictures/huge.png',
        'not-raster @ seeds/model.glb',
      ]),
    );
  });

  it('is 16 MB in all at most, the package\'s 20 aside', async () => {
    const result = await review(withPicture((files) => {
      for (let i = 0; i < 4; i++) files.set(`assets/pictures/big-${String(i)}.png`, new Uint8Array(4.5 * 1024 * 1024));
    }));
    expect(codes(result.findings, 'must-fix')).toContain('pictures-too-large @ pictures');
    expect(codes(result.findings, 'must-fix')).not.toContain('too-large @ package');
  });

  it('carries where it was taken only until pack: the catalog takes it clean', async () => {
    const pkg = withPicture((files) => files.set('assets/pictures/hero.png', png({ exif: true }).bytes));
    const own = await review(pkg);
    expect(codes(own.findings, 'note')).toContain('picture-metadata @ assets/pictures/hero.png');
    expect(own.pictures[0]?.metadata).toBe(true);
    expect(codes((await reviewTemplate(pkg, { profile: 'catalog' })).findings, 'must-fix')).toContain('picture-metadata @ assets/pictures/hero.png');
    const damaged = await review(withPicture((files) => files.set('assets/pictures/hero.png', png().bytes.subarray(0, 40))));
    expect(codes(damaged.findings, 'must-fix')).toContain('picture-unreadable @ assets/pictures/hero.png');
  });

  it('is credited under a licence from the list: never an HTML site\'s, never none', async () => {
    const line = (licenceCode: string | undefined, creator = 'Ana') => ({ file: 'assets/pictures/hero.png', title: 'Oven', creator, creatorUrl: '', licence: 'x', licenceUrl: '', source: 'x', page: '', ...(licenceCode === undefined ? {} : { licenceCode }) });
    const withCredit = (credit: unknown) => withPicture((files) => files.set('assets/pictures/CREDITS.json', json(credit)));
    expect(codes((await review(withCredit([line('template')]))).findings, 'must-fix')).toEqual(['picture-licence @ assets/pictures/hero.png']);
    expect(codes((await review(withCredit([line(undefined)]))).findings, 'must-fix')).toEqual(['picture-licence @ assets/pictures/hero.png']);
    expect(codes((await review(withCredit([line('all-rights-reserved')]))).findings, 'must-fix')).toEqual(['picture-licence @ assets/pictures/hero.png']);
    expect(codes((await review(withCredit([]))).findings, 'must-fix')).toEqual(['picture-licence @ assets/pictures/hero.png']);
    expect(codes((await review(withPicture((files) => files.set('assets/pictures/CREDITS.json', text('['))))).findings, 'must-fix')).toEqual(['credits-invalid @ assets/pictures/CREDITS.json', 'picture-licence @ assets/pictures/hero.png']);
    expect(codes((await review(withCredit([line('by', '')]))).findings, 'should-fix')).toEqual(['picture-credit @ assets/pictures/hero.png']);
    for (const code of ['cc0', 'pdm', 'by', 'by-sa', 'pexels', 'unsplash', 'pixabay', 'own', 'made']) {
      expect(codes((await review(withCredit([line(code)]))).findings, 'must-fix')).toEqual([]);
    }
  });

  it('sits on a spot the package carries, described, never shown from Unsplash', async () => {
    const result = await review(
      withPicture((files) => {
        edit(files, 'assets/pictures/spots.json', (spots) => {
          spots['hero'].alt = '';
          spots['team'] = { label: 'Team', shape: 'wide', shows: 'the team', search: 'team', file: 'team.png', alt: 'The team', decorative: false };
          spots['street'] = { label: 'Street', shape: 'wide', shows: 'the street', search: 'street', file: 'https://images.unsplash.com/photo-1', alt: 'The street', decorative: false };
          spots['Bad Id'] = { label: 'x', shape: 'wide' };
        });
        edit(files, 'site/site.json', (site) => site['pages'][0].sections[0].children.push({ id: 'menu-picture', kind: 'picture', picture: { src: 'menu', alt: 'hero.alt' } }));
      }),
    );
    expect(codes(result.findings, 'should-fix')).toEqual(
      expect.arrayContaining(['picture-alt @ assets/pictures/spots.json › hero', 'picture-missing @ assets/pictures/spots.json › team', 'picture-address @ assets/pictures/spots.json › street', 'picture-spot @ site/site.json › menu']),
    );
    expect(codes(result.findings, 'must-fix')).toEqual(['spots @ assets/pictures/spots.json']);
  });
});

describe('fonts', () => {
  it('an OFL face the theme lists, with its licence and its upstream file, passes the catalog', async () => {
    const pkg = withFont();
    const face = pkg.files.get('site/fonts/manrope-400.woff2') ?? new Uint8Array();
    const result = await reviewTemplate(pkg, { profile: 'catalog', fetchUpstream: () => Promise.resolve(face) });
    expect(codes(result.findings, 'must-fix')).toEqual([]);
    expect(result.fonts).toEqual([expect.objectContaining({ file: 'site/fonts/manrope-400.woff2', family: 'Manrope', ofl: true, source: 'https://cdn.example.com/manrope-400.woff2', upstream: true })]);
    // Unchecked here: the catalog's own check compares it.
    expect(codes((await reviewTemplate(pkg, { profile: 'catalog' })).findings, 'should-fix')).toEqual(['font-upstream-unchecked @ site/fonts/manrope-400.woff2']);
  });

  it('carries the upstream file unchanged in the catalog, unless a reviewer cleared it', async () => {
    const pkg = withFont();
    const other = await reviewTemplate(pkg, { profile: 'catalog', fetchUpstream: () => Promise.resolve(woff2('Manrope', 'Other words')) });
    expect(other.findings.find((f) => f.code === 'font-upstream')).toMatchObject({ level: 'must-fix', clearable: true });
    expect(other.fonts[0]?.upstream).toBe(false);
    const gone = await reviewTemplate(pkg, { profile: 'catalog', fetchUpstream: () => Promise.reject(new Error('404')) });
    expect(gone.fonts[0]?.upstream).toBeNull();
    const cleared = await reviewTemplate(pkg, { profile: 'catalog', fetchUpstream: () => Promise.reject(new Error('404')), clearedFonts: ['site/fonts/manrope-400.woff2'] });
    expect(codes(cleared.findings, 'note')).toEqual(['font-upstream @ site/fonts/manrope-400.woff2']);
  });

  it('is OFL, listed by the name the site serves it under, and its licence travels with it', async () => {
    const result = await review(
      withFont((files) => {
        files.set('site/fonts/manrope-400.woff2', woff2('Inter', 'All rights reserved'));
        files.set('site/fonts/extra.woff2', woff2('Extra'));
        files.set('site/fonts/broken-400.woff2', text('wOF2 not really'));
        files.set('site/fonts/huge-400.woff2', new Uint8Array(2 * 1024 * 1024 + 1));
        files.delete('site/fonts/OFL.txt');
        files.set('site/fonts/SOURCES.txt', text('fonts/manrope-400.woff2 http://cdn.example.com/manrope-400.woff2\n'));
        edit(files, 'site/site.json', (site) => (site['theme'].fonts.faces = [{ family: 'Manrope', weights: [400, 700], italic: true }]));
      }),
    );
    expect(codes(result.findings, 'should-fix')).toEqual(
      expect.arrayContaining([
        'font-missing @ site/fonts/manrope-700.woff2',
        'font-missing @ site/fonts/manrope-400-italic.woff2',
        'font-unused @ site/fonts/extra.woff2',
        'font-family @ site/fonts/manrope-400.woff2',
        'font-not-ofl @ site/fonts/manrope-400.woff2',
        'font-ofl-text @ site/fonts/manrope-400.woff2',
      ]),
    );
    expect(codes(result.findings, 'must-fix')).toEqual(expect.arrayContaining(['font-unreadable @ site/fonts/broken-400.woff2', 'font-too-large @ site/fonts/huge-400.woff2']));
    expect(codes(result.findings, 'note')).toEqual(expect.arrayContaining(['font-source @ site/fonts/SOURCES.txt', 'font-source @ site/fonts/extra.woff2']));
  });
});

describe('what counts as made up', () => {
  it('addresses only on domains kept for examples', () => {
    expect(['example.com', 'mail.example.org', 'example.net', 'pizza.test', 'shop.example', 'EXAMPLE.COM.'].map(reservedDomain)).toEqual([true, true, true, true, true, true]);
    expect(['example.de', 'gmail.com', 'notexample.com', 'test', 'example', 'pizza.testing', 'a..test'].map(reservedDomain)).toEqual([false, false, false, false, false, false, false]);
    expect(addressesIn('Write to <ana@pizza.test>, mailto:luigi@example.com. Not: @handle, a@b, x@@y.com')).toEqual(['ana@pizza.test', 'luigi@example.com']);
  });

  it('phone numbers only in ranges kept for fiction', () => {
    const fictional = ['+1 415 555 0142', '(212) 555-0199', '1-800-555-0100', '555-0123', '07700 900123', '+44 7700 900999', '0161 496 0000', '+44 20 7946 0123', '028 9018 0123', '03069 990123', '02 5550 1234', '+61 8 7010 9999', '01 99 00 12 34', '+33 6 39 98 12 34'];
    const real = ['+1 415 555 0242', '(212) 736-5000', '+44 7700 800123', '+49 30 1234 5678', '02 9999 1234', '+33 1 42 68 53 00', '07911 123456'];
    expect(fictional.filter((number) => !fictionalPhone(number))).toEqual([]);
    expect(real.filter(fictionalPhone)).toEqual([]);
  });
});
