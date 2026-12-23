// SPDX-License-Identifier: MIT
/**
 * LEGAL TEXTS: the legal notice, the privacy notice, the terms and the
 * withdrawal information an app's customers read, written in Studio and
 * published as locked, numbered versions, per install, beside a set of the
 * server's own (see `legal/store.ts`).
 *
 *   GET  /legal                                  every scope this person may write: kinds × whose, version, identity
 *   GET  /legal/needs                            per install, the needed texts that are empty (one warning, one card)
 *   GET  /legal/server                           the server's set: published, drafts, next number
 *   PUT  /legal/server/drafts/:kind              write the server's draft of the legal notice or the privacy notice
 *   POST /legal/server/publish                   publish it as the server's next version; copied into every install that follows it
 *   GET  /legal/server/versions                  the server's versions, newest first
 *   GET  /legal/server/versions/:number          one of them, whole
 *   GET  /legal/apps/:key                        one install's set: published, drafts, whose, next number, identity, needs
 *   PUT  /legal/apps/:key/drafts/:kind           write the install's draft of one kind
 *   PUT  /legal/apps/:key/follow/:kind           "use this server's text" on or off (legal notice, privacy notice)
 *   POST /legal/apps/:key/publish                publish the install's drafts as its next version
 *   GET  /legal/apps/:key/versions               the install's versions, newest first
 *   GET  /legal/apps/:key/versions/:number       one of them, whole
 *   GET  /legal/apps/:key/identity               the business the install's customers read, and where it comes from
 *   PUT  /legal/apps/:key/identity               write it (an empty name clears it: the app's own settings speak again)
 *
 * `:key` is the app's key with a later install's slug (`shop~b`); the
 * install is picked first (`X-Adminium-Install`, the address, or
 * `?connectionId=`), and only then is the caller's grant asked OF THAT
 * INSTALL: `legal:<grantKey>:edit`, which an app's role carries as
 * `legal:@:edit`, so a shop's owner writes their own shop's texts and no
 * other's. The server's set is written under the privacy action
 * (`system:privacy:manage`), which no app role ever carries; it reaches every
 * install too. Somebody without the grant learns nothing of the install.
 * A signed-in person only: an API key writes no business's legal texts.
 *
 * Every write is audited (`legal.draft.update`, `legal.follow`,
 * `legal.publish` with the scope, install and number, `legal.identity.update`).
 */
import { LEGAL_KINDS, LEGAL_SERVER_SCOPE, SERVER_LEGAL_KINDS, isServerLegalKind, legalTextsRepo, type InstalledManifest, type LegalActor, type LegalIdentity, type LegalKind, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import { hasAddressForm } from '../../security/linear-text.js';

import { auditExempt, audited } from '../../audit/coverage.js';
import type { SourceDatabase } from '../../connections/manager.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { grantKeyOf, installsOf, resolveInstall, selectorOf, splitInstallKey } from '../../installs/resolve.js';
import { identityOf, sellsInEuOf, type IdentityDeps } from '../../legal/identity.js';
import { LEGAL_TEXT_MAX, kindsOf, legalInstallOf, missingKinds, publishInstall, publishServer, saveDraft, scopeOf, scopeState, setFollows, shownSet, type LegalInstall } from '../../legal/store.js';
import { getPrincipal } from '../../rbac/principal.js';
import { PERMISSIONS, appLegalPermission } from '../../rbac/permissions.js';

export interface LegalRoutesDeps {
  meta: MetaDb;
  /** An install's own database: its business and its EU switch are read from its settings. */
  dataFor?: ((connectionId: string) => Promise<Kysely<SourceDatabase>>) | undefined;
}

/** An app's key, with a later install's slug: `shop~b`. */
const appKey = z.string().regex(/^[a-z][a-z0-9-]{1,79}(~[a-z0-9][a-z0-9-]{0,39})?$/, 'an app key');
const kindParam = z.enum(LEGAL_KINDS);
const appParams = z.object({ key: appKey });
const appKindParams = z.object({ key: appKey, kind: kindParam });
const serverKindParams = z.object({ kind: kindParam });
const numberParam = z.coerce.number().int().min(1).max(1_000_000);
const appVersionParams = z.object({ key: appKey, number: numberParam });
const serverVersionParams = z.object({ number: numberParam });

/** A draft: its text, and the language it is written in (a language tag; null for none; left out, kept as it was). */
const draftBody = z.object({ body: z.string().max(LEGAL_TEXT_MAX), language: z.string().max(64).nullable().optional() }).strict();
const followBody = z.object({ follows: z.boolean() }).strict();
/** `expect`: the number the owner was shown ("Publish as version N"); another publish meanwhile answers 409. */
const publishBody = z.object({ expect: z.number().int().min(1).optional() }).strict().optional();

const line = (max: number) => z.string().trim().max(max);
const identityBody = z
  .object({
    name: line(200),
    address: line(500).optional(),
    email: z.union([z.literal(''), z.string().trim().max(254).refine(hasAddressForm, 'an e-mail address')]).optional(),
    phone: line(60).optional(),
    representative: line(200).optional(),
    vatId: line(40).optional(),
    register: line(200).optional(),
    profession: z
      .object({
        title: line(200).optional(),
        chamber: line(200).optional(),
        state: line(100).optional(),
        rulesUrl: z.union([z.literal(''), z.string().trim().max(500).regex(/^https:\/\/\S+$/, 'an https:// address')]).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

const identityShape = z.object({
  name: z.string().optional(),
  address: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  representative: z.string().optional(),
  vatId: z.string().optional(),
  register: z.string().optional(),
  profession: z.object({ title: z.string().optional(), chamber: z.string().optional(), state: z.string().optional(), rulesUrl: z.string().optional() }).optional(),
});

const kindState = z.object({
  kind: kindParam,
  published: z.string().nullable(),
  source: z.enum(['own', 'server']).nullable(),
  fromServerNumber: z.number().nullable(),
  publishedLanguage: z.string().nullable(),
  language: z.string().nullable(),
  draft: z.string().nullable(),
  changed: z.boolean(),
  followsServer: z.boolean(),
  server: z.object({ number: z.number(), body: z.string() }).nullable(),
});
const scopeReply = z.object({
  data: z.object({
    scope: z.string(),
    number: z.number().nullable(),
    publishedAt: z.number().nullable(),
    next: z.number(),
    kinds: z.array(kindState),
  }),
});
const identityReply = z.object({
  data: z.object({
    /** What the customers read now; null when nothing names the business. */
    identity: identityShape.nullable(),
    /** `studio`: written here; `app`: read from the app's own settings; null: none. */
    source: z.enum(['studio', 'app']).nullable(),
    /** What was written here, as it was written (null: nothing). */
    written: identityShape.nullable(),
  }),
});
const needsShape = z.object({
  scope: z.string(),
  key: z.string(),
  address: z.string(),
  name: z.string(),
  /** The newest version's number; null before the first. */
  number: z.number().nullable(),
  /** Whether the app sells to consumers in the EU, as its settings say; null: not known (the EU texts count as needed). */
  eu: z.boolean().nullable(),
  /** The needed kinds with no text. */
  missing: z.array(kindParam),
  /** Nothing names the business the customers deal with. */
  identityMissing: z.boolean(),
  /** Copying the texts an earlier version of the app kept failed last time it was tried (it is tried again on the next update). */
  importFailed: z.boolean(),
});
/** Copying the texts an earlier version of the app kept (`legal.import`): how it went; null when the app names none or it was never tried. */
const importShape = z
  .object({
    state: z.enum(['done', 'failed']),
    /** `published`: versions made; `drafts`: the install had versions of its own, so the texts became drafts; `nothing`: there was no text. */
    outcome: z.enum(['published', 'drafts', 'nothing']).nullable(),
    versions: z.number().int(),
    error: z.string().nullable(),
    triedAt: z.number(),
  })
  .nullable();
const installReply = z.object({
  data: scopeReply.shape.data.extend({
    key: z.string(),
    address: z.string(),
    name: z.string(),
    /** Whether the running version of the app reads these texts (its manifest carries `legal`). */
    reads: z.boolean(),
    identity: identityReply.shape.data,
    needs: needsShape.nullable(),
    import: importShape,
  }),
});
const versionsReply = z.object({
  data: z.object({
    versions: z.array(
      z.object({
        number: z.number(),
        cause: z.enum(['publish', 'server', 'follow', 'import']),
        publishedAt: z.number(),
        publishedByName: z.string().nullable(),
        kinds: z.array(z.object({ kind: kindParam, fromServerNumber: z.number().nullable() })),
      }),
    ),
  }),
});
const versionReply = z.object({
  data: z.object({
    number: z.number(),
    cause: z.enum(['publish', 'server', 'follow', 'import']),
    publishedAt: z.number(),
    publishedByName: z.string().nullable(),
    texts: z.array(z.object({ kind: kindParam, body: z.string(), fromServerNumber: z.number().nullable(), language: z.string().nullable() })),
  }),
});
const publishReply = z.object({
  data: z.object({
    number: z.number(),
    /** A server publish: the installs that took its new texts, each at its own next number. */
    copies: z.array(z.object({ scope: z.string(), number: z.number() })).optional(),
  }),
});
const draftReply = z.object({ data: z.object({ kind: kindParam, body: z.string().nullable(), followsServer: z.boolean(), language: z.string().nullable(), updatedAt: z.number() }) });
const followReply = z.object({ data: z.object({ kind: kindParam, follows: z.boolean(), number: z.number().nullable() }) });
const matrixReply = z.object({
  data: z.object({
    /** The server's set; absent for someone who may not write it. */
    server: z
      .object({
        number: z.number().nullable(),
        publishedAt: z.number().nullable(),
        kinds: z.array(z.object({ kind: kindParam, state: z.enum(['own', 'empty']), changed: z.boolean(), followedBy: z.array(z.string()) })),
      })
      .optional(),
    installs: z.array(
      z.object({
        scope: z.string(),
        key: z.string(),
        address: z.string(),
        name: z.string(),
        connectionId: z.string().nullable(),
        reads: z.boolean(),
        number: z.number().nullable(),
        publishedAt: z.number().nullable(),
        kinds: z.array(
          z.object({
            kind: kindParam,
            /** "Own, version N" / "Server's, version N" (N the install's number) / empty. */
            state: z.enum(['own', 'server', 'empty']),
            followsServer: z.boolean(),
            changed: z.boolean(),
            needed: z.boolean(),
          }),
        ),
        identityNamed: z.boolean(),
      }),
    ),
  }),
});
const needsReply = z.object({ data: z.object({ installs: z.array(needsShape) }) });

/** Undefined for an empty field: what is not written is not kept. */
function compact(body: z.infer<typeof identityBody>): LegalIdentity | null {
  const keep = (value: string | undefined) => (value === undefined || value === '' ? undefined : value);
  const profession = body.profession === undefined ? undefined : Object.fromEntries(Object.entries(body.profession).filter(([, value]) => keep(value) !== undefined));
  if (body.name === '') return null;
  const out: LegalIdentity = { name: body.name };
  for (const field of ['address', 'email', 'phone', 'representative', 'vatId', 'register'] as const) {
    const value = keep(body[field]);
    if (value !== undefined) out[field] = value;
  }
  if (profession !== undefined && Object.keys(profession).length > 0) out.profession = profession;
  return out;
}

export function legalRoutes(deps: LegalRoutesDeps): FastifyPluginAsyncZod {
  return async (app) => {
    const { meta } = deps;
    const manifests = installsOf(meta);
    const identityDeps: IdentityDeps = { meta, dataFor: deps.dataFor };
    const refuse = (key: string) => new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { reason: 'NO_LEGAL_ACCESS', appKey: key });

    function actorOf(request: FastifyRequest): LegalActor {
      if (request.apiKeyPrincipal != null) throw new ForbiddenError('Legal texts are written by a signed-in person, not an API key.', 'FORBIDDEN');
      const principal = getPrincipal(request);
      if (principal === null) throw new ForbiddenError('You do not have the required permission.', 'FORBIDDEN');
      return { id: principal.id, name: principal.label };
    }
    const mayServer = (request: FastifyRequest): Promise<boolean> => request.can(PERMISSIONS.privacyManage);
    const mayInstall = async (request: FastifyRequest, install: InstalledManifest): Promise<boolean> =>
      (await request.can(appLegalPermission(grantKeyOf(install.row)))) || (await request.can(PERMISSIONS.privacyManage));

    async function serverFor(request: FastifyRequest): Promise<LegalActor> {
      const actor = actorOf(request);
      if (!(await mayServer(request))) throw refuse(LEGAL_SERVER_SCOPE);
      return actor;
    }

    /** The install first, then the caller's grant of that install. */
    async function installFor(request: FastifyRequest, key: string): Promise<{ actor: LegalActor; install: LegalInstall }> {
      const actor = actorOf(request);
      let found: InstalledManifest | null;
      try {
        found = await resolveInstall(manifests, splitInstallKey(key).key, selectorOf(request, key), { kind: 'app', reaches: (one) => mayInstall(request, one), unreached: () => refuse(key) });
      } catch (error) {
        if (error instanceof ConflictError || error instanceof ForbiddenError) throw error;
        throw refuse(key);
      }
      if (found === null || found.row.status !== 'installed' || !(await mayInstall(request, found))) throw refuse(key);
      return { actor, install: legalInstallOf(found) };
    }

    async function identityView(install: LegalInstall) {
      const source = await legalTextsRepo(meta).sourceOfInstall(install.id);
      const effective = await identityOf(identityDeps, install);
      return { identity: effective?.identity ?? null, source: effective?.source ?? null, written: source?.identity ?? null };
    }

    async function needsOf(install: LegalInstall) {
      if (install.legal === null) return null;
      const [shown, eu, identity, imported] = await Promise.all([shownSet(meta, install.id), sellsInEuOf(identityDeps, install), identityOf(identityDeps, install), legalTextsRepo(meta).importMarker(install.id)]);
      return {
        scope: install.id,
        key: install.key,
        address: install.address,
        name: install.name,
        number: shown?.number ?? null,
        eu,
        missing: missingKinds(install, shown, eu),
        identityMissing: identity === null,
        importFailed: imported?.state === 'failed',
      };
    }

    const versionsOf = async (scope: string) => ({
      data: {
        versions: (await legalTextsRepo(meta).history(scope)).map((one) => ({ number: one.number, cause: one.cause, publishedAt: one.publishedAt, publishedByName: one.publishedByName, kinds: one.kinds })),
      },
    });
    const versionOf = async (scope: string, number: number) => {
      const found = await legalTextsRepo(meta).version(scope, number);
      if (found === null) throw new NotFoundError('There is no such version.');
      return { data: { number: found.number, cause: found.cause, publishedAt: found.publishedAt, publishedByName: found.publishedByName, texts: found.texts } };
    };

    /** The installs this person may write, as their legal texts know them. */
    async function reachedInstalls(request: FastifyRequest): Promise<LegalInstall[]> {
      const out: LegalInstall[] = [];
      for (const install of await manifests.list('app')) {
        if (install.row.status !== 'installed') continue;
        if (await mayInstall(request, install)) out.push(legalInstallOf(install));
      }
      return out.sort((a, b) => a.key.localeCompare(b.key) || a.slug.localeCompare(b.slug));
    }

    const read = { onRequest: app.requireAuth, config: { audience: 'staff' as const, audit: auditExempt('reading legal texts changes nothing') } };
    const write = { onRequest: app.requireAuth, config: { audience: 'staff' as const, audit: audited('rbac') } };

    // ── the matrix ───────────────────────────────────────────────────────────
    app.get('/legal', { ...read, schema: { response: { 200: matrixReply } } }, async (request) => {
      actorOf(request);
      const installs = await reachedInstalls(request);
      const repo = legalTextsRepo(meta);
      const rows = [];
      for (const install of installs) {
        const state = await scopeState(meta, install.id, kindsOf(install));
        const needed = install.legal === null ? [] : missingKinds(install, null, await sellsInEuOf(identityDeps, install));
        rows.push({
          scope: install.id,
          key: install.key,
          address: install.address,
          name: install.name,
          connectionId: install.connectionId,
          reads: install.legal !== null,
          number: state.number,
          publishedAt: state.publishedAt,
          kinds: state.kinds.map((one) => ({ kind: one.kind, state: one.source ?? ('empty' as const), followsServer: one.followsServer, changed: one.changed, needed: needed.includes(one.kind) })),
          identityNamed: (await identityOf(identityDeps, install)) !== null,
        });
      }
      if (!(await mayServer(request))) return { data: { installs: rows } };
      const server = await scopeState(meta, LEGAL_SERVER_SCOPE, SERVER_LEGAL_KINDS);
      const followers = new Map<LegalKind, string[]>();
      for (const kind of SERVER_LEGAL_KINDS) followers.set(kind, (await repo.followers(kind)).map((one) => one.address ?? one.scope));
      return {
        data: {
          server: {
            number: server.number,
            publishedAt: server.publishedAt,
            kinds: server.kinds.map((one) => ({ kind: one.kind, state: one.source === null ? ('empty' as const) : ('own' as const), changed: one.changed, followedBy: followers.get(one.kind) ?? [] })),
          },
          installs: rows,
        },
      };
    });

    // ── what is still needed (one Studio warning, one card per app's Today) ──
    app.get('/legal/needs', { ...read, schema: { response: { 200: needsReply } } }, async (request) => {
      actorOf(request);
      const out = [];
      for (const install of await reachedInstalls(request)) {
        const needs = await needsOf(install);
        if (needs !== null && (needs.missing.length > 0 || needs.identityMissing)) out.push(needs);
      }
      return { data: { installs: out } };
    });

    // ── the server's set ─────────────────────────────────────────────────────
    app.get('/legal/server', { ...read, schema: { response: { 200: scopeReply } } }, async (request) => {
      await serverFor(request);
      return { data: await scopeState(meta, LEGAL_SERVER_SCOPE, SERVER_LEGAL_KINDS) };
    });

    app.put('/legal/server/drafts/:kind', { ...write, schema: { params: serverKindParams, body: draftBody, response: { 200: draftReply } } }, async (request) => {
      const actor = await serverFor(request);
      const { kind } = request.params;
      if (!isServerLegalKind(kind)) throw new ValidationFailedError('The server keeps the legal notice and the privacy notice; terms and the withdrawal information are each app\'s own.', { field: 'kind' });
      const saved = await saveDraft(meta, { server: true }, kind, request.body.body, actor, app.rbac.now(), request.body.language);
      await app.rbac.audit(request, { category: 'settings', action: 'legal.draft.update', changes: { after: { scope: LEGAL_SERVER_SCOPE, kind, length: request.body.body.length, language: saved.language } } });
      return { data: { kind: saved.kind, body: saved.body, followsServer: saved.followsServer, language: saved.language, updatedAt: saved.updatedAt } };
    });

    app.post('/legal/server/publish', { ...write, schema: { body: publishBody, response: { 200: publishReply } } }, async (request) => {
      const actor = await serverFor(request);
      const made = await publishServer(meta, actor, { expect: request.body?.expect, at: app.rbac.now() });
      await app.rbac.audit(request, {
        category: 'settings',
        action: 'legal.publish',
        changes: { after: { scope: LEGAL_SERVER_SCOPE, number: made.server.number, copies: made.copies.map((one) => ({ scope: one.scope, number: one.number })) } },
      });
      return { data: { number: made.server.number, copies: made.copies.map((one) => ({ scope: one.scope, number: one.number })) } };
    });

    app.get('/legal/server/versions', { ...read, schema: { response: { 200: versionsReply } } }, async (request) => {
      await serverFor(request);
      return versionsOf(LEGAL_SERVER_SCOPE);
    });

    app.get('/legal/server/versions/:number', { ...read, schema: { params: serverVersionParams, response: { 200: versionReply } } }, async (request) => {
      await serverFor(request);
      return versionOf(LEGAL_SERVER_SCOPE, request.params.number);
    });

    // ── one install's set ────────────────────────────────────────────────────
    app.get('/legal/apps/:key', { ...read, schema: { params: appParams, response: { 200: installReply } } }, async (request) => {
      const { install } = await installFor(request, request.params.key);
      const state = await scopeState(meta, install.id, kindsOf(install));
      const imported = await legalTextsRepo(meta).importMarker(install.id);
      return {
        data: {
          ...state,
          key: install.key,
          address: install.address,
          name: install.name,
          reads: install.legal !== null,
          identity: await identityView(install),
          needs: await needsOf(install),
          import: imported === null ? null : { state: imported.state, outcome: imported.outcome, versions: imported.versions, error: imported.error, triedAt: imported.triedAt },
        },
      };
    });

    app.put('/legal/apps/:key/drafts/:kind', { ...write, schema: { params: appKindParams, body: draftBody, response: { 200: draftReply } } }, async (request) => {
      const { actor, install } = await installFor(request, request.params.key);
      const saved = await saveDraft(meta, { install }, request.params.kind, request.body.body, actor, app.rbac.now(), request.body.language);
      await app.rbac.audit(request, { category: 'settings', action: 'legal.draft.update', changes: { after: { scope: install.id, install: install.address, kind: saved.kind, length: request.body.body.length, language: saved.language } } });
      return { data: { kind: saved.kind, body: saved.body, followsServer: saved.followsServer, language: saved.language, updatedAt: saved.updatedAt } };
    });

    app.put('/legal/apps/:key/follow/:kind', { ...write, schema: { params: appKindParams, body: followBody, response: { 200: followReply } } }, async (request) => {
      const { actor, install } = await installFor(request, request.params.key);
      const { kind } = request.params;
      const made = await setFollows(meta, install, kind, request.body.follows, actor, app.rbac.now());
      await app.rbac.audit(request, { category: 'settings', action: 'legal.follow', changes: { after: { scope: install.id, install: install.address, kind, follows: request.body.follows, number: made?.number ?? null } } });
      return { data: { kind, follows: request.body.follows, number: made?.number ?? null } };
    });

    app.post('/legal/apps/:key/publish', { ...write, schema: { params: appParams, body: publishBody, response: { 200: publishReply } } }, async (request) => {
      const { actor, install } = await installFor(request, request.params.key);
      const made = await publishInstall(meta, install, actor, { expect: request.body?.expect, at: app.rbac.now() });
      await app.rbac.audit(request, { category: 'settings', action: 'legal.publish', changes: { after: { scope: install.id, install: install.address, number: made.number } } });
      return { data: { number: made.number } };
    });

    app.get('/legal/apps/:key/versions', { ...read, schema: { params: appParams, response: { 200: versionsReply } } }, async (request) => {
      const { install } = await installFor(request, request.params.key);
      return versionsOf(install.id);
    });

    app.get('/legal/apps/:key/versions/:number', { ...read, schema: { params: appVersionParams, response: { 200: versionReply } } }, async (request) => {
      const { install } = await installFor(request, request.params.key);
      return versionOf(install.id, request.params.number);
    });

    app.get('/legal/apps/:key/identity', { ...read, schema: { params: appParams, response: { 200: identityReply } } }, async (request) => {
      const { install } = await installFor(request, request.params.key);
      return { data: await identityView(install) };
    });

    app.put('/legal/apps/:key/identity', { ...write, schema: { params: appParams, body: identityBody, response: { 200: identityReply } } }, async (request) => {
      const { actor, install } = await installFor(request, request.params.key);
      const at = app.rbac.now();
      const source = await scopeOf(meta, install, at);
      const next = compact(request.body);
      await legalTextsRepo(meta).setIdentity(source.scope, next, actor.id, at);
      await app.rbac.audit(request, { category: 'settings', action: 'legal.identity.update', changes: { before: source.identity === null ? null : { scope: source.scope, ...source.identity }, after: next === null ? null : { scope: source.scope, ...next } } });
      return { data: await identityView(install) };
    });
  };
}
