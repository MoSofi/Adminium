// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Adminium Studio end to end: this server's forwarder against Studio's OWN service, from a checkout
 * of adminium.app (`STUDIO_APP_DIR`, else `~/Work/lanes/w9-app`), run as a child process with fake
 * providers (`fixtures/studio-server/serve.mjs`). What the fake Studio of `ai-studio.test.ts` cannot
 * prove is proved here against the real presets: that this server tells Studio its apps and add-ons
 * the way Studio reads them (so presets that keep their results in Media are offered), and that each
 * result kind a preset makes (texts, numbers, lists, pictures, new rows) comes through as a page needs
 * it: a picture as the person's own file, a new row with its table as this database names it and the
 * picture it takes by that file's id.
 *
 * Skipped, with the reason, where the checkout is absent (CI): Studio's service is closed code.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { appTablesRepo, filesRepo, manifestsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, world, type World } from './row-limit-world.js';

const STUDIO_APP = process.env['STUDIO_APP_DIR'] ?? join(homedir(), 'Work/lanes/w9-app');
const HAS_STUDIO = existsSync(join(STUDIO_APP, 'src/lib/studio/service.ts')) && existsSync(join(STUDIO_APP, 'test/fake-docker.ts'));
const SERVE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/studio-server/serve.mjs');
const NO_STUDIO = `no adminium.app checkout with Studio at ${STUDIO_APP} (set STUDIO_APP_DIR)`;

type Reply = { statusCode: number; body: string };
type Result = { field: string; kind: string; value?: unknown; fileId?: string; bytes?: unknown };
type NewRow = { ref: string; table: string; values: Record<string, unknown>; links?: Record<string, string>; files?: Record<string, string> };

/** Studio's service, started and listening: its address and the install's key. */
async function startStudio(): Promise<{ child: ChildProcess; url: string; token: string }> {
  const child = spawn(process.execPath, [SERVE, STUDIO_APP], { stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '';
  child.stderr!.on('data', (chunk: Buffer) => {
    err += chunk.toString('utf8');
  });
  const line = await new Promise<string>((resolve, reject) => {
    let out = '';
    const timer = setTimeout(() => reject(new Error(`Studio did not start in 60 s: ${err}`)), 60_000);
    child.stdout!.on('data', (chunk: Buffer) => {
      out += chunk.toString('utf8');
      const end = out.indexOf('\n');
      if (end >= 0) {
        clearTimeout(timer);
        resolve(out.slice(0, end));
      }
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Studio stopped (${String(code)}): ${err}`));
    });
  });
  const { url, token } = JSON.parse(line) as { url: string; token: string };
  return { child, url, token };
}

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available || !HAS_STUDIO)(`Adminium Studio end to end [${dialect}]${HAS_STUDIO ? '' : ` (${NO_STUDIO})`}`, () => {
    let studio: { child: ChildProcess; url: string; token: string };
    let w: World;
    const call = async (method: 'GET' | 'POST', url: string, payload?: unknown): Promise<Reply> =>
      (await w.app.inject({ method, url: `/api/v1/${url}`, headers: { cookie: w.owner.cookie }, ...(payload === undefined ? {} : { payload: payload as never }) })) as unknown as Reply;
    const run = async (body: Record<string, unknown>): Promise<Result[]> => {
      const res = await call('POST', 'ai/studio/runs', body);
      expect(res.statusCode, res.body).toBe(200);
      const answer = JSON.parse(res.body) as { state: string; results: Result[] };
      expect(answer.state).toBe('done');
      // No picture's bytes reach the page: each is a file of the person's.
      expect(res.body).not.toContain('"bytes"');
      return answer.results;
    };
    const rowsOf = (results: Result[], field: string): NewRow[] => results.find((one) => one.field === field && one.kind === 'rows')!.value as NewRow[];

    beforeAll(async () => {
      studio = await startStudio();
      w = await world(dialect, { env: { ADMINIUM_STUDIO_URL: studio.url, ADMINIUM_STUDIO_KEY: studio.token } });
      const manifests = manifestsRepo(w.meta, { encrypt: (value) => value, decrypt: (value) => value });
      // Learning Platform, whose tables are kept under its prefix here, and the Media add-on (prefixed: `media_media`).
      const lp = await manifests.install({ manifestKey: 'learning-platform', version: '0.3.0', kind: 'app', source: 'file', document: {}, status: 'installed' });
      const media = await manifests.install({ manifestKey: 'media', version: '0.1.0', kind: 'add-on', source: 'file', document: {}, status: 'installed' });
      const records = appTablesRepo(w.meta);
      const table = (appKey: string, manifestId: string, ref: string, tableName: string, prefix: string | null) =>
        records.record({ appKey, manifestId, connectionId: w.connectionId, ref, tableName, owned: true, state: 'created', prefix });
      await table('learning-platform', lp.row.id, 'courses', 'learning_platform_courses', 'learning_platform_');
      await table('learning-platform', lp.row.id, 'modules', 'learning_platform_modules', 'learning_platform_');
      // Its lessons are this database's `deals`: a real table, so a lesson can be run on a record.
      await table('learning-platform', lp.row.id, 'lessons', 'deals', null);
      await table('media', media.row.id, 'media', 'media_media', 'media_');
    }, 180_000);

    afterAll(async () => {
      await w?.close();
      studio?.child.kill();
    });

    it('is offered the presets of its apps and of its add-ons: Media’s ones too', async () => {
      const res = await call('GET', 'ai/studio/presets');
      expect(res.statusCode, res.body).toBe(200);
      const ids = (JSON.parse(res.body) as { presets: { id: string }[] }).presets.map((preset) => preset.id);
      expect(ids).toEqual(expect.arrayContaining(['learning-platform/course-outline', 'learning-platform/lesson', 'any/social-post', 'any/banner']));
    });

    it('a social post: the picture kept as the person’s file, the post and its hashtags, and a Media item that takes the picture by its file id', async () => {
      const results = await run({ preset: 'any/social-post', inputs: { about: 'Our new stoneware mug', network: 'Instagram' }, connectionId: w.connectionId });
      const picture = results.find((one) => one.kind === 'picture')!;
      expect(picture.fileId).toEqual(expect.any(String));
      const file = (await filesRepo(w.meta).findById(picture.fileId!))!;
      expect(file.uploadedBy).not.toBeNull();
      expect(file.attachedAt).toBeNull();
      expect(file.made).toMatchObject({ by: 'ai', service: 'adminium-studio', preset: 'any/social-post' });
      expect(results.find((one) => one.field === 'post')).toMatchObject({ kind: 'text', value: expect.any(String) });
      expect(results.find((one) => one.field === 'hashtags')).toMatchObject({ kind: 'list', value: expect.any(Array) });
      const [item] = rowsOf(results, 'media');
      expect(item).toMatchObject({ ref: 'post', table: 'media_media', values: { kind: 'picture', made_with_ai: true, source: 'any/social-post' }, files: { file: picture.fileId } });
    });

    it('a banner: two pictures, each Media item taking its own', async () => {
      const results = await run({ preset: 'any/banner', inputs: { about: 'Winter sale, 20% off mugs' }, connectionId: w.connectionId });
      const pictures = results.filter((one) => one.kind === 'picture').map((one) => one.fileId);
      expect(pictures).toHaveLength(2);
      expect(new Set(pictures).size).toBe(2);
      const items = rowsOf(results, 'media');
      expect(items.map((row) => row.table)).toEqual(['media_media', 'media_media']);
      expect(items.map((row) => row.files?.file).sort()).toEqual([...pictures].sort());
    });

    it('a course from a topic: new rows in order, each table as this database names it, links as Studio said them', async () => {
      const results = await run({ preset: 'learning-platform/course-outline', inputs: { topic: 'Throwing a mug on the wheel', weeks: '2', per_week: '1' }, connectionId: w.connectionId });
      const rows = rowsOf(results, 'course');
      expect(rows[0]).toMatchObject({ ref: 'course', table: 'learning_platform_courses', values: { state: 'draft' } });
      const modules = rows.filter((row) => row.table === 'learning_platform_modules');
      const lessons = rows.filter((row) => row.table === 'deals');
      expect(modules.length).toBeGreaterThan(0);
      expect(lessons.length).toBeGreaterThan(0);
      expect(modules.every((row) => row.links?.course_id === 'course')).toBe(true);
      expect(lessons.every((row) => row.links?.course_id === 'course' && modules.some((m) => m.ref === row.links?.module_id))).toBe(true);
      // Every row's table is one the database has, or one its app names under its prefix: none is a short name left over.
      expect(rows.map((row) => row.table)).not.toContain('courses');
    });

    it('a lesson on its record: the record found under the app’s own name for its table, a number passed through', async () => {
      const results = await run({ preset: 'learning-platform/lesson', inputs: { notes: 'Centre the clay first.' }, record: { connectionId: w.connectionId, table: 'deals', id: 1 } });
      expect(results.find((one) => one.field === 'minutes')).toEqual({ field: 'minutes', kind: 'number', value: expect.any(Number) });
      expect(results.find((one) => one.field === 'body')).toMatchObject({ kind: 'text', value: expect.any(String) });
    });
  });
}
