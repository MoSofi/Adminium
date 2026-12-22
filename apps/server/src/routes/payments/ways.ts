// SPDX-License-Identifier: MIT
/**
 * Studio → Payments → Ways to pay, and the pay page's own settings.
 *
 * A way to pay is a provider's (one of the ways its account has switched on)
 * or a manual one (a bank transfer, cash on delivery). Each carries rules
 * (countries, currencies, min and max, which payables), and the customer
 * preview answers "a customer in Germany paying €120.00 sees: …" with the
 * same resolver the pay page uses.
 *
 * Bank details are kept per currency on the bank-transfer way. A change of
 * them is where money would go somewhere else, so it is audited under its
 * own action, as a change of a provider's account is.
 *
 * The pay page settings say who the customer is paying (the shop's name and
 * logo, how to reach it, its country) and whether the page lists the
 * invoice's lines. The logo is a raster image only: an SVG on a public page
 * is a script waiting to happen.
 */
import type { PaymentMode } from '@adminium/add-on-contracts';
import { HAND_WAYS } from '@adminium/manifest';
import {
  PAYABLE_KINDS,
  filesRepo,
  newId,
  paymentMethodsRepo,
  paymentRulesSchema,
  paymentSettingsRepo,
  settingsRepo,
  type ManifestsRepo,
  type MetaDb,
  type PaymentMethodRow,
} from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { addOnHttpClientFor } from '../../add-ons/egress.js';
import type { AddOnRuntimeState } from '../../add-ons/runtime.js';
import { auditExempt, audited } from '../../audit/coverage.js';
import { ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import type { TrialPolicy } from '../../trial/policy.js';
import { raiseMoneyRedirect } from '../../payments/alarms.js';
import { paymentProviderFor } from '../../payments/providers.js';
import { paymentAddOnKeys, readyPaymentProviders } from '../../payments/ready.js';
import { emptyServiceState, serviceDocName, serviceStateSchema } from '../../payments/services.js';
import { handWaysState, setHandWays } from '../../payments/hand-ways.js';
import { MANUAL_METHODS, MANUAL_SOURCE, waysFor } from '../../payments/ways.js';
import type { FileStore } from '../../files/store.js';
import { businessName } from '../../privacy/business.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { sniffLogo } from '../branding/index.js';
import { LOGO_BODY_LIMIT } from '../branding/schema.js';
import { tagRoutes } from '../../security/route-audience.js';

export interface PaymentWaysDeps {
  meta: MetaDb;
  /** Where the pay page's logo is stored, like the workspace logo. */
  storage: FileStore;
  manifests: ManifestsRepo;
  runtime: () => AddOnRuntimeState | null;
  /** Trial mode and the hosted profile (`trial/policy.ts`): the add-on calls a payment service makes. Default: an ordinary server's. */
  policy?: Pick<TrialPolicy, 'allows'> | undefined;
}

/** The settings document's name for the pay page. */
export const PAY_PAGE_DOC = 'pay-page';

const handWaysReply = z.object({
  data: z.object({
    /** `lockedBy`: the apps, by name, that say this business does not record money that way. */
    ways: z.array(z.object({ way: z.enum(HAND_WAYS), on: z.boolean(), lockedBy: z.array(z.string()) })),
    /** The apps that say which ways there are. */
    saidBy: z.array(z.string()),
  }),
});
const handWaysBody = z.object({ on: z.partialRecord(z.enum(HAND_WAYS), z.boolean()) }).strict();

const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export const payPageSchema = z
  .object({
    shopName: z.string().trim().min(1).max(120),
    logoFileId: z.string().min(1).max(64).nullable(),
    contactEmail: z.email().max(254).nullable(),
    contactPhone: z.string().trim().min(3).max(40).nullable(),
    /** The shop's country: the ways' country rules use it when the customer's is not known. */
    shopCountry: z.string().regex(/^[A-Z]{2}$/).nullable(),
    /** Whether the pay page lists the invoice's lines. */
    showLines: z.boolean(),
  })
  .strict();
export type PayPageSettings = z.infer<typeof payPageSchema>;

const bankAccountSchema = z
  .object({
    currency: z.string().regex(/^[A-Z]{3}$/),
    holder: z.string().trim().min(1).max(140),
    iban: z.string().trim().max(42).nullable(),
    accountNumber: z.string().trim().max(40).nullable(),
    bic: z.string().trim().max(11).nullable(),
    sortCode: z.string().trim().max(20).nullable(),
    bank: z.string().trim().max(140).nullable(),
  })
  .strict()
  .refine((account) => account.iban !== null || account.accountNumber !== null, { message: 'an account needs an IBAN or an account number', path: ['iban'] });

const manualDetailsSchema = z
  .object({
    accounts: z.array(bankAccountSchema).max(20).optional(),
    /** What the customer is told: "Pay when the order arrives." */
    note: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

const wayParams = z.object({ source: z.string().regex(/^[a-z][a-z0-9-]{1,79}$/), method: z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/) });
const wayBody = z.object({
  enabled: z.boolean(),
  rules: paymentRulesSchema,
  label: z.record(z.string().min(2).max(10), z.string().trim().min(1).max(60)).nullable(),
  details: manualDetailsSchema.nullable(),
  position: z.number().int().min(0).max(1000),
});
const previewBody = z.object({
  country: z.string().regex(/^[A-Z]{2}$/).nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  amount: z.string().regex(/^\d+(\.\d+)?$/),
  kind: z.enum(PAYABLE_KINDS),
  profileId: z.string().min(1).max(64).nullable(),
});

const wayView = z.object({
  source: z.string(),
  method: z.string(),
  label: z.record(z.string(), z.string()).nullable(),
  enabled: z.boolean(),
  rules: paymentRulesSchema,
  details: z.unknown(),
  position: z.number(),
});
const waysReply = z.object({ data: z.object({ ways: z.array(wayView), manualMethods: z.array(z.string()) }) });
const wayReply = z.object({ data: wayView });
const previewReply = z.object({ data: z.array(z.object({ source: z.string(), method: z.string(), label: z.record(z.string(), z.string()).nullable(), details: z.unknown() })) });
const methodsReply = z.object({
  data: z.object({ mode: z.enum(['test', 'live']), methods: z.array(z.object({ id: z.string(), label: z.string(), delayed: z.boolean() })) }),
});
const payPageReply = z.object({ data: payPageSchema });

function toView(way: PaymentMethodRow) {
  return { source: way.source, method: way.method, label: way.label, enabled: way.enabled, rules: way.rules, details: way.details, position: way.position };
}

function requirePerson(request: FastifyRequest): void {
  if (request.apiKeyPrincipal != null) {
    throw new ForbiddenError('Payments are set up by a signed-in person, never with an API key.', 'FORBIDDEN', { reason: 'api-key' });
  }
  if ((request as unknown as { user?: { id?: string } }).user?.id === undefined) throw new UnauthorizedError();
}

export function paymentWaysRoutes(deps: PaymentWaysDeps): FastifyPluginAsyncZod {
  const { meta, manifests } = deps;
  const ways = paymentMethodsRepo(meta);
  const docs = paymentSettingsRepo(meta);

  async function canRead(request: FastifyRequest): Promise<boolean> {
    return (await request.can(PERMISSIONS.paymentsManage)) || (await request.can(PERMISSIONS.paymentsView));
  }

  async function paymentKeys(): Promise<Set<string>> {
    return new Set(await paymentAddOnKeys({ manifests }));
  }

  /** The mode a service works in now: live once live payments are switched on. */
  async function modeOf(key: string): Promise<PaymentMode> {
    const state = (await docs.get(serviceDocName(key), serviceStateSchema)) ?? emptyServiceState();
    return state.liveOn ? 'live' : 'test';
  }

  async function readyProviders(): Promise<string[]> {
    return (await readyPaymentProviders({ meta, manifests, runtime: deps.runtime })).map((one) => one.key);
  }

  async function defaultPayPage(): Promise<PayPageSettings> {
    const settings = settingsRepo(meta);
    const name = await settings.get('branding.appName');
    // Until the shop names its pay page, it shows the one name strangers read (`privacy/business.ts`).
    const shopName = (await businessName(meta)) || (typeof name === 'string' ? name : 'Adminium');
    return { shopName, logoFileId: null, contactEmail: null, contactPhone: null, shopCountry: null, showLines: false };
  }

  return async (app) => {
    // For the instance's own people, not the public: kept while the public pages are hidden (`security/route-audience.ts`).
    tagRoutes(app, 'staff');
    /** The ways staff may record money by hand, what each is held back by, and switching them (`payments/hand-ways.ts`). */
    app.get('/payments/hand-ways', { schema: { response: { 200: handWaysReply } } }, async (request) => {
      if (!(await canRead(request))) throw new ForbiddenError('Reading this needs payments.view.');
      return { data: await handWaysState(meta) };
    });
    app.put('/payments/hand-ways', { preHandler: app.rbac.require(PERMISSIONS.paymentsManage), config: { audit: audited('rbac') }, schema: { body: handWaysBody, response: { 200: handWaysReply } } }, async (request) => {
      requirePerson(request);
      const before = await handWaysState(meta);
      const after = await setHandWays(meta, request.body.on, app.rbac.now());
      await app.rbac.audit(request, {
        category: 'payments',
        action: 'payments.hand-ways.changed',
        changes: { before: { on: before.ways.filter((one) => one.on).map((one) => one.way) }, after: { on: after.ways.filter((one) => one.on).map((one) => one.way) } },
      });
      return { data: after };
    });

    app.get('/payments/ways', { schema: { response: { 200: waysReply } } }, async (request) => {
      if (!(await canRead(request))) throw new ForbiddenError('Seeing payments needs payments.manage or payments.view.');
      return { data: { ways: (await ways.list()).map(toView), manualMethods: [...MANUAL_METHODS] } };
    });

    app.put(
      '/payments/ways/:source/:method',
      {
        preHandler: app.rbac.require(PERMISSIONS.paymentsManage),
        config: { audit: audited('rbac') },
        schema: { params: wayParams, body: wayBody, response: { 200: wayReply } },
      },
      async (request) => {
        requirePerson(request);
        const { source, method } = request.params;
        if (source === MANUAL_SOURCE) {
          if (!(MANUAL_METHODS as readonly string[]).includes(method)) throw new ValidationFailedError(`"${method}" is not a way to pay by hand.`, { expected: MANUAL_METHODS });
        } else {
          if (!(await paymentKeys()).has(source)) throw new NotFoundError(`"${source}" is not an installed payment service.`);
          if (request.body.details !== null) throw new ValidationFailedError("A payment service's ways carry no details of their own.");
        }
        if (method !== 'bank-transfer' && request.body.details?.accounts !== undefined) throw new ValidationFailedError('Only a bank transfer carries bank accounts.');
        const before = await ways.find(source, method);
        const saved = await ways.put({ source, method, ...request.body }, app.rbac.now());
        await app.rbac.audit(request, {
          category: 'payments',
          action: 'payments.way.changed',
          changes: { before: before === null ? null : { source, method, enabled: before.enabled, rules: before.rules }, after: { source, method, enabled: saved.enabled, rules: saved.rules } },
        });
        // Where a manual way sends the money: its own action, as an account change is. A note
        // counts too, on any manual way: "pay IBAN DE…" in a note is bank details all the same.
        const accountsOf = (row: PaymentMethodRow | null) => {
          const details = (row?.details ?? null) as { accounts?: unknown; note?: unknown } | null;
          return JSON.stringify({ accounts: details?.accounts ?? [], note: details?.note ?? null });
        };
        if (source === MANUAL_SOURCE && accountsOf(before) !== accountsOf(saved)) {
          await app.rbac.audit(request, {
            category: 'payments',
            action: 'payments.bank.changed',
            changes: { before: { accounts: JSON.parse(accountsOf(before)) as unknown }, after: { accounts: JSON.parse(accountsOf(saved)) as unknown } },
          });
          await raiseMoneyRedirect(meta, { what: 'bank', service: null, from: null, to: null, by: ((request as unknown as { user?: { email?: string; name?: string } }).user?.name ?? (request as unknown as { user?: { email?: string } }).user?.email ?? 'someone'), byId: (request as unknown as { user?: { id?: string } }).user?.id ?? null });
        }
        return { data: toView(saved) };
      },
    );

    app.delete(
      '/payments/ways/:source/:method',
      {
        preHandler: app.rbac.require(PERMISSIONS.paymentsManage),
        config: { audit: audited('rbac') },
        schema: { params: wayParams },
      },
      async (request, reply) => {
        requirePerson(request);
        const { source, method } = request.params;
        if (!(await ways.remove(source, method))) throw new NotFoundError('No such way to pay.');
        await app.rbac.audit(request, { category: 'payments', action: 'payments.way.removed', changes: { before: { source, method } } });
        return reply.status(204).send();
      },
    );

    app.post(
      '/payments/ways/preview',
      {
        config: { audit: auditExempt('a preview of what a customer would be offered saves nothing') },
        schema: { body: previewBody, response: { 200: previewReply } },
      },
      async (request) => {
        if (!(await canRead(request))) throw new ForbiddenError('Seeing payments needs payments.manage or payments.view.');
        const page = (await docs.get(PAY_PAGE_DOC, payPageSchema)) ?? (await defaultPayPage());
        const { country, currency, amount, kind, profileId } = request.body;
        return {
          data: waysFor({
            methods: await ways.list(),
            payable: { kind, profileId, currency, due: amount, customerCountry: country },
            shopCountry: page.shopCountry,
            providers: await readyProviders(),
          }),
        };
      },
    );

    app.get(
      '/payments/services/:source/methods',
      { schema: { params: wayParams.pick({ source: true }), response: { 200: methodsReply } } },
      async (request) => {
        if (!(await request.can(PERMISSIONS.paymentsManage))) throw new ForbiddenError('Reading a payment service needs payments.manage.');
        const { source } = request.params;
        if (!(await paymentKeys()).has(source)) throw new NotFoundError(`"${source}" is not an installed payment service.`);
        const mode = await modeOf(source);
        const lookup = await paymentProviderFor({ runtime: deps.runtime, manifests, httpFor: (manifest) => addOnHttpClientFor(meta, manifest, { policy: deps.policy }), demo: null }, source, mode);
        if (!lookup.ok) throw new ValidationFailedError(lookup.message, { reason: lookup.code });
        const answer = await lookup.provider.methodsFor({ country: null, currency: 'EUR', amount: '1.00' });
        if (answer.ok !== true) throw new ValidationFailedError(answer.providerMessage, { reason: answer.code });
        return { data: { mode, methods: [...answer.methods] } };
      },
    );

    for (const mime of LOGO_TYPES) {
      app.addContentTypeParser(mime, { parseAs: 'buffer', bodyLimit: LOGO_BODY_LIMIT }, (_request, body, done) => {
        done(null, body);
      });
    }

    /**
     * The pay page's logo: the bytes as the body, sniffed (never the declared
     * type), PNG, JPEG or WebP only (no SVG on a public page). Kept as a
     * branding file, so it is never swept up as an unattached upload. The
     * answer is its id, which the pay page settings then name.
     */
    app.post(
      '/payments/pay-page/logo',
      {
        preHandler: app.rbac.require(PERMISSIONS.paymentsManage),
        bodyLimit: LOGO_BODY_LIMIT,
        config: { audit: audited('rbac') },
        schema: { querystring: z.object({ filename: z.string().trim().min(1).max(200) }), response: { 201: z.object({ data: z.object({ fileId: z.string() }) }) } },
      },
      async (request, reply) => {
        requirePerson(request);
        const body = request.body;
        const mime = Buffer.isBuffer(body) && body.byteLength > 0 ? sniffLogo(body) : null;
        if (mime === null || !(LOGO_TYPES as readonly string[]).includes(mime)) {
          throw new ValidationFailedError('The logo must be a PNG, JPEG or WebP image.', { reason: 'logo-type' });
        }
        const fileId = newId('file');
        const written = await deps.storage.write({ id: fileId, kind: 'branding', filename: request.query.filename, mime, bytes: body as Buffer });
        await filesRepo(meta).create(
          {
            id: fileId,
            filename: request.query.filename,
            mime,
            sizeBytes: written.sizeBytes,
            sha256: written.sha256,
            kind: 'branding',
            uploadedBy: (request as unknown as { user?: { id?: string } }).user?.id ?? null,
            storageKey: written.storageKey,
            destinationId: written.destinationId,
            storage: written.storage,
          },
          app.rbac.now(),
        );
        await app.rbac.audit(request, { category: 'payments', action: 'payments.pay-page.logo', changes: { after: { fileId, mime, sizeBytes: written.sizeBytes } } });
        return reply.status(201).send({ data: { fileId } });
      },
    );

    app.get('/payments/pay-page', { schema: { response: { 200: payPageReply } } }, async (request) => {
      if (!(await canRead(request))) throw new ForbiddenError('Seeing payments needs payments.manage or payments.view.');
      return { data: (await docs.get(PAY_PAGE_DOC, payPageSchema)) ?? (await defaultPayPage()) };
    });

    app.put(
      '/payments/pay-page',
      {
        preHandler: app.rbac.require(PERMISSIONS.paymentsManage),
        config: { audit: audited('rbac') },
        schema: { body: payPageSchema, response: { 200: payPageReply } },
      },
      async (request) => {
        requirePerson(request);
        const page = request.body;
        if (page.logoFileId !== null) {
          const file = await filesRepo(meta).findById(page.logoFileId);
          // Only a logo uploaded here (or the workspace's): never another record's attachment or a file in the trash.
          if (file === null || file.deletedAt !== null || file.kind !== 'branding') throw new ValidationFailedError('That logo file is not there any more.', { field: 'logoFileId' });
          if (!(LOGO_TYPES as readonly string[]).includes(file.mime)) {
            throw new ValidationFailedError('The logo must be a PNG, JPEG or WebP image.', { field: 'logoFileId', reason: 'logo-type' });
          }
        }
        const before = await docs.get(PAY_PAGE_DOC, payPageSchema);
        await docs.set(PAY_PAGE_DOC, payPageSchema, page, app.rbac.now());
        await app.rbac.audit(request, { category: 'payments', action: 'payments.pay-page.changed', changes: { before: before as Record<string, unknown> | null, after: page as Record<string, unknown> } });
        return { data: page };
      },
    );
  };
}
