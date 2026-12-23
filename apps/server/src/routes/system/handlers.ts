// SPDX-License-Identifier: MIT
/** Handlers for the system resource (route-module layout). */
import { settingsRepo, type MetaDb } from '@adminium/meta';
import { sql } from 'kysely';

import type { Env } from '../../config/env.js';
import { connectProviders } from '../../connect/providers.js';
import { demoSeedAvailable } from '../../desktop/demo-seed.js';
import { startPromptWaiting, startPromptWaitsUntil } from '../../designer/start-prompt.js';
import { startTemplateWaiting } from '../../designer/start-template.js';
import { lanShareActive } from '../../desktop/lan-share.js';
import { sitesEnabled } from '../../sites/document.js';
import type { YourDatabaseState } from '../../project/your-database-state.js';
import { trialPolicy } from '../../trial/policy.js';
import { APP_VERSION } from '../../version.js';
import type { SystemHealthzReply, SystemInfoReply, SystemReadyzReply } from './schema.js';

/**
 * LIVENESS: the process is up and serving. No dependency checks, on purpose —
 * a liveness probe that fails on a dependency asks the orchestrator to restart a
 * process whose problem a restart cannot fix, turning a database blip into a
 * crash-loop.
 *
 * This is what the Dockerfile HEALTHCHECK runs, and it answers exactly one
 * question: "is this the API, and is it serving?" (It hits `/api/v1/healthz`
 * rather than bare `/healthz` because the latter has no route and would be
 * answered by the SPA history fallback with index.html + 200 — i.e. "healthy"
 * as long as the static files exist on disk.) It does NOT tell you the meta
 * store is reachable; {@link readyz} is the probe that does.
 */
export function healthz(): SystemHealthzReply {
  return { ok: true, version: APP_VERSION, uptime: process.uptime() };
}

/**
 * READINESS (lists `/readyz` beside `/healthz`): can this instance actually
 * serve a request? That means the meta store — without it every authenticated
 * route 500s, however alive the process is — and the bundled packages seeded.
 *
 * Load balancers and orchestrators key traffic on THIS, not on `healthz`: an
 * instance whose Postgres has died or been partitioned away is live but
 * useless, and should stop receiving traffic without being restarted.
 *
 * One `SELECT 1` — enough to prove the pool can hand out a working connection,
 * cheap enough to run on a probe interval.
 */
export async function readyz(meta: MetaDb | null, seeding = false, addOnsLoading: boolean | null = null): Promise<SystemReadyzReply> {
  /*
   * Not ready until the boot has put the bundled apps and add-ons in the
   * store either: a script that installs an app the moment this says yes
   * would otherwise be checked against a store that is still filling, and
   * its install refused for a change no one made. A few seconds, once a boot.
   */
  const packages = seeding ? 'seeding' : 'ok';
  /*
   * `?deep=1` (null: not asked): the add-ons' code too, which the boot loads
   * in the background after the server answers. A waker waits on this, so the
   * first request it sends finds every add-on there.
   */
  const deep = addOnsLoading === null ? {} : { addOns: addOnsLoading ? ('loading' as const) : ('ok' as const) };
  if (meta === null) {
    return { ok: false, version: APP_VERSION, checks: { meta: 'not-configured', packages, ...deep } };
  }
  try {
    await sql`select 1`.execute(meta.db);
    return { ok: !seeding && addOnsLoading !== true, version: APP_VERSION, checks: { meta: 'ok', packages, ...deep } };
  } catch {
    // Deliberately not surfacing the driver's message: a connection error
    // routinely quotes the whole DSN ("password authentication failed for user
    // … host=…"), and this route is unauthenticated.
    return { ok: false, version: APP_VERSION, checks: { meta: 'unreachable', packages, ...deep } };
  }
}

export interface SystemInfoDeps {
  env: Env;
  /** `null` when the server booted without a meta store; every field stays answerable. */
  meta: MetaDb | null;
  /** Whether this server runs Adminium Designer. */
  designer?: 'local' | 'live' | 'off' | undefined;
  /** Whether `adminium design` signs its owner in with a one-use link. */
  designerLink?: boolean | undefined;
  /** The Designer has a preview here: always under `adminium design`, on a server people reach only with a preview address. */
  designerPreview?: boolean | undefined;
  /** The user's own database's state (`project/your-database-state.ts`); none when left out. */
  ownDatabase?: (() => YourDatabaseState | null) | undefined;
  /** The clock the trial's days are counted on. Default `Date.now`. */
  now?: (() => number) | undefined;
  /**
   * Whether a model is there for the start prompt to run on: the instance's default connection and model, not refused.
   * Absent (a harness with no AI layer): none is.
   */
  hasDefaultModel?: (() => Promise<boolean>) | undefined;
}

/**
 * Build/runtime info + the capability flags. `dialect` reports the
 * connected meta store, or `null` when the server booted without one (the
 * wave-1 behavior the schema still allows, and what a pre-bootstrap install
 * looks like).
 *
 * NO FLAG HERE IS A CONSTANT. `runtime`, `networkFeaturesAllowed` and `lanShare`
 * come off the environment this process was booted with, `smtpConfigured` off
 * the meta store — which is why this is async, and why it is worth the one
 * indexed primary-key read per call rather than a value baked at compose time:
 * SMTP is editable from Settings, so a cached answer would leave the "Configure
 * SMTP to send email" state showing on a page whose Send button now works.
 *
 * `lanShare` is env-derived and therefore constant for a process lifetime — but
 * that is the whole truth of it, not a limitation: the toggle is applied by
 * RE-FORKING this process (`config.json` → `ADMINIUM_HOST` → a new child), so a
 * change of answer and a change of process are the same event. There is no
 * moment at which a fresh read here would say something this boot's environment
 * does not.
 *
 * The no-meta case is not a degradation to paper over: without a meta store the
 * `email.smtp` setting does not exist, so email genuinely cannot send, and
 * `false` is the correct answer rather than an "unknown" the SPA would have to
 * invent a third state for.
 */
export async function systemInfo(deps: SystemInfoDeps): Promise<SystemInfoReply> {
  const { env, meta } = deps;
  return {
    version: APP_VERSION,
    designer: { mode: deps.designer ?? 'off', link: deps.designerLink === true, preview: deps.designerPreview === true, startPrompt: await startPromptOpen(env, meta, deps.designer ?? 'off', deps.hasDefaultModel), startPromptWaitsUntil: await waitsUntil(env, meta, deps.designer ?? 'off'), startTemplate: await startTemplateOpen(env, meta, deps.designer ?? 'off') },
    node: process.version,
    dialect: meta?.dialect ?? null,
    runtime: env.ADMINIUM_RUNTIME,
    // A template may have been built on a server with mail set up; a demo sends none.
    // A public demo keeps every mail for its visitor, so what sends one is on.
    smtpConfigured: env.ADMINIUM_DEMO_MODE || (trialPolicy(env).allows('mailOut').allowed && (await smtpConfigured(meta))),
    networkFeaturesAllowed: env.ADMINIUM_NETWORK_FEATURES,
    sites: sitesEnabled(),
    lanShare: lanShareActive(env),
    deployLink: env.ADMINIUM_DEPLOY_LINK,
    presence: env.ADMINIUM_PRESENCE,
    // The SAME predicate compose registers the route on — see `demo-seed.ts`.
    desktopDemo: demoSeedAvailable(env),
    connect: connectProviders(env).map((provider) => ({ provider: provider.id })),
    trial: trialInfo(env, deps.now?.() ?? Date.now()),
    ownDatabase: ownDatabaseInfo(deps.ownDatabase?.() ?? null),
    demo: env.ADMINIUM_DEMO_MODE ? { accounts: env.ADMINIUM_DEMO_ACCOUNTS } : null,
    offByOperator: offByOperator(env),
    // Uploads held until the server's operator has checked them (`add-ons/package-review.ts`): Studio says so at the upload.
    packageReview: env.ADMINIUM_PACKAGE_REVIEW === 'operator',
  };
}

/**
 * Whether the operator's start prompt waits to run, and can: only where the Designer runs (which is where its route
 * is), on a live server only while its switch is on, and only with a model to run it on. Otherwise the first-run
 * wizard would offer a build that is refused the moment it starts, and the person would read a failure instead of
 * an empty dashboard.
 */
async function startPromptOpen(env: Env, meta: MetaDb | null, designer: 'local' | 'live' | 'off', hasDefaultModel: (() => Promise<boolean>) | undefined): Promise<boolean> {
  if (meta === null || designer === 'off') return false;
  if (!(await startPromptWaiting({ meta, prompt: env.ADMINIUM_DESIGNER_START_PROMPT_B64 ?? env.ADMINIUM_DESIGNER_START_PROMPT_FILE ?? null }))) return false;
  if (designer === 'live' && (await settingsRepo(meta).get('designer.live').catch(() => false)) !== true) return false;
  return hasDefaultModel === undefined ? false : await hasDefaultModel().catch(() => false);
}

/**
 * Whether the operator's start template waits to be offered, and can be: where the Designer runs, on a live server
 * only while its switch is on, and only where sites are on. Its Remix card needs no model: nothing runs before the yes.
 */
async function startTemplateOpen(env: Env, meta: MetaDb | null, designer: 'local' | 'live' | 'off'): Promise<boolean> {
  if (meta === null || designer === 'off') return false;
  if (!(await startTemplateWaiting({ meta, template: env.ADMINIUM_DESIGNER_START_TEMPLATE ?? null }).catch(() => false))) return false;
  return designer !== 'live' || (await settingsRepo(meta).get('designer.live').catch(() => false)) === true;
}

/** When a start prompt refused at the operator's cap starts again by itself (ms), or null. */
async function waitsUntil(env: Env, meta: MetaDb | null, designer: 'local' | 'live' | 'off'): Promise<number | null> {
  if (meta === null || designer === 'off') return null;
  return startPromptWaitsUntil({ meta, prompt: env.ADMINIUM_DESIGNER_START_PROMPT_B64 ?? env.ADMINIUM_DESIGNER_START_PROMPT_FILE ?? null }).catch(() => null);
}

/** The switches the dashboard explains before anyone signs in (the connect wizards' SQLite choice) or without a reply of its own. */
const SWITCHES = ['sqliteSources', 'storageDestinations', 'webhooks', 'metaStoreRoutes', 'packageUploads', 'designerUploads', 'ownBuilds'] as const satisfies readonly (keyof SystemInfoReply['offByOperator'])[];

function offByOperator(env: Env): SystemInfoReply['offByOperator'] {
  const policy = trialPolicy(env);
  const answer = (question: (typeof SWITCHES)[number]) => {
    const { allowed, reason } = policy.allows(question);
    return { allowed, reason };
  };
  return Object.fromEntries(SWITCHES.map((question) => [question, answer(question)])) as SystemInfoReply['offByOperator'];
}

/** The trial's clock and the Upgrade address, as the banners read them. */
function trialInfo(env: Env, now: number): SystemInfoReply['trial'] {
  const policy = trialPolicy(env);
  const state = policy.trial(now);
  return { on: state.on, endsAt: state.endsAt, daysLeft: state.daysLeft, upgradeUrl: policy.upgradeUrl };
}

/**
 * Is `adminium_settings.email.smtp` set?
 *
 * THE TRY/CATCH IS THE POINT, and it is the same argument {@link readyz} makes
 * one function up. This route was a pure function until the flags arrived;
 * adding a database read to it means a meta-store blip — or one row of stored
 * JSON that no longer parses — can now throw, and an unhandled throw here costs
 * the caller the WHOLE reply, including `runtime` and `networkFeaturesAllowed`,
 * which come off the environment and were never in doubt.
 *
 * That is not a hypothetical inconvenience: `/system/info` is unauthenticated
 * precisely so pre-auth screens can ask it, and `/forgot` disables its Send
 * button when it cannot get an answer. A 500 here would take password reset down
 * with the settings table.
 *
 * `false` on failure is the same answer the no-meta case gives, and it is the
 * conservative one: it offers an explanation instead of a Send button that drops
 * mail. The log line is what stops it from being a silent lie to the operator.
 */
async function smtpConfigured(meta: MetaDb | null): Promise<boolean> {
  if (meta === null) return false;
  try {
    return (await settingsRepo(meta).get('email.smtp')) !== null;
  } catch {
    // Deliberately not surfacing the driver's message — same reason readyz
    // does not: a connection error routinely quotes the whole DSN, and this
    // route is unauthenticated.
    return false;
  }
}

/** The user's database for a reply anyone may read: the state and reason class, never its host or login. */
function ownDatabaseInfo(state: YourDatabaseState | null): SystemInfoReply['ownDatabase'] {
  return state === null ? null : { state: state.state, reason: state.reason, readOnly: state.readOnly };
}
