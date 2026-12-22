// SPDX-License-Identifier: MIT
/**
 * What a forms add-on's builder asks the engine about its forms, for staff.
 *
 *   GET /forms/mail     whether mail a stranger causes (a sign-up's
 *                       confirmation, staff notices by e-mail) can go now, and
 *                       why not: no public address set, or no mail server
 *   GET /forms/status   everything the builder's blocked cards and its Share
 *                       tab say: the mail answer above, whether strangers can
 *                       reach the pages, whether the privacy notice is set,
 *                       the public address, the listed websites, and the
 *                       roles a form may tell; and the apps that ask health
 *                       questions through the add-on, with how long each keeps
 *                       the answers
 *
 * `/forms/mail` is read by anyone signed in: it says nothing but which of two
 * settings is missing, so the builder can say why no mail goes (the answer is
 * kept).
 *
 * `/forms/status` is read by a signed-in person (never an API key) who may
 * read the forms of an installed forms add-on: the people the builder is for,
 * a marketer among them, who hold neither the privacy action nor the roles
 * action. Every value is one any visitor of a form already meets (the
 * address, the websites a form shows on, whether it can be reached at all) or
 * a setting's name (a role's): no address of a person, no member of a role,
 * nobody who added a website. Everyone else is refused (403).
 */
import { rolesRepo, userPrefsRepo, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import type { AddOnInstalls } from '../../apps/table-ref.js';
import type { SnapshotView } from '../../crud/identifiers.js';
import { loadSnapshotView } from '../../data-io/snapshot-view.js';
import { storedPublicOrigin } from '../../email/door-reach.js';
import { ForbiddenError } from '../../errors.js';
import { formsAddOnsOn, storedFormsAddOns } from '../../forms/installed.js';
import { formsMailBlocked } from '../../forms/mail.js';
import { formsReach, proxyUncheckedOf, type FormsReachFacts } from '../../forms/reach.js';
import { REACHABILITY_STATES } from '../../payments/reachability.js';
import { readWebsites } from '../../forms/websites.js';
import { healthOf } from '../../health/word.js';
import { roleNamesFor } from '../../i18n/label-for.js';
import { privacyNoticeReady } from '../../privacy/business.js';

export interface FormsStaffDeps {
  meta: MetaDb;
  secret: string;
  /** The facts the reach answer reads (the forms door's own); absent, the status read is not served. */
  reach?: FormsReachFacts | undefined;
  /** The add-ons installed here; absent, no app is said to ask health questions. */
  installs?: (() => Promise<AddOnInstalls>) | undefined;
}

const mailAnswer = z.object({
  /** Whether a confirmation and a staff e-mail go now. */
  sends: z.boolean(),
  /** Why not: no public address (`system.publicOrigin`), or no mail server; null when they go. */
  blocked: z.enum(['no-public-origin', 'no-mail-server']).nullable(),
});

export const formsMailReply = z.object({ data: mailAnswer });

/** What a door's settings page shows of the server (the forms builder's, a chat's): one read, for both. */
export const doorStatusData = z.object({
  mail: mailAnswer,
  /** "Can visitors reach your public pages?": the forms door's own answer for this request, as `/privacy/reach` gives it. */
  reach: z.object({
    state: z.enum(REACHABILITY_STATES),
    /** True when this request cannot tell whether strangers come through a proxy, as `/privacy/reach` gives it. */
    proxyUnchecked: z.boolean(),
  }),
  /** Whether the privacy notice is set (the business's name and the notice's address): a form is not served until it is. */
  notice: z.boolean(),
  /** This server's public address (`system.publicOrigin`): a form's link is `<publicOrigin>/x/forms/<slug>`; null while unset. */
  publicOrigin: z.string().nullable(),
  /** The websites a form may be shown on in a frame ("Your websites"), as origins. */
  websites: z.array(z.string()),
  /** Every role, by its name in the reader's language: whom a form may tell. No member of any. */
  roles: z.array(z.object({ id: z.string(), name: z.string() })),
});

/** An app that asks its people health questions, for the builder of a health form: what its rules say, and nothing of any answer. */
const healthApp = z.object({
  app: z.string(),
  name: z.string(),
  /** Days the answers outlive the last thing that held them, and months they are kept with nothing said again. */
  days: z.number(),
  months: z.number(),
});

export const formsStatusReply = z.object({ data: doorStatusData.extend({ health: z.array(healthApp) }) });

/**
 * Everything a door's settings page shows of the server, for the person
 * behind `request`: the mail answer, the reach answer as this request meets
 * it, the notice, the address, the websites, and the roles by their names in
 * the reader's language. The forms status and the chat status both read it,
 * so the two pages never disagree.
 */
export async function readDoorStatus(meta: MetaDb, secret: string, reach: FormsReachFacts, request: FastifyRequest): Promise<z.infer<typeof doorStatusData>> {
  const [blocked, answer, notice, publicOrigin, websites, roles] = await Promise.all([
    formsMailBlocked(meta, secret),
    formsReach(meta, reach, request),
    privacyNoticeReady(meta),
    storedPublicOrigin(meta),
    readWebsites(meta),
    rolesRepo(meta).list(),
  ]);
  const locale = request.user === null ? undefined : (await userPrefsRepo(meta).resolve(request.user.id)).locale;
  const roleNames = locale === undefined ? null : await roleNamesFor(meta, roles, locale);
  return {
    mail: { sends: blocked === null, blocked },
    reach: { state: answer.state, proxyUnchecked: proxyUncheckedOf(reach, request) },
    notice,
    publicOrigin,
    websites: websites.map((website) => website.origin),
    roles: roles.map((role) => ({ id: role.id, name: roleNames?.get(role.id) ?? role.name })),
  };
}

export function formsStaffRoutes(deps: FormsStaffDeps): FastifyPluginAsyncZod {
  const { meta } = deps;

  /** The databases where this person may read the forms of an installed forms add-on. */
  async function formsRead(can: (permission: string) => Promise<boolean>): Promise<SnapshotView[]> {
    const views: SnapshotView[] = [];
    const stored = (await storedFormsAddOns(meta)).filter((addOn) => addOn.status === 'installed');
    for (const connectionId of new Set(stored.map((addOn) => addOn.connectionId))) {
      const view = await loadSnapshotView(meta, connectionId, { forOthers: true }).catch(() => null);
      if (view === null) continue;
      for (const addOn of await formsAddOnsOn(meta, connectionId, view, stored)) {
        if (addOn.forms === null || !(await can(`table:${connectionId}:${addOn.forms.id}:read`))) continue;
        views.push(view);
        break;
      }
    }
    return views;
  }

  /** The apps on those databases that ask health questions now, each once. */
  async function healthApps(views: readonly SnapshotView[]): Promise<z.infer<typeof healthApp>[]> {
    if (deps.installs === undefined || views.length === 0) return [];
    const installs = await deps.installs();
    const out = new Map<string, z.infer<typeof healthApp>>();
    for (const { connectionId } of views) {
      // The special tables with their marks: the view for others has none of them.
      const view = await loadSnapshotView(meta, connectionId);
      const apps = await meta.db.selectFrom('adminium_manifests').select('manifestKey').where('kind', '=', 'app').where('connectionId', '=', connectionId).where('status', '=', 'installed').execute();
      for (const { manifestKey } of apps) {
        const found = await healthOf(meta, installs, view, manifestKey);
        if (found.state === 'here' && found.setup.asks) out.set(manifestKey, { app: manifestKey, name: found.setup.name, days: found.setup.word.kept.days, months: found.setup.word.kept.months });
      }
    }
    return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  return async (app) => {
    app.get('/forms/mail', { preHandler: [app.requireAuth], schema: { response: { 200: formsMailReply } } }, async () => {
      const blocked = await formsMailBlocked(deps.meta, deps.secret);
      return { data: { sends: blocked === null, blocked } };
    });

    const reach = deps.reach;
    if (reach === undefined) return;

    app.get(
      '/forms/status',
      {
        preHandler: [app.requireAuth],
        schema: {
          tags: ['forms'],
          summary: 'What a forms builder shows about its forms',
          description:
            'Whether mail a stranger causes goes, whether strangers can reach the pages, whether the privacy notice is set, the public address, the listed websites, the roles a form may tell, and the apps that ask health questions with how long they keep the answers. For a signed-in person who may read the forms of an installed forms add-on.',
          response: { 200: formsStatusReply },
        },
      },
      async (request) => {
        // A signed-in person only (the session is what `requireAuth` asks for), and one the add-on lets read its forms.
        const views = await formsRead((permission) => request.can(permission));
        if (views.length === 0) {
          throw new ForbiddenError('Only someone who may read a forms add-on’s forms reads its status.', 'FORBIDDEN', { reason: 'forms-read' });
        }
        return { data: { ...(await readDoorStatus(meta, deps.secret, reach, request)), health: await healthApps(views) } };
      },
    );
  };
}
