// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `GET /apps/:key/landing-pages` (from 0.3.91): an install's own Landing
 * pages, every state, for the app's staff (`landing/install-pages.ts`).
 *
 * Read by anybody who may open THAT install's staff screens
 * (`app:<address>:staff`), as the app's rules are (`GET /apps/:key/rules`):
 * the install first, then that install's grant, so one install's grant opens
 * no other's and somebody with none learns nothing of the app. The pages are
 * read as the system: each page's add-on, key, name, address, state,
 * language and times, never its content; never past a row limit (a reader
 * held to some pages, or a private or read-logged pages table, is told of
 * none). Where the dashboard opens each is answered only to a reader who
 * could open it there.
 *
 * The install is named as on every route of an app: `X-Adminium-Install`
 * (a side sends its `installId`), an address `<key>~<slug>`, or
 * `?connectionId=`; several and none named is `409 APP_INSTALL_AMBIGUOUS`.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import type { AddOnInstalls } from '../../apps/table-ref.js';
import { auditExempt } from '../../audit/coverage.js';
import type { DataHandle } from '../../connections/manager.js';
import { requestReadsWhole } from '../../crud/row-reach-request.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../errors.js';
import { grantKeyOf, installsOf, resolveInstall, selectorOf, splitInstallKey, type InstallSelector } from '../../installs/resolve.js';
import { installLandingPages } from '../../landing/install-pages.js';
import { doorKey } from '../people-accounts/door.js';

export interface InstallPagesRouteDeps {
  meta: MetaDb;
  installs: () => Promise<AddOnInstalls>;
  data: (connectionId: string) => Promise<Pick<DataHandle, 'db'>>;
}

const params = z.object({ key: doorKey });
const query = z.object({ connectionId: z.string().min(1).max(64).optional() });

export const installPagesReply = z.object({
  data: z.object({
    /** The install the pages are of. */
    installId: z.string(),
    /** The landing pages add-ons attached to it and switched on there, on its database. */
    addOns: z.array(
      z.object({
        key: z.string(),
        /** Its address in the dashboard: its key, `<key>~<slug>` for a later copy. */
        address: z.string(),
        name: z.string(),
        /** The editor's list of pages in the dashboard (`/add-ons/<address>/<page ref>`); null when this reader cannot open it. */
        href: z.string().nullable(),
      }),
    ),
    pages: z.array(
      z.object({
        addOn: z.string(),
        key: z.string(),
        /** Staff's own name for the page. */
        title: z.string(),
        /** Its address (slug), as stored. */
        address: z.string().nullable(),
        /** As stored: `draft`, `live` or `off`. */
        state: z.string(),
        language: z.string().nullable(),
        /** Milliseconds since the epoch. */
        updatedAt: z.number().nullable(),
        publishedAt: z.number().nullable(),
        /** The editor on this page in the dashboard (`/add-ons/<address>/<page ref>/page/<key>`); null when this reader cannot open it. */
        href: z.string().nullable(),
      }),
    ),
  }),
});

export function registerInstallPages(app: FastifyInstance, deps: InstallPagesRouteDeps): void {
  const manifests = installsOf(deps.meta);

  app.withTypeProvider<ZodTypeProvider>().get(
    '/apps/:key/landing-pages',
    {
      onRequest: app.requireAuth,
      config: { audience: 'staff', audit: auditExempt('reading an install\'s landing pages changes nothing') },
      schema: {
        tags: ['landing'],
        summary: 'An install\'s own landing pages, every state',
        description:
          'Every page of each landing pages add-on attached to this install of the app, on its database: add-on, key, name, address, state (draft, live, off), language and times, never its content; and where the dashboard opens each, for a reader who can. For whoever may open the install\'s staff screens. From 0.3.91.',
        params,
        querystring: query,
        response: { 200: installPagesReply },
      },
    },
    async (request) => {
      const { key: param } = request.params;
      const { key } = splitInstallKey(param);
      const refuse = () => new ForbiddenError('This account cannot open this app’s staff screens.', 'FORBIDDEN', { reason: 'NO_STAFF_ACCESS', appKey: key });
      const may = async (grantKey: string) => typeof request.can === 'function' && (await request.can(`app:${grantKey}:staff`));
      const selector: InstallSelector = selectorOf(request, param);
      let found;
      try {
        found = await resolveInstall(manifests, key, selector, { kind: 'app', reaches: (one) => may(grantKeyOf(one.row)), unreached: refuse });
      } catch (error) {
        if (error instanceof ConflictError || (await may(key))) throw error;
        throw refuse();
      }
      if (found === null) {
        if (!(await may(key))) throw refuse();
        throw new NotFoundError(`"${key}" is not installed.`);
      }
      if (!(await may(grantKeyOf(found.row)))) throw refuse();
      if (found.row.status !== 'installed') throw new NotFoundError(`"${key}" is not installed.`);
      // A screens-only person is sent away from the dashboard: no link into it is theirs.
      const set = request.apiKeyPrincipal == null && app.hasDecorator('rbac') ? await app.rbac.resolve(request) : null;
      const listed = await installLandingPages(
        {
          meta: deps.meta,
          installs: await deps.installs(),
          data: deps.data,
          can: async (permission) => typeof request.can === 'function' && (await request.can(permission)),
          dashboard: request.apiKeyPrincipal == null && (set === null || set.screensOnly === null),
          readsWhole: (connectionId, table) => requestReadsWhole(deps.meta, request, connectionId, table),
        },
        { appKey: key, installId: found.row.id, connectionId: found.row.connectionId },
      );
      return { data: { installId: found.row.id, ...listed } };
    },
  );
}
