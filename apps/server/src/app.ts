// SPDX-License-Identifier: MIT
/**
 * `buildServer()` — the Fastify 5 application skeleton. Assembles: pino logger
 * with the redaction set, `req_`-prefixed request ids echoed as
 * `x-request-id`, fastify-type-provider-zod compilers, the global error
 * envelope, the core/static plugins, and the `/api/v1` route tree. Wave 1
 * boots with no meta DB configured — auth/meta wiring is wave 2 (gates arrive
 * with it).
 */
import { domainMappingFor } from './surfaces/settings.js';
import { normalizeHost } from './security/csrf.js';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

import { fastify, LogController, type FastifyBaseLogger, type FastifyError, type FastifyRequest } from 'fastify';
import { pino, type DestinationStream, type Logger, type LoggerOptions } from 'pino';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';

import { settingsRepo, type MetaDb } from '@adminium/meta';

import { createAuditCoverageRegistry } from './audit/coverage.js';
import { createRowCoverageRegistry } from './rbac/row-coverage.js';
import { ROW_COVERAGE } from './rbac/row-coverage-table.js';
import type { InstalledApps } from './apps/installed.js';
import type { PackedFiles } from './apps/packed-files.js';
import type { HostedSurface } from './cli/surfaces-root.js';
import { hashPassword } from './auth/passwords.js';
import { SESSION_COOKIE, sessionCookieNameOf } from './auth/sessions.js';
import { loadEnv, type Env } from './config/env.js';
import { holdOperatorSecrets } from './config/operator-secrets.js';
import type { Demo } from './demo/index.js';
import { registerPickEnd } from './demo/looks.js';
import { registerDemoVisitors } from './demo/visitors.js';
import { AppError, errorEnvelope } from './errors.js';
import { hideLedgerFigures } from './ledgers/tell.js';
import { wholeTableReader } from './crud/row-reach-request.js';
import { binlogRefusal, isBinlogRefusal, isWriteConflict, readHeldUp, writeConflict } from './crud/db-errors.js';
import { isPrivilegeRefusal, privilegeRefusal, readRefusal } from './connections/privileges.js';
import { scrubUrlForLog } from './log-scrub.js';
import { refuseNulInRequest } from './security/nul-bytes.js';
import { dsnCryptoFromSecret } from './connections/crypto.js';
import { authPlugin, type EmailChangeDelivery, type PasswordResetDelivery } from './plugins/auth.js';
import { corePlugin } from './plugins/core.js';
import { publicOriginPlugin } from './plugins/public-origin.js';
import { staticPlugin } from './plugins/static.js';
import { designSessionCookie, hostRole, registerDesignMode, type DesignModeOptions } from './designer/design-mode.js';
import { registerSharedHosts, type SharedHostsOptions } from './desktop/shared-hosts.js';
import { MILO_LOADER_PATH } from './plugins/surface-index.js';
import { DEV_BUILD_ADDRESS, isHostReservedPath, MAIL_DOOR_PREFIX, PAY_PREFIX, surfacesPlugin } from './plugins/surfaces.js';
import { createPackageReviews, NO_PACKAGE_REVIEWS } from './add-ons/package-review.js';
import { publishedReleases } from './add-ons/catalog.js';
import { createAddOnStore } from './add-ons/store.js';
import { createAppStore } from './apps/store.js';
import {
  compileProxyTrust,
  DEFAULT_TRUSTED_PROXIES,
  type ProxyTrust,
} from './security/trust-proxy.js';
import { createSetupService } from './setup/service.js';
import { createUpdateCheckService } from './telemetry/update-check.js';
import { useOwnCodePolicy } from './trial/own-code.js';
import { trialPolicy } from './trial/policy.js';
import { livePreviewOf, onPreviewHost, registerLivePreview } from './designer/live-preview.js';
import { operatorHostsOf, registerOperatorHosts } from './trial/operator-hosts.js';
import { registerPublicPages } from './trial/public-pages.js';
import { createSkinDrafts, skinFrameOfCookies } from './skins/drafts.js';
import { createComingSoon } from './surfaces/coming-soon.js';
import { createRouteAudienceRegistry } from './security/route-audience.js';
import { installErrorReports } from './error-reports/install.js';
import { createOperatorHolds } from './operator/holds.js';
import { registerTrialReadOnly } from './trial/read-only.js';
import { holdOperatorOrigin } from './security/public-origin.js';
import { API_PREFIX, registerRoutes } from './routes/index.js';
import { aboutRoutes } from './routes/about/index.js';
import { authRoutes } from './routes/auth/index.js';
import { bootstrapRoutes } from './routes/bootstrap/index.js';
import { meRoutes } from './routes/me/index.js';
import { setupRoutes } from './routes/setup/index.js';
import { APP_VERSION } from './version.js';
import { assistantDoorPlugin } from './assistant/door.js';
import { scrubSecretFields } from './log-redaction.js';

/** Pino deny-by-path redaction set (+ ADMINIUM_SECRET). */
export const REDACT_PATHS: readonly string[] = [
  'req.headers.authorization',
  'req.headers["x-adminium-via"]',
  'req.headers.cookie',
  // A found (or verified) patient's public session: a bearer credential like any other.
  'req.headers["x-adminium-public-session"]',
  // A code a guest typed to find or unlock a row: as good as the row's key.
  'req.headers["x-adminium-code"]',
  'ADMINIUM_SECRET',
  '*.ADMINIUM_SECRET',
  '*.password',
  '*.newPassword',
  '*.currentPassword',
  '*.token',
  // A signed-in visitor's chat identity (`chat/identity.ts`): an address and a name, and as good as a proof until it is spent.
  '*.identity',
  '*.secret',
  '*.apiKey',
  '*.dsn',
  '*.connectionString',
  '*.smtpUrl',
  // The desktop per-boot token. `*.token` above does not match `bootToken` —
  // pino paths are field names, not substrings — and the field travels in this
  // product (the exchange body). The QUERY-STRING half of the same secret is
  // `log-scrub.ts`'s job; paths cannot reach into a string.
  '*.bootToken',
  '*.designToken',
  'ADMINIUM_BOOT_TOKEN',
  '*.ADMINIUM_BOOT_TOKEN',
];

export interface BuildLoggerOptions {
  /** Force pino-pretty on/off; default: dev (`NODE_ENV !== 'production'`) on a TTY. */
  pretty?: boolean | undefined;
  /** Test seam: write to a capturing stream instead of stdout. */
  stream?: DestinationStream | undefined;
}

/**
 * The `req` serializer, which REPLACES Fastify's default one.
 *
 * Fastify merges the serializers off a supplied `loggerInstance` OVER its own
 * (`lib/logger-pino.js`: `Object.assign({}, opts.serializers, prevLogger[serializersSym])`),
 * so defining `req` here wins — and therefore has to reproduce the default's
 * shape, or every request line in the product silently loses fields. It is the
 * default, verbatim, with the one change this exists for: {@link scrubUrlForLog}
 * on the url. Deliberately still no `headers` — the fields below are the whole
 * contract, and `REDACT_PATHS` covers the header paths for anyone who logs `req`
 * by hand.
 */
function carriesCredential(request: FastifyRequest): boolean {
  const cookie = request.headers.cookie;
  if (typeof request.headers.authorization === 'string' && /^bearer\s/i.test(request.headers.authorization)) return true;
  const name = `${sessionCookieNameOf(request)}=`;
  return typeof cookie === 'string' && cookie.split(';').some((part) => part.trim().startsWith(name));
}

export function serializeRequest(request: FastifyRequest): Record<string, unknown> {
  return {
    method: request.method,
    url: scrubUrlForLog(request.url),
    version: request.headers['accept-version'],
    host: request.host,
    // Not for a signed-in caller: the log would keep where each person works from. A sign-in and an anonymous request keep it.
    ...(carriesCredential(request) ? {} : { remoteAddress: request.ip, remotePort: request.socket.remotePort }),
  };
}

/**
 * Is `pino-pretty` reachable from here?
 *
 * pino resolves a transport target by NAME against its CALLERS (`lib/transport.js`
 * `fixTarget`), and this module is the caller — so asking `createRequire` the
 * question here is the question pino is about to ask, one line before it can
 * answer it by throwing `unable to determine transport target for "pino-pretty"`
 * and taking the boot with it. That is not hypothetical: package.json's
 * `//dependencies` note records the release where it shipped as a devDependency
 * and no human install could start a server.
 *
 * Declaring the dependency is the fix; this is the belt, for the trees a
 * package.json cannot reach (a pruned install, a bundled resource directory).
 * A missing log FORMATTER must not be able to stop a server from booting — it
 * costs the operator prettier lines, and nothing else.
 */
function canResolvePinoPretty(): boolean {
  try {
    createRequire(import.meta.url).resolve('pino-pretty');
    return true;
  } catch {
    return false;
  }
}

/** Structured pino logger: level from env, redaction, pretty in dev. */
export function buildLogger(env: Env, opts: BuildLoggerOptions = {}): Logger {
  // `&&`, so the resolve only runs when something actually wants pretty.
  const pretty =
    (opts.pretty ?? (process.env.NODE_ENV !== 'production' && Boolean(process.stdout.isTTY))) &&
    canResolvePinoPretty();
  const options: LoggerOptions = {
    level: env.ADMINIUM_LOG_LEVEL,
    redact: { paths: [...REDACT_PATHS], censor: '[REDACTED]' },
    // The path list above is kept — it is exact for `req.headers.*` and costs
    // nothing — but it is NOT the guarantee. pino's `*` is exactly one level
    // deep, so every `*.`-prefixed entry protects depth 2 and leaks at depth 1,
    // depth 3+ and through arrays. `scrubSecretFields` is the rule that actually
    // holds, at any depth; see log-redaction.ts for the measurements.
    formatters: { log: scrubSecretFields },
    serializers: { req: serializeRequest },
    ...(pretty ? { transport: { target: 'pino-pretty', options: { colorize: true } } } : {}),
  };
  return opts.stream === undefined ? pino(options) : pino(options, opts.stream);
}

/** Maps residual (non-AppError) status codes to canonical codes. */
const CODE_BY_STATUS: Readonly<Record<number, string>> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'VALIDATION_FAILED',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
};

interface ValidationIssue {
  path: string;
  message: string;
  code: string;
}

/**
 * Normalizes Fastify's `error.validation` entries (ZodFastifySchemaValidation
 * errors from fastify-type-provider-zod) into `{ path, message, code }` field
 * details for the 422 envelope, without coupling to the provider's internals.
 */
function mapValidationIssues(validation: readonly unknown[]): ValidationIssue[] {
  return validation.map((entry) => {
    const raw = entry as {
      instancePath?: unknown;
      message?: unknown;
      keyword?: unknown;
      params?: { issue?: { path?: unknown; code?: unknown; message?: unknown } };
    };
    const zodIssue = raw.params?.issue;
    const zodPath = zodIssue?.path;
    let path = '';
    if (Array.isArray(zodPath) && zodPath.length > 0) {
      path = zodPath.map(String).join('.');
    } else if (typeof raw.instancePath === 'string') {
      path = raw.instancePath.replace(/^\//, '').replaceAll('/', '.');
    }
    const message =
      typeof raw.message === 'string'
        ? raw.message
        : typeof zodIssue?.message === 'string'
          ? zodIssue.message
          : 'Invalid value';
    const code =
      typeof zodIssue?.code === 'string'
        ? zodIssue.code
        : typeof raw.keyword === 'string'
          ? raw.keyword
          : 'invalid';
    return { path, message, code };
  });
}

export interface BuildServerOptions {
  /** Pre-validated environment; defaults to `loadEnv()` on `process.env`. */
  env?: Env | undefined;
  /**
   * Whether this server asks for the setup token, as its boot decided
   * (`SetupServiceDeps.tokenRequired`). Unset: the stored row decides.
   */
  setupTokenRequired?: boolean | undefined;
  /** A public demo's visitors (`demo/visitors.ts`). */
  demo?: Demo | undefined;
  /** `false` silences logging (tests); a pino instance overrides `buildLogger`. */
  logger?: boolean | Logger | undefined;
  /**
   * Directory containing a dashboard build (`index.html`). Served with an SPA
   * fallback when present; cleanly skipped when absent (dashboard ships M4).
   */
  staticRoot?: string | undefined;
  /**
   * Whether the assistant goes onto an app's own staff address: a model is set
   * up, and the workspace has not switched that off. Absent ⇒ no staff page is
   * ever sent the assistant's loader (`plugins/surface-index.ts`).
   */
  surfaceAssistant?: (() => Promise<boolean>) | undefined;
  /**
   * Hosted app surfaces (`plugins/surfaces.ts`) — an app's own `frontends[]`
   * builds, served at this origin under `/apps/<key>/<side>/`. Omitted or empty
   * ⇒ none are mounted and nothing about the boot changes.
   */
  surfaces?: readonly HostedSurface[] | undefined;
  /**
   * Apps installed into this instance, served alongside `surfaces` and
   * refreshed without a restart. Omitted ⇒ only what boot discovered is
   * served.
   */
  installedApps?: InstalledApps | undefined;
  /** The app sides' own files, packed (`apps/packed-files.ts`). Omitted ⇒ each is sent as it is. */
  packedFiles?: PackedFiles | undefined;
  /** `adminium dev` only: the build stamp of an app the project folder carries (see the surfaces plugin). */
  appDevBuild?: ((appKey: string) => string | null) | undefined;
  /**
   * `adminium design`: answer to this machine's names only, keep the preview
   * on its own name, and name the session cookie for the port.
   */
  design?: DesignModeOptions | undefined;
  /** A project shared from the desktop app: answer to this computer's own names and addresses only. */
  sharedHosts?: SharedHostsOptions | undefined;
  /**
   * Include real messages in 500 envelopes. Default: `NODE_ENV !== 'production'`.
   * In production the message is generic; the stack goes to the log under the
   * same requestId (the support handshake).
   */
  exposeInternalErrors?: boolean | undefined;
  /**
   * Connected meta store. When absent the server still boots (wave-1
   * behavior) and auth/me routes answer 503 META_NOT_CONFIGURED.
   */
  metaDb?: MetaDb | undefined;
  /** Delivery hook for password-reset tokens (email transport lands later). */
  onPasswordResetToken?: ((delivery: PasswordResetDelivery) => void) | undefined;
  /** Test/embedder seam: the link token of a new sign-in address. A shipped instance mails it. */
  onEmailChangeToken?: ((delivery: EmailChangeDelivery) => void) | undefined;
  /**
   * Collect an OpenAPI 3.1 document for `app.swagger()` (`scripts/openapi.mjs`).
   *
   * Off by default. Nothing the product serves reads the spec, and the
   * collector keeps a converted copy of every route's schema alive for the
   * process's lifetime — a cost a running instance should not pay to produce a
   * build artifact. It adds no route of its own either way: `@fastify/swagger`
   * only decorates; serving the document is `@fastify/swagger-ui`'s job, which
   * this product does not install.
   */
  openapi?: boolean | undefined;
}

/**
 * The static half of the emitted spec (`scripts/openapi.mjs` writes the rest
 * from the live route tree).
 *
 * `info.version` is the API's version, NOT {@link APP_VERSION}. The document
 * describes `/api/v1`, and stamping the package version into it would make
 * `openapi.json` differ on every release commit — turning the no-diff check
 * into a gate that fails on version bumps rather than on API changes.
 */
export const OPENAPI_INFO = {
  title: 'Adminium REST API',
  version: 'v1',
  description:
    'The `/api/v1` surface of a self-hosted Adminium instance. Generated from the ' +
    'live route tree and its zod schemas — see apps/server/scripts/openapi.mjs.',
  license: { name: 'MIT', url: 'https://opensource.org/license/mit' },
} as const;

/**
 * The two ways a caller authenticates. Declared here rather than per route:
 * every `/api/v1` route outside the unauthenticated set accepts either, and
 * repeating that 90-odd times documents nothing.
 */
export const OPENAPI_SECURITY_SCHEMES = {
  sessionCookie: {
    type: 'apiKey',
    in: 'cookie',
    name: SESSION_COOKIE,
    description: 'Browser session cookie, set by `POST /auth/login`. HttpOnly.',
  },
  apiKey: {
    type: 'http',
    scheme: 'bearer',
    description: 'Server API key: `Authorization: Bearer adm_sk_…`.',
  },
} as const;

/**
 * Builds the configured Fastify instance. Does not listen — `start()` does.
 * Boots without any database configured (meta wiring lands in wave 2).
 */
export async function buildServer(opts: BuildServerOptions = {}) {
  const env = opts.env ?? loadEnv();
  // The secrets are in `env` now, and in the modules it is handed to: out of `process.env` before any project code
  // loads in this process or any program is started (`config/operator-secrets.ts`).
  holdOperatorSecrets();
  const exposeInternalErrors = opts.exposeInternalErrors ?? process.env.NODE_ENV !== 'production';
  const loggerInstance: FastifyBaseLogger =
    opts.logger === false
      ? pino({ level: 'silent' })
      : typeof opts.logger === 'object'
        ? opts.logger
        : buildLogger(env);

  // Which connection is the reverse proxy (security/trust-proxy.ts). `false`
  // while the flag is off: then no forwarded header and no inbound request id
  // is believed, from anyone.
  const trustProxy: ProxyTrust | false = env.ADMINIUM_TRUST_PROXY
    ? compileProxyTrust(env.ADMINIUM_TRUSTED_PROXIES ?? DEFAULT_TRUSTED_PROXIES)
    : false;

  const app = fastify({
    loggerInstance,
    /*
     * Under `adminium dev` every open screen of a folder app asks once a
     * second whether it was rebuilt. Two log lines a second per open tab
     * would bury everything else the terminal says, so that one address is
     * served without a request line. Nothing else is, anywhere.
     */
    ...(opts.appDevBuild === undefined
      ? {}
      : {
          logController: new LogController({
            disableRequestLogging: (request: { url?: string; method?: string }) =>
              request.method === 'GET' && DEV_BUILD_ADDRESS.test((request.url ?? '').split('?')[0] ?? ''),
          }),
        }),
    /**
     * Destroy what is left when the server closes, instead of waiting on it.
     *
     * Fastify's default is `'idle'`, which closes idle keep-alive sockets and
     * waits for active ones — and an upgraded WEBSOCKET is never idle. The app
     * shell opens one the moment anyone is signed in (`dashboard/app/ws.ts`),
     * so a single open browser tab made `app.close()` a promise that never
     * settled: Ctrl-C reached the handler, the handler called close, and the
     * terminal sat there while the server went on serving. `adminium` is a
     * foreground process whose lifetime is a terminal session; when its
     * operator asks it to stop, it stops. In-flight requests still get the
     * onClose hooks and the drain — this only governs what happens to sockets
     * that would otherwise hold the process open forever.
     */
    forceCloseConnections: true,
    // `req_` + 8 lowercase hex chars, e.g. req_8f2a91cd. An inbound
    // x-request-id is honored only from a trusted proxy, which is the same
    // test the X-Forwarded-* headers pass. Fastify's `requestIdHeader` is not
    // used for it: that would take the header from any connection once the
    // flag is on.
    requestIdHeader: false,
    genReqId: (req: IncomingMessage) => {
      const inbound = req.headers['x-request-id'];
      if (
        trustProxy !== false &&
        typeof inbound === 'string' &&
        inbound !== '' &&
        trustProxy(req.socket.remoteAddress, 0)
      ) {
        return inbound;
      }
      return `req_${randomBytes(4).toString('hex')}`;
    },
    // NEVER a bare `true`: that trusts every hop, so proxy-addr returns the
    // LEFT-most (fully client-supplied) X-Forwarded-For entry as `request.ip`,
    // and an attacker rotating the header gets a fresh rate-limit bucket per
    // request and forges the audit trail's source ip. And never a hop count:
    // Fastify 5.12.1 made a number trust nobody (GHSA-3m5p-2c4r-xxw2). The
    // function trusts the immediate peer when its address is listed, so
    // `request.ip` is the RIGHT-most entry, the one the proxy itself appended,
    // which no client controls. The documented deployment is a single reverse
    // proxy ("behind Caddy/TLS").
    trustProxy,
    bodyLimit: 1_048_576, // 1 MiB JSON; multipart gets its own limits
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // A public demo: first of every hook, so whatever a request touches is its visitor's (`demo/visitors.ts`).
  if (opts.demo !== undefined) {
    const { demo } = opts;
    await demo.copies.open();
    registerDemoVisitors(app, { ...demo, origin: env.ADMINIUM_PUBLIC_ORIGIN, domain: env.ADMINIUM_DEMO_COOKIE_DOMAIN });
    registerPickEnd(app, env.ADMINIUM_DEMO_COOKIE_DOMAIN);
    const stop = demo.start((err, what) => app.log.error({ err }, what));
    app.addHook('onClose', async () => {
      stop();
    });
  }

  // Who each route is for, staff or the public: FIRST, so it sees every route
  // registered anywhere in the tree (`security/route-audience.ts`).
  const routeAudience = createRouteAudienceRegistry();
  app.decorate('routeAudience', routeAudience);
  app.addHook('onRoute', (route) => routeAudience.record(route));

  // OpenAPI collection, when asked for. FIRST, before anything that can
  // register a route: @fastify/swagger collects through its own `onRoute` hook,
  // and Fastify 5 snapshots the hook array into each child scope as that scope
  // is created — so a collector added after `registerRoutes` would see an empty
  // tree, exactly the way `plugins/rbac.ts` describes for decorators. Imported
  // dynamically so a boot that did not ask for a spec never loads it.
  if (opts.openapi === true) {
    const { default: fastifySwagger } = await import('@fastify/swagger');
    await app.register(fastifySwagger, {
      openapi: {
        openapi: '3.1.0',
        info: OPENAPI_INFO,
        servers: [{ url: '/', description: 'This instance' }],
        components: { securitySchemes: OPENAPI_SECURITY_SCHEMES },
      },
      // Converts the zod schemas the routes declare; without it every route
      // serializes as an untyped body.
      transform: jsonSchemaTransform,
    });
  }

  // The -item-9 audit-coverage ledger. Collected HERE — not from a test —
  // because `onRoute` fires during registration and `composeServer` has
  // registered everything by the time it returns; there is no later moment at
  // which a hook could still see the routes. (`printRoutes()` is not a way
  // round that: it returns formatted ASCII and never exposes `route.config`,
  // which is where the marker lives.) Fastify 5 snapshots hook arrays into each
  // child scope at creation, so this hook — added before any scope exists —
  // reaches every route in the tree, exactly as the schema check below does.
  const auditCoverage = createAuditCoverageRegistry();
  app.decorate('auditCoverage', auditCoverage);
  // Trial mode and the hosted profile: every "is this allowed?" (`trial/policy.ts`), for the routes that ask.
  const policy = trialPolicy(env);
  app.decorate('trialPolicy', policy);
  // The guards where own code would take effect (an upload staged, a hook imported, a build run) ask it too,
  // for as long as this server runs.
  const releaseOwnCodePolicy = useOwnCodePolicy(policy);
  app.addHook('onClose', async () => {
    releaseOwnCodePolicy();
  });
  // The same for row limits: every route says how it treats a person held to some rows (`rbac/row-coverage.ts`).
  const rowCoverage = createRowCoverageRegistry(ROW_COVERAGE);
  app.decorate('rowCoverage', rowCoverage);

  // Every /api route must declare a schema — no untyped routes.
  app.addHook('onRoute', (route) => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    if (!route.url.startsWith('/api/')) return;
    if (methods.every((method) => method === 'HEAD' || method === 'OPTIONS')) return;
    if (route.schema === undefined) {
      throw new Error(
        `route ${methods.join(',')} ${route.url} registered without a schema`,
      );
    }
    // Records the mark, and THROWS on a malformed one — same boot-time failure
    // the unknown-rate-bucket check makes (plugins/core.ts).
    auditCoverage.record(route);
    rowCoverage.record(route);
  });

  // U+0000 in a path parameter or the query string: one 400 before any route
  // reads it, on every engine and store (security/nul-bytes.ts).
  app.addHook('preValidation', refuseNulInRequest);

  // The request id is echoed on every response.
  app.addHook('onSend', async (request, reply) => {
    void reply.header('x-request-id', request.id);
  });

  // What a ledger's refusal says is left, and of what, is for somebody who may read the ledger's own rows:
  // taken out for everybody else before any route's refusal is answered (`ledgers/tell.ts`).
  app.addHook('onError', async (request, _reply, error) => {
    await hideLedgerFigures(error, wholeTableReader(opts.metaDb, request));
  });

  // Global error envelope.
  app.setErrorHandler((error: FastifyError, request, reply) => {
    const requestId = request.id;

    if (error instanceof AppError) {
      if (error.logged !== undefined) request.log.info({ refused: error.logged, code: error.code }, error.message);
      void reply
        .status(error.statusCode)
        .send(errorEnvelope(error.code, error.message, requestId, error.details));
      return;
    }

    // A lock conflict from a transaction no `mapDbError` watched (a parent
    // form's COMMIT, a multi-row settle): the person can try again, and a 500
    // would tell them something broke (`crud/db-errors.ts` rule 5).
    // A read met a table being changed: it has words of its own.
    if (isWriteConflict(error)) {
      const conflict = request.method === 'GET' || request.method === 'HEAD' ? readHeldUp() : writeConflict();
      void reply
        .status(conflict.statusCode)
        .send(errorEnvelope(conflict.code, conflict.message, requestId, conflict.details));
      return;
    }

    // MySQL keeping its binary log by statement, on a path no `mapDbError`
    // watched (a form with its lines, a total that moves): what to change and
    // where, never a 500 with MySQL's own words.
    if (isBinlogRefusal(error)) {
      const refusal = binlogRefusal();
      request.log.warn({ err: error }, 'a save was refused: the MySQL server keeps its binary log by statement (binlog_format)');
      void reply.status(refusal.statusCode).send(errorEnvelope(refusal.code, refusal.message, requestId, refusal.details));
      return;
    }

    // The source database refusing a write for want of a right, on a path no
    // `mapDbError` watched (a link row, a parent total, an undo): the same 403
    // a watched path gives, never a 500 (`connections/privileges.ts`). On a
    // read (GET) it is a read the role may not make, said as one: "may not
    // change this table" on a list sent people to grant writes they had.
    if (isPrivilegeRefusal(error)) {
      const refusal = request.method === 'GET' || request.method === 'HEAD' ? readRefusal(error) : privilegeRefusal();
      void reply
        .status(refusal.statusCode)
        .send(errorEnvelope(refusal.code, refusal.message, requestId, refusal.details));
      return;
    }

    if (Array.isArray(error.validation) && error.validation.length > 0) {
      const details = {
        in: error.validationContext ?? 'body',
        issues: mapValidationIssues(error.validation),
      };
      void reply
        .status(422)
        .send(
          errorEnvelope(
            'VALIDATION_FAILED',
            `Request ${error.validationContext ?? 'input'} failed validation.`,
            requestId,
            details,
          ),
        );
      return;
    }

    const statusCode =
      typeof error.statusCode === 'number' && error.statusCode >= 400 ? error.statusCode : 500;
    const code = CODE_BY_STATUS[statusCode];

    if (statusCode < 500 && code !== undefined) {
      void reply.status(statusCode).send(errorEnvelope(code, error.message, requestId));
      return;
    }

    // Unexpected: full stack to the log under the same requestId; message
    // hidden from the client in production.
    request.log.error({ err: error }, 'unhandled error');
    const message = exposeInternalErrors
      ? error.message
      : 'Something went wrong. Share the request id with support.';
    void reply.status(500).send(errorEnvelope('INTERNAL', message, requestId));
  });

  // Design mode's rules come first: a request to a name it does not answer to never reaches anything else.
  if (opts.design !== undefined) {
    app.decorate('sessionCookieName', designSessionCookie(opts.design.port));
    registerDesignMode(app, opts.design);
  }
  if (opts.sharedHosts !== undefined) registerSharedHosts(app, opts.sharedHosts);
  // The operator's addresses: the only names this server answers to, and where links in email point (`trial/operator-hosts.ts`).
  const operatorHosts = operatorHostsOf(env);
  app.decorate('operatorHosts', operatorHosts);
  if (operatorHosts !== null) {
    registerOperatorHosts(app, operatorHosts);
    if (opts.metaDb !== undefined && opts.metaDb !== null) await holdOperatorOrigin(opts.metaDb, operatorHosts.origin);
  }
  // The Designer's preview on its own address (`designer/live-preview.ts`). Never under `adminium design`, which has its own two names.
  const livePreview = opts.design === undefined ? livePreviewOf(env, operatorHosts) : null;
  app.decorate('livePreview', livePreview);
  if (livePreview !== null) registerLivePreview(app, livePreview);
  // What the server's operator holds back (every public page hidden), read before the server answers anything (`operator/holds.ts`).
  // Where an operator can hold the pages, every public page counts as hidden until it has been read once; a
  // failed read is tried again every 30 s.
  const holdable = policy.profile !== 'off' || env.ADMINIUM_OPERATOR_LISTEN !== undefined;
  const operatorHolds = createOperatorHolds(opts.metaDb ?? null, {
    holdable,
    onRetryFailed: (err) => app.log.error({ err }, holdable ? 'the operator holds still cannot be read; every public page stays hidden' : 'the operator holds still cannot be read'),
  });
  app.decorate('operatorHolds', operatorHolds);
  app.addHook('onReady', async () => {
    const failed = await operatorHolds.load();
    if (failed !== null) {
      app.log.error(
        { err: failed },
        holdable ? 'the operator holds could not be read; every public page is hidden until they can be, tried again every 30 seconds' : 'the operator holds could not be read; tried again every 30 seconds',
      );
    }
  });
  app.addHook('onClose', async () => {
    operatorHolds.close();
  });
  // What went wrong here, told to the server's operator without a word of what was in it (`error-reports/reports.ts`):
  // off until the operator switches it on, and not there at all on a server nobody operates.
  app.decorate(
    'errorReports',
    installErrorReports(app, {
      meta: opts.metaDb,
      dataDir: env.ADMINIUM_DATA_DIR,
      operated: env.ADMINIUM_OPERATOR_LISTEN !== undefined && env.ADMINIUM_OPERATOR_EVENTS_URL !== undefined,
      integrityOf: (kind, key, version) => app.packageReviews.integrityOf(kind, key, version),
    }),
  );
  // Pages strangers reach: hidden from search engines and without pay pages where the policy says so,
  // and hidden altogether while the operator holds them back or once a trial has ended (`trial/public-pages.ts`).
  // Coming-soon customer addresses and their staff preview (`surfaces/coming-soon.ts`), gated in the same hook.
  const skinDrafts = createSkinDrafts();
  app.decorate('skinDrafts', skinDrafts);
  // The Designer's preview name: `localhost` under `adminium design`, the operator's preview address on a server people reach.
  const designerPreviewHost = (request: FastifyRequest): boolean => (opts.design !== undefined ? hostRole(request.headers.host, opts.design.port) === 'preview' : onPreviewHost(livePreview, request));
  // A skin session's framed preview there (`designer/preview.ts`): it opens the address it previews, coming soon or not.
  const skinFrameOn = (request: FastifyRequest, address: string): boolean => {
    return designerPreviewHost(request) && skinFrameOfCookies(skinDrafts, request.headers.cookie)?.address === address;
  };
  const comingSoon = createComingSoon({ meta: opts.metaDb ?? null, secret: env.ADMINIUM_SECRET, holds: operatorHolds, skinFrameOn });
  app.decorate('comingSoon', comingSoon);
  registerPublicPages(app, policy, { holds: operatorHolds, meta: opts.metaDb ?? null, comingSoon, mark: opts.demo?.pages.tagFor });
  opts.demo?.pages.register(app);
  // Past a trial's end date: every write refused but a short list (`trial/read-only.ts`).
  registerTrialReadOnly(app, policy);
  // `staticRoot` rides along so core can hash the served index.html's inline
  // scripts into the CSP allowance (plugins/core.ts).
  await app.register(corePlugin, { env, staticRoot: opts.staticRoot });
  // Whether maps are on is a setting: without a store, nobody has answered and they are.
  if (opts.metaDb !== undefined && opts.metaDb !== null) app.maps.attach(settingsRepo(opts.metaDb));
  await app.register(authPlugin, {
    env,
    metaDb: opts.metaDb ?? null,
    deliverResetToken: opts.onPasswordResetToken,
    deliverEmailChangeToken: opts.onEmailChangeToken,
  });
  // The assistant's way to this server's own routes, as the signed-in person. After auth (its
  // hook reads who is asking) and before any route scope, so it reaches every route.
  await app.register(assistantDoorPlugin);
  // Learns where links in email point from a settings admin's writes
  // (security/public-origin.ts). Before any route scope exists, like the hooks
  // above, so it reaches the routes compose.ts registers too.
  await app.register(publicOriginPlugin);
  // Surfaces before the dashboard: `/apps/<key>/<side>/*` is more specific than
  // the dashboard's root wildcard either way, but registering in this order
  // makes the precedence a property of the file rather than of find-my-way.
  // Asked once: a static root without the assistant's loader (an older or a partial build) sends no page a
  // tag for a script that is not there.
  const loaderPresent = opts.staticRoot !== undefined && opts.staticRoot !== '' && existsSync(join(resolve(opts.staticRoot), MILO_LOADER_PATH));
  // The operator's check of uploaded packages (`add-ons/package-review.ts`): off on an ordinary server.
  const packageReviews =
    opts.metaDb === undefined
      ? NO_PACKAGE_REVIEWS
      : createPackageReviews({
          meta: opts.metaDb,
          on: env.ADMINIUM_PACKAGE_REVIEW === 'operator',
          perDay: env.ADMINIUM_PACKAGE_UPLOADS_PER_DAY,
          stores: { 'add-on': createAddOnStore({ dataDir: env.ADMINIUM_DATA_DIR }), app: createAppStore({ dataDir: env.ADMINIUM_DATA_DIR }) },
          // A catalogue add-on installed before downloads recorded their hash is the catalogue's: never held.
          catalogue: publishedReleases(createAddOnStore({ dataDir: env.ADMINIUM_DATA_DIR })),
        });
  app.decorate('packageReviews', packageReviews);
  await app.register(surfacesPlugin, {
    ...(opts.surfaces === undefined ? {} : { surfaces: opts.surfaces }),
    ...(opts.installedApps === undefined ? {} : { installed: opts.installedApps }),
    ...(opts.packedFiles === undefined ? {} : { packed: opts.packedFiles }),
    ...(opts.appDevBuild === undefined ? {} : { devBuild: opts.appDevBuild }),
    ...(opts.metaDb === undefined ? {} : { metaDb: opts.metaDb }),
    ...(opts.surfaceAssistant === undefined ? {} : { assistant: { on: opts.surfaceAssistant, loaderPresent: () => loaderPresent } }),
    // For the `surface-config.json` route — the same envelope connection DSNs
    // use, so the publishable key is re-readable here exactly as it is on the
    // Studio reveal path.
    crypto: dsnCryptoFromSecret(env.ADMINIUM_SECRET),
    // A shop's own skin packages are add-ons: their files are read from the add-on store (plan 83 C2).
    skinFiles: createAddOnStore({ dataDir: env.ADMINIUM_DATA_DIR }),
    // A skin not yet packed (the Designer's), worn by a staff preview only.
    skinDrafts,
    // A skin the operator has not passed is served to nobody, and to its renderer only on the preview's address.
    packageReviews,
    onPreviewHost: (request) => onPreviewHost(livePreview, request),
    // The operator's admin page may frame a held skin's preview, there and nowhere else.
    operatorOrigin: livePreview === null ? null : (env.ADMINIUM_OPERATOR_ORIGIN ?? null),
    onSkinFrameHost: designerPreviewHost,
    demo: opts.demo !== undefined,
  });
  await app.register(staticPlugin, { root: opts.staticRoot });

  // Unknown route → 404 envelope; non-API GET/HEAD falls back to the SPA
  // index when a dashboard build is being served (05/09 request lifecycle).
  app.setNotFoundHandler(async (request, reply) => {
    const isApi = request.url.startsWith('/api/');
    const isDocument = request.method === 'GET' || request.method === 'HEAD';
    const path = request.url.split('?')[0] ?? request.url;

    // The pay page answers its own paths, on every host. One it does not know
    // is not there: never a surface's index, never the dashboard's, which a
    // customer host must not serve and a customer holding a link must not see.
    // The mail door the same way (its own pages answer every GET under `/m/`; this is the rest).
    if (path === PAY_PREFIX || path.startsWith(`${PAY_PREFIX}/`) || path === MAIL_DOOR_PREFIX || path.startsWith(`${MAIL_DOOR_PREFIX}/`)) {
      return reply.status(404).send(errorEnvelope('NOT_FOUND', `Route ${request.method}:${path} not found.`, request.id));
    }

    // A MAPPED host's fallback is the mapped surface's index, ahead of every
    // other branch. Normally the root-level serve hook in plugins/surfaces.ts
    // has already answered these requests; this branch is the same decision
    // restated where the other two fallbacks live, so that a request reaching
    // this handler by any path an onRequest hook did not cover still cannot
    // fall through to the dashboard's index on a host the operator pointed at
    // an app.
    const mapped = isApi || !isDocument ? null : await app.surfaceForHost(request);
    if (mapped !== null && !isHostReservedPath(request.url.split('?')[0] ?? request.url, mapped.side)) {
      // A host mapped to an instance answers as that instance's install.
      const settings = await app.surfaceSettings?.read();
      const instance = settings === undefined ? null : (domainMappingFor(settings, request.host, normalizeHost)?.instance ?? null);
      if (await app.surfaceGate(mapped, request, reply, instance)) return reply;
      return app.sendSurfaceIndex(request, reply, mapped);
    }

    // A deep link INTO a hosted surface falls back to that surface's own
    // index, never the dashboard's — otherwise every client-side route in a
    // hosted app paints the dashboard shell instead. The gate runs here too:
    // this path is reached WITHOUT the static route's hooks (a prefix with no
    // trailing slash matches no route at all), so skipping it would serve a
    // staff bundle to anyone who trimmed a character off the URL.
    const surface = isApi ? null : app.surfaceForUrl(request.url);
    if (surface !== null && isDocument) {
      if (await app.surfaceGate(surface, request, reply)) return reply;
      return app.sendSurfaceIndex(request, reply, surface);
    }

    // NOTE: this handler is `async` (the surface gate awaits), so every branch
    // must RETURN the reply. The `void reply.sendFile(); return;` form that
    // stood here works only in a sync handler — under async, Fastify resolves
    // the handler's undefined before the file stream attaches and answers 200
    // with an empty body. Caught by the pre-existing fallback tests.
    // A file of the build that is not there is not there: the dashboard's page is never the answer to a
    // script or a stylesheet (a stale build would otherwise hand a browser HTML where it asked for a module).
    const missingAsset = (request.url.split('?')[0] ?? '').startsWith('/assets/');
    if (!isApi && app.spaRoot !== null && isDocument && !missingAsset) {
      return reply.sendFile('index.html');
    }
    return reply
      .status(404)
      .send(
        errorEnvelope('NOT_FOUND', `Route ${request.method}:${request.url} not found.`, request.id),
      );
  });

  await registerRoutes(app, env);

  // Auth + me + bootstrap resources under the same prefix.
  await app.register(
    async (api) => {
      await api.register(authRoutes);
      await api.register(meRoutes);
      await api.register(bootstrapRoutes);

      // First-run setup + About. Both need a meta store to say anything at
      // all, so — unlike auth, whose 503 is itself the answer — they are
      // wired only when one is configured. Composition roots that want
      // injected services (tests with a stubbed release feed, the CLI)
      // build the server without `metaDb` and register these factories
      // themselves, exactly as the LLM/settings resources are wired.
      const meta = opts.metaDb;
      if (meta !== undefined && meta !== null) {
        await api.register(setupRoutes({ service: createSetupService({ meta, hashPassword, tokenRequired: opts.setupTokenRequired, policy }) }));
        await api.register(
          aboutRoutes({ meta, policy, updates: createUpdateCheckService({ meta, version: APP_VERSION, policy }) }),
        );
      }
    },
    { prefix: API_PREFIX },
  );

  return app;
}

/** The fully-typed (Zod type provider) server instance. */
export type AdminiumServer = Awaited<ReturnType<typeof buildServer>>;
