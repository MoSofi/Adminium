// SPDX-License-Identifier: MIT
/**
 * GET /offline/files?for=<folder> — what the worker of one folder may keep on
 * this phone, for the person signed in (`offline/worker.ts` asks it, each
 * time a page opens with a signal).
 *
 * `for` is the worker's own folder: `/add-ons/`, a staff side's mount
 * (`/apps/tours/staff/`, `/apps/tours/harbour/staff/`), or `/` on a domain
 * mapped to one. The answer names the pages that open, the page to open them
 * with, and every file with its hash: only of pages this person may open now.
 *
 * Nothing to keep is an answer, not a refusal: `opens` is empty, and `why`
 * says which it is. The worker then empties itself and leaves:
 *   `off`       the switch (`offline.pages`);
 *   `not-kept`  a sign-in that is not kept on this device, or an API key;
 *   `too-big`   the app's build is larger than a phone is asked to hold;
 *   `nothing`   no page here says `offline`, or none this person may open.
 */
import { join } from 'node:path';

import { createServerI18n } from '@adminium/i18n/server';
import { addOnManifestSchema } from '@adminium/manifest';
import { manifestsRepo, sessionsRepo, userPrefsRepo, type MetaDb } from '@adminium/meta';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { appsSwitchedOn, mayOpenAddOnPage, pageFileType, pageFolderOf, pagesAreGated, pagesOnDashboard } from '../../add-ons/page-gate.js';
import type { AddOnStore } from '../../add-ons/store.js';
import { UnauthorizedError } from '../../errors.js';
import { bcp47 } from '../../i18n/bcp47.js';
import { loadOverrideMap } from '../../i18n/server-i18n.js';
import { installReachOf } from '../../installs/reach.js';
import { addressOfFile, filesOfBuild, filesOfSide, hashOfFile, offlineBuildOf, pinnedAddress, versionOf, type OfflineFile } from '../../offline/files.js';
import { forgetKeeper, nameKeeper } from '../../offline/owner.js';
import { rightsOf } from '../../offline/rights.js';
import { mayKeep, offlinePagesOn, sessionLeft } from '../../offline/switch.js';
import { addressKey } from '../../surfaces/settings.js';

/** The folder of the add-ons' own pages. */
export const ADD_ONS_FOLDER = '/add-ons/';

const offlineFilesReply = z.object({
  data: z.object({
    /** The list's name: the same files, the same name. */
    version: z.string(),
    /** The addresses that open without a signal, each with what lies below it. Empty: the worker leaves. */
    opens: z.array(z.string()),
    why: z.enum(['off', 'not-kept', 'too-big', 'nothing']).optional(),
    /** The address whose answer opens them. */
    shell: z.string().nullable(),
    files: z.array(z.object({ url: z.string(), sha256: z.string() })),
    /** Whose list this is. */
    person: z.string(),
    /** How long their sign-in could still stand, in milliseconds. */
    left: z.number(),
    /** What they may read, as a hash: another one, and the rows kept on the phone are asked again. */
    rights: z.string().optional(),
    /** For an app's folder: what a page of it that needs a connection says without one. */
    words: z.object({ lang: z.string(), dir: z.enum(['ltr', 'rtl']), title: z.string(), body: z.string(), open: z.string() }).optional(),
  }),
});
type OfflineFiles = z.infer<typeof offlineFilesReply>['data'];

export interface OfflineRoutesDeps {
  meta: MetaDb;
  store: AddOnStore;
  now?: () => number;
}

export function offlineRoutes(deps: OfflineRoutesDeps): FastifyPluginAsyncZod {
  const now = deps.now ?? Date.now;
  // No credential is read here, so none is opened.
  const installs = manifestsRepo(deps.meta, { encrypt: (value) => value, decrypt: (value) => value });
  return async (app) => {
    app.get(
      '/offline/files',
      {
        preHandler: [app.requireAuth],
        schema: { querystring: z.object({ for: z.string().min(1).max(300) }), response: { 200: offlineFilesReply } },
      },
      async (request, reply) => {
        void reply.header('cache-control', 'no-store');
        const person = request.user?.id ?? '';
        const none = (why: NonNullable<OfflineFiles['why']>): { data: OfflineFiles } => ({ data: { version: '', opens: [], why, shell: null, files: [], person, left: 0 } });
        const off = !(await offlinePagesOn(deps.meta));
        if (off || !mayKeep(request)) {
          // A key says nothing of the person signed in beside it.
          if (request.apiKey === null) forgetKeeper(reply, request);
          return none(off ? 'off' : 'not-kept');
        }
        const locale = (await userPrefsRepo(deps.meta).resolve(person)).locale;
        const spaRoot = request.server.hasDecorator('spaRoot') ? request.server.spaRoot : null;
        const build = await offlineBuildOf(spaRoot);
        const left = sessionLeft(request.session, now());
        // Asking for anything reads the person's rights once for this request.
        if (typeof request.can === 'function') await request.can('app:none:staff');
        const rights = request.rbacResolution == null ? undefined : rightsOf(request.rbacResolution);
        const answered = async (list: { opens: string[]; shell: string; files: OfflineFile[]; words?: OfflineFiles['words'] }): Promise<{ data: OfflineFiles }> => {
          // Read once more, last of all: a sign-out answered while this list was made has taken the name back, and it stays taken.
          const session = request.session === null ? null : await sessionsRepo(deps.meta).findById(request.session.id);
          if (session === null || session.revokedAt !== null || session.expiresAt <= now()) {
            forgetKeeper(reply, request);
            throw new UnauthorizedError('UNAUTHENTICATED');
          }
          nameKeeper(reply, request, person, left);
          return { data: { version: versionOf(list), person, left, ...(rights === undefined ? {} : { rights }), ...list } };
        };

        if (request.query.for === ADD_ONS_FOLDER) {
          // The dashboard is what draws them: a server without one, or with a build that lists nothing, keeps nothing.
          if (spaRoot === null || build === null || build.page.files.length === 0) return none('nothing');
          const opens: string[] = [];
          const files: OfflineFile[] = [];
          const reaches = installReachOf(deps.meta, request);
          const appsOn = await appsSwitchedOn(deps.meta);
          const seen = new Set<string>();
          for (const copy of await installs.list('add-on')) {
            const parsed = addOnManifestSchema.safeParse(copy.document);
            if (!parsed.success || !pagesAreGated(parsed.data) || copy.row.status !== 'installed') continue;
            const manifest = parsed.data;
            const key = manifest.key;
            const kept = (manifest.addOn.pages ?? []).filter((page) => page.offline !== undefined);
            if (kept.length === 0 || !pagesOnDashboard(copy.attachments, appsOn) || !(await reaches(copy))) continue;
            if ((await request.server.packageReviews?.held('add-on', key, copy.row.version)) != null) continue;
            const pins = await deps.store.pinnedFiles(key, copy.row.version).catch(() => ({}) as Readonly<Record<string, string>>);
            for (const page of kept) {
              const code = pins[page.client];
              if (code === undefined || (typeof request.can === 'function' && !(await mayOpenAddOnPage((permission) => request.can(permission), manifest, page.ref)))) continue;
              opens.push(`${ADD_ONS_FOLDER}${addressKey(key, copy.row.instanceSlug)}/${page.ref}`);
              // Its code and the files beside it are the package's: two copies share them.
              const at = `/api/v1/add-ons/${key}/pages/${page.ref}`;
              if (seen.has(at)) continue;
              seen.add(at);
              files.push({ url: pinnedAddress(`${at}/bundle`, code), sha256: code });
              const folder = pageFolderOf(page.client);
              for (const [name, sha256] of Object.entries(pins)) {
                if (name.startsWith(folder) && pageFileType(name) !== undefined) files.push({ url: `${at}/files/${addressOfFile(name.slice(folder.length))}`, sha256 });
              }
            }
          }
          if (opens.length === 0) return none('nothing');
          const index = await hashOfFile(join(spaRoot, 'index.html'));
          const own = await filesOfBuild(spaRoot, build.page, bcp47(locale));
          if (index === null || own === null) return none('nothing');
          return answered({ opens: opens.sort(), shell: '/index.html', files: [{ url: '/index.html', sha256: index.sha256 }, ...own, ...files] });
        }

        const side = request.server.hasDecorator('offlineSideAt') ? await request.server.offlineSideAt(request, request.query.for) : null;
        if (side === null || side.off || (typeof request.can === 'function' && !(await request.can(`app:${side.address}:staff`)))) return none('nothing');
        const index = await hashOfFile(join(side.surface.root, 'index.html'));
        const own = await filesOfSide(side.surface.root, side.surface.prefix);
        if (own === null) return none('too-big');
        const kit = spaRoot === null || build === null ? [] : ((await filesOfBuild(spaRoot, build.kit, bcp47(locale))) ?? []);
        if (index === null) return none('nothing');
        const i18n = await createServerI18n({ locale: locale as never, overrides: await loadOverrideMap(deps.meta, locale) });
        return answered({
          opens: side.word.routes.map((route) => `${side.base}${route.slice(1)}`),
          shell: side.base,
          files: [{ url: side.base, sha256: index.sha256 }, ...own, ...kit],
          words: {
            lang: bcp47(locale),
            dir: locale.startsWith('ar') ? 'rtl' : 'ltr',
            title: i18n.t('studio:surfacePages.offline.title', { defaultValue: 'This page needs a connection' }),
            body: i18n.t('studio:surfacePages.offline.body', { defaultValue: 'There is no signal just now. What was kept on this phone opens without one.' }),
            open: i18n.t('studio:surfacePages.offline.open', { defaultValue: 'Open what was kept' }),
          },
        });
      },
    );
  };
}
