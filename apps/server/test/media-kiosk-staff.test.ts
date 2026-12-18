// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A signed media link made through a staff-bound key (a kiosk's). The gate
 * lets a kiosk key's request through only beside the sign-in of a staff
 * member holding the key's role, from the screen's own page; a film link the
 * screen was given is asked the same on every piece it plays, so a link
 * copied off the tablet plays nowhere without that sign-in.
 *
 * Built like the kiosk case of `app-install-pipeline.test.ts`: an install,
 * then the whole server serving the app's sides and its public API.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { filesRepo, publicKeysRepo, rolesRepo, settingsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { composeServer } from '../src/compose.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { openPublishableKey } from '../src/public-api/keys.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS, writerFor } from './invoicing-install.helpers.js';
import { mp4 } from './media-files.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const fileRule = { file: { accept: ['mp4'], maxBytes: 1024 * 1024 } };

/** A waiting room whose screen plays the person standing at it their visit film, through the kiosk key. */
const manifest = {
  kind: 'app',
  manifestVersion: 1,
  key: 'kim',
  name: 'Clinic',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'A clinic.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['roles.secondFactor'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'patients', columns: [id, { ref: 'name', type: 'text', maxLength: 40 }, { ref: 'mobile', type: 'text', maxLength: 20 }, { ref: 'born_on', type: 'date' }] },
      { ref: 'films', columns: [id, { ref: 'patient_id', type: 'fk', references: 'patients' }, { ref: 'title', type: 'text', maxLength: 40 }, { ref: 'film', type: 'text', maxLength: 64, nullable: true, rules: fileRule }] },
    ],
  },
  roles: [{ key: 'kiosk', name: 'Kiosk', screensOnly: true, permissions: ['app:@:staff'] }],
  pages: [{ ref: 'kim-patients', template: 'page-crud', title: { key: 't', fallback: 'Patients' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'patients' } }],
  frontends: [
    { side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ],
  publicKeys: { kiosk: { requiresStaff: { role: 'kiosk' } } },
  publicAccess: [
    { table: 'patients', methods: ['GET'], select: ['name'] },
    { table: 'patients', key: 'kiosk', methods: ['GET'], select: ['name'], claim: { match: ['mobile', 'born_on'] }, sensitive: false, reason: 'the screen greets the person standing at it by name' },
    { table: 'films', key: 'kiosk', methods: ['GET'], select: ['id', 'title', 'film'], media: ['film'], claimedBy: { table: 'patients', column: 'patient_id' }, sensitive: false, reason: 'the screen plays the person their visit film' },
  ],
};

describe.each(LEGS)('a kiosk key’s media link — %s', (dialect, available) => {
  let h: Awaited<ReturnType<typeof installInvoicing>>;
  let app: Awaited<ReturnType<typeof composeServer>>['app'];
  let kioskToken: string;
  let tablet: string;
  const host = 'clinic.local';
  const page = { host, 'sec-fetch-site': 'same-origin' };

  const csrfOf = async (cookie: string) => {
    const res = await app.inject({ method: 'GET', url: '/apps/kim/staff/surface-config.json', headers: { cookie } });
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { csrfToken?: string }).csrfToken;
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest, undefined, { 'customer/index.html': '<!doctype html><html><body data-app="kim-customer"></body></html>' });
    const made = (h.reply as { publicAccess: { keys: Record<string, string> } }).publicAccess;
    kioskToken = openPublishableKey(dsnCryptoFromSecret(TEST_SECRET), (await publicKeysRepo(h.meta).findById(made.keys['kiosk']!))!.tokenEncrypted!);

    await settingsRepo(h.meta).set('publicApi.enabled', true);
    const runService = createRunService({ meta: h.meta });
    const composed = await composeServer({
      env: makeEnv({ ADMINIUM_PUBLIC_API_ORIGINS: 'self', HOST: '127.0.0.1', ADMINIUM_SECRET: TEST_SECRET, ADMINIUM_DATA_DIR: h.dataDir }),
      metaStore: { meta: h.meta, url: 'sqlite::memory:', engine: 'sqlite', source: 'embedded', close: async () => Promise.resolve() },
      manager: h.manager,
      runService,
      applyService: createApplyService({ meta: h.meta, runService }),
      allowed: null,
      logger: false,
      telemetry: false,
    });
    await composed.app.ready();
    await composed.jobs.worker.stop();
    composed.jobs.scheduler.stop();
    app = composed.app;

    const signIn = async (email: string, remoteAddress: string) => {
      const res = await app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress, payload: { email, password: ADMIN_PASSWORD } });
      expect(res.statusCode, res.body).toBe(200);
      return sessionCookie(res.headers['set-cookie']);
    };
    // The desk uploads the film; the tablet's person holds the kiosk role.
    const desk = await usersRepo(h.meta).create({ email: 'desk@clinic.dev', name: 'Desk', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(desk.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    const deskCookie = await signIn('desk@clinic.dev', '10.31.0.1');
    const up = await app.inject({ method: 'POST', url: `/api/v1/files?filename=welcome.mp4&connectionId=${h.connectionId}`, headers: { cookie: deskCookie, 'content-type': 'video/mp4' }, payload: mp4(20, 5) });
    expect(up.statusCode, up.body).toBe(201);
    const file = (up.json() as { data: { id: string } }).data.id;
    await h.rows(`insert into ${h.real('patients')} (name, mobile, born_on) values ('Ada', '07700900001', '1980-01-01')`);
    await h.rows(`insert into ${h.real('films')} (patient_id, title, film) values (1, 'Your visit', '${file}')`);
    const writer = await writerFor(h);
    await filesRepo(h.meta).attach(file, { connectionId: h.connectionId, table: writer.targetOf('films').table.id, pk: { id: 1 }, label: '1' });
    const user = await usersRepo(h.meta).create({ email: 'tablet@clinic.dev', name: 'Tablet', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug('kim-kiosk'))!.id);
    tablet = await signIn('tablet@clinic.dev', '10.31.0.2');
  }, 240_000);

  afterAll(async () => {
    if (!available) return;
    await app?.close();
    await h?.close();
  });

  it.skipIf(!available)('plays the screen’s film beside its staff sign-in only', async () => {
    const csrf = await csrfOf(tablet);
    const kiosk = (url: string, payload: unknown, session?: string) =>
      app.inject({
        method: 'POST',
        url: `/api/v1/public${url}`,
        headers: {
          authorization: `Bearer ${kioskToken}`,
          ...page,
          origin: `http://${host}`,
          cookie: tablet,
          ...(csrf === undefined ? {} : { 'x-adminium-csrf': csrf }),
          ...(session === undefined ? {} : { 'x-adminium-public-session': session }),
        },
        payload: payload as never,
      });
    // The person at the screen finds themselves; the screen asks for their film.
    const found = await kiosk('/claim', { match: { mobile: '07700900001', born_on: '1980-01-01' } });
    expect(found.statusCode, found.body).toBe(200);
    const session = (found.json() as { data: { session: string } }).data.session;
    const asked = await kiosk(`/media/${h.real('films')}_claimed/1/film`, {}, session);
    expect(asked.statusCode, asked.body).toBe(200);
    const path = (asked.json() as { data: { path: string } }).data.path;
    const play = (headers: Record<string, string>) => app.inject({ method: 'GET', url: `/api/v1${path}`, headers: { range: 'bytes=0-99', ...headers } });

    // Control: on the screen, beside its sign-in, the film plays.
    expect((await play({ ...page, cookie: tablet })).statusCode).toBe(206);

    // The link copied off the tablet: no sign-in beside it.
    const copied = await play({});
    expect(copied.statusCode, `the kiosk's film played with no staff sign-in (${String(copied.statusCode)})`).toBe(403);
    expect((copied.json() as { error: { code: string } }).error.code).toBe('PUBLIC_STAFF_REQUIRED');
    // Nor beside a sign-in, from another site's page.
    expect((await play({ host, 'sec-fetch-site': 'cross-site', cookie: tablet })).statusCode).toBe(403);
  });
});
