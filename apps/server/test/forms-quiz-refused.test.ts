// SPDX-License-Identifier: AGPL-3.0-only
/**
 * D44 (plan 92): A QUIZ IS NEVER SERVED BY A FORMS DOOR, on the real server
 * over a forms add-on, its tables on each engine.
 *
 * A quiz's questions leave the server only through an app's quiz door, after
 * it opens. So the forms door, its human check and its answer route, the
 * catalogue a landing page's form block and staff pickers read, and the
 * preview all answer a quiz as they answer a form nobody has: "not
 * available", with nothing written. A quiz by its row's kind, by its
 * published definition's kind (a row changed to a form whose copy is still a
 * quiz), closed as well as live. A form beside them is served as before.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { FormDefinitionInput } from '@adminium/add-on-contracts/forms';
import { paymentSettingsRepo, settingsRepo, snapshotsRepo } from '@adminium/meta';

import { formsAddOn } from '../../../packages/manifest/test/forms-fixture.js';
import { recordDeciderTrust } from '../src/add-ons/decider-trust.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { createFormsCatalog } from '../src/forms/catalog.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { solveProof } from '../src/public-api/proof.js';
import { PAY_PAGE_DOC, payPageSchema } from '../src/routes/payments/ways.js';
import { keepAddOnInstalls } from '../src/apps/table-ref.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { published } from './forms-door.helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const HOST = 'forms.tessera.example';
const ORIGIN = `https://${HOST}`;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const en = (value: string) => ({ 'en-US': value });

function school(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'school',
    name: 'School',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'A small school.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.40', engines: ['postgres', 'mysql', 'sqlite'] },
    requiredSchema: { prefixed: true, tables: [{ ref: 'courses', columns: [pk, { ref: 'title', type: 'text', maxLength: 80 }] }] },
    pages: [{ ref: 'school-courses', template: 'page-crud', title: { key: 't', fallback: 'Courses' }, nav: { group: 'school', icon: 'home', order: 1 }, bindings: { rows: 'courses' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

/** A quiz: the questions the quiz door alone may draw. */
const QUIZ: FormDefinitionInput = {
  v: 1,
  kind: 'quiz',
  languages: ['en-US'],
  defaultLanguage: 'en-US',
  title: en('Unit 3 check'),
  questions: [
    { id: 'qcap', kind: 'one', required: true, label: en('The capital of France?'), choices: [{ id: 'paris', label: en('Paris') }, { id: 'lyon', label: en('Lyon') }] },
    { id: 'qword', kind: 'short', label: en('Past of "go"?') },
  ],
  ending: { kind: 'words', words: en('Handed in.') },
};

/** A form beside it, served as always. */
const ASK: FormDefinitionInput = {
  v: 1,
  kind: 'form',
  languages: ['en-US'],
  defaultLanguage: 'en-US',
  title: en('Ask about a course'),
  questions: [{ id: 'qname', kind: 'short', role: 'name', required: true, label: en('Your name') }],
  ending: { kind: 'words', words: en('Thanks.') },
};

const QUIZ_SLUGS = ['unit-quiz', 'form-row-quiz-copy', 'closed-quiz', 'quiz-row-form-copy'] as const;

describe.each(LEGS)('a quiz at the forms doors (D44) — %s', (dialect, available) => {
  let h: Harness;
  let composed: ComposedServer;
  let root: string;
  let formsTable = '';
  let answersTable = '';

  const api = async (path: string) => composed.app.inject({ method: 'GET', url: path, headers: { host: HOST } });
  const send = async (slug: string, values: Record<string, unknown>) => {
    const challenge = (await api(`/x/forms/api/${slug}/challenge`)).json() as Doc;
    const proof = typeof challenge.salt === 'string' ? `${challenge.id as string}.${solveProof(challenge.salt, challenge.difficulty as number)}` : 'none';
    return composed.app.inject({
      method: 'POST',
      url: `/x/forms/api/${slug}/answers`,
      remoteAddress: '198.51.100.7',
      headers: { host: HOST, origin: ORIGIN, 'x-adminium-proof': proof, 'user-agent': 'Mozilla/5.0 test' },
      payload: { language: 'en-US', values, query: {}, website: '' },
    });
  };

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(school());
    const installed = await h.install('school', '1.0.0');
    expect(installed.statusCode, installed.body).toBe(200);
    await h.stageAddOn(formsAddOn(), { bundled: true });
    const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'forms', version: '1.0.0', attachTo: ['school'] } });
    expect(added.statusCode, added.body).toBe(200);
    await recordDeciderTrust(h.meta, { key: 'forms', version: '1.0.0', integrity: (await h.addOnStore.verifyTree('forms', '1.0.0')).integrity });
    const tableOf = async (ref: string) => (await h.meta.db.selectFrom('adminium_app_tables').select(['tableName']).where('appKey', '=', 'forms').where('ref', '=', ref).executeTakeFirstOrThrow()).tableName;
    formsTable = await tableOf('forms');
    answersTable = await tableOf('answers');
    const { db } = await h.manager.data(h.connectionId);
    const insert = async (id: number, slug: string, kind: string, state: string, definition: FormDefinitionInput) =>
      db.insertInto(formsTable).values({ id, title: slug, slug, kind, state, definition: JSON.stringify(definition), settings: '{}', published: published(definition, {}) } as never).execute();
    await insert(1, 'unit-quiz', 'quiz', 'live', QUIZ);
    // A row someone changed to a form whose published copy is still the quiz.
    await insert(2, 'form-row-quiz-copy', 'form', 'live', QUIZ);
    await insert(3, 'closed-quiz', 'quiz', 'closed', QUIZ);
    // A quiz row whose copy reads as a form: the row's kind is enough.
    await insert(4, 'quiz-row-form-copy', 'quiz', 'live', ASK);
    await insert(5, 'ask', 'form', 'live', ASK);

    const settings = settingsRepo(h.meta);
    await settings.set('system.publicOrigin', ORIGIN, { updatedBy: null });
    await settings.set('privacy.businessName', 'Tessera Languages', { updatedBy: null });
    await settings.set('privacy.noticeUrl', 'https://www.tessera.example/privacy', { updatedBy: null });
    await paymentSettingsRepo(h.meta).set(PAY_PAGE_DOC, payPageSchema, { shopName: 'Tessera', logoFileId: null, contactEmail: 'office@tessera.example', contactPhone: null, shopCountry: 'DE', showLines: false });

    root = await mkdtemp(join(tmpdir(), 'forms-quiz-'));
    await mkdir(join(root, 'dist', 'x'), { recursive: true });
    await writeFile(join(root, 'dist', 'index.html'), '<!doctype html><html><body></body></html>');
    await writeFile(join(root, 'dist', 'x', 'index.html'), '<!doctype html><html><body><noscript>x</noscript></body></html>');
    const runService = createRunService({ meta: h.meta });
    composed = await composeServer({
      env: makeEnv({ ADMINIUM_DATA_DIR: h.dataDir, HOST: '127.0.0.1', ADMINIUM_SECRET: TEST_SECRET }),
      metaStore: { meta: h.meta, url: 'sqlite::memory:', engine: 'sqlite', source: 'embedded', close: async () => Promise.resolve() },
      manager: h.manager,
      runService,
      applyService: createApplyService({ meta: h.meta, runService }),
      allowed: null,
      staticRoot: join(root, 'dist'),
      logger: false,
      telemetry: false,
    });
    await composed.app.ready();
    await composed.addOnsLoaded;
    await composed.jobs.worker.stop();
    composed.jobs.scheduler.stop();
  }, 240_000);

  afterAll(async () => {
    if (!available) return;
    await composed?.app.close();
    await h?.close();
    if (root !== undefined) await rm(root, { recursive: true, force: true });
  });

  it.skipIf(!available)('serves the form beside them, as always', async () => {
    const read = await api('/x/forms/api/ask');
    expect(read.statusCode, read.body).toBe(200);
    expect((read.json() as Doc).form.definition.title).toEqual(en('Ask about a course'));
  });

  it.skipIf(!available)('answers each quiz as a form nobody has: the page, its data, its human check — never "closed", never a question', async () => {
    const nobody = await api('/x/forms/api/no-such-form');
    const nobodyPage = await api('/x/forms/no-such-form');
    const nobodyCheck = await api('/x/forms/api/no-such-form/challenge');
    for (const slug of QUIZ_SLUGS) {
      const read = await api(`/x/forms/api/${slug}`);
      expect(read.statusCode, slug).toBe(nobody.statusCode);
      expect(read.json(), slug).toEqual(nobody.json());
      expect(read.body, slug).not.toContain('capital');
      const page = await api(`/x/forms/${slug}`);
      expect(page.statusCode, slug).toBe(nobodyPage.statusCode);
      expect(page.body, slug).not.toContain('Unit 3');
      const check = await api(`/x/forms/api/${slug}/challenge`);
      expect(check.statusCode, slug).toBe(nobodyCheck.statusCode);
    }
  });

  it.skipIf(!available)('takes no answer to a quiz, and writes nothing', async () => {
    for (const slug of QUIZ_SLUGS) {
      const sent = await send(slug, { qcap: 'paris', qname: 'Aylin' });
      expect(sent.statusCode, `${slug}: ${sent.body}`).not.toBe(200);
      expect(sent.body, slug).not.toContain('"sent"');
    }
    expect(await h.rows(`SELECT * FROM ${answersTable}`)).toEqual([]);
  });

  it.skipIf(!available)('keeps a quiz out of the catalogue: by slug, by key (a landing form block), as a draft, and in every list staff pick from', async () => {
    const installs = keepAddOnInstalls(h.meta, async (connectionId) => ((await snapshotsRepo(h.meta).latest(connectionId))?.schema as { tables: { id: string; name: string }[] } | undefined) ?? null);
    const catalog = createFormsCatalog({ meta: h.meta, installs: () => installs.fresh(), data: (connectionId) => h.manager.data(connectionId) });
    for (const [n, slug] of QUIZ_SLUGS.entries()) {
      expect(await catalog.find(slug), slug).toEqual({ state: 'unavailable' });
      expect(await catalog.byKey('forms', String(n + 1)), slug).toEqual({ state: 'unavailable' });
      expect(await catalog.draft(slug), slug).toBeNull();
    }
    expect((await catalog.find('ask')).state).toBe('live');
    expect(await catalog.draft('ask')).not.toBeNull();
    expect((await catalog.liveSlugs()).map((one) => one.slug)).toEqual(['ask']);
    expect((await catalog.liveForms()).map((one) => one.slug)).toEqual(['ask']);
  });
});
