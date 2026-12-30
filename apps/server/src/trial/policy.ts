// SPDX-License-Identifier: MIT
/**
 * Trial mode and the hosted profile: every "is this allowed?" in one place.
 *
 * Four profiles, each from the environment alone (`config/env.ts`; no
 * setting switches one, no route writes one):
 *
 *   off     an ordinary server: everything here is allowed.
 *   trial   `ADMINIUM_TRIAL_MODE=on`: a stranger is its Super Admin, on the
 *           operator's server, until `ADMINIUM_TRIAL_ENDS_AT`.
 *   hosted  `ADMINIUM_HOSTED_MODE=on`: the same stranger after the Upgrade
 *           What would let their code or their connections reach
 *           the operator stays off; the clock, banners, caps and relay-only
 *           mail go.
 *   demo    `ADMINIUM_DEMO_MODE=on`: anybody, each in a database of their own
 *           (`demo/visitors.ts`). Everything a trial has off is off, and so
 *           are AI, all mail and every change to the setup.
 *
 * Each question is answered `{ allowed, reason }`. `reason` is a stable code
 * the dashboard translates ("Set by the operator", "Read-only: this trial has
 * ended"), null when allowed. A hook is one call, so grep finds every one:
 *
 *   refuseUnlessAllowed(app.trialPolicy, 'webhooks', 'Webhooks are off on this server.');
 *
 * which throws 403 `OFF_BY_OPERATOR` with `details: { question, reason }`
 * (`trial/refuse.ts`).
 *
 * Each switch is one question here, its hook where the effect happens, and
 * a test both ways; a question added later is a row in {@link QUESTIONS} and
 * a row in `trial-policy.test.ts`.
 *
 * The values a profile implies for variables that exist without it
 * (`ADMINIUM_NETWORK_POLICY=strict`, `ADMINIUM_LOCAL_DATABASES=off`,
 * telemetry and map servers off) are enforced in the parsed environment
 * itself (`enforceProfile`, `config/env.ts`), so code that reads those
 * variables needs no hook at all. The matching questions here answer the same.
 */
import type { Env } from '../config/env.js';

declare module 'fastify' {
  interface FastifyInstance {
    /** This server's policy, built once from its environment (`app.ts`). */
    trialPolicy: TrialPolicy;
  }
}

export type Profile = 'off' | 'trial' | 'hosted' | 'demo';

/** Why something is not allowed. Stable: the dashboard and the API's error details carry it. */
export type PolicyReason =
  /** Trial mode switches it off. */
  | 'trial-mode'
  /** The hosted profile keeps it off. */
  | 'hosted-mode'
  /** A public demo keeps it off. */
  | 'demo-mode'
  /** The trial's end date has passed: the instance is read-only, public pages hidden, user mail stopped. */
  | 'trial-ended'
  /** `ADMINIUM_AI_OPERATOR_ONLY`: AI runs on the operator's connection unless it is the user's own key to a fixed provider. */
  | 'operator-ai-only'
  /** `ADMINIUM_AI_OPERATOR_SCOPE=dashboard`: the operator's AI builds dashboards only. */
  | 'operator-ai-scope'
  /** A trial's size caps: a database or the data folder past its limit. */
  | 'size-cap';

export const POLICY_REASONS: readonly PolicyReason[] = ['trial-mode', 'hosted-mode', 'demo-mode', 'trial-ended', 'operator-ai-only', 'operator-ai-scope', 'size-cap'];

export interface PolicyAnswer {
  allowed: boolean;
  /** Null when allowed. */
  reason: PolicyReason | null;
}

/** What the rules read: the profile, the clock, and the operator's AI variables. */
interface RuleContext {
  profile: Profile;
  /** Trial mode, and the end date has passed. */
  ended: boolean;
  aiOperatorOnly: boolean;
  aiOperatorScope: 'dashboard' | null;
  /** `ADMINIUM_PACKAGE_REVIEW=operator`: the operator checks every package uploaded by hand before it is served. */
  packageReview: boolean;
}

type Rule = (ctx: RuleContext) => PolicyReason | null;

/** Allowed or not per profile: `true` keeps it as an ordinary server has it. A demo has off what a trial has, unless said. */
const profiles =
  (trial: boolean, hosted: boolean, demo: boolean = trial): Rule =>
  (ctx) => {
    if (ctx.profile === 'trial') return trial ? null : 'trial-mode';
    if (ctx.profile === 'hosted') return hosted ? null : 'hosted-mode';
    return ctx.profile === 'demo' && !demo ? 'demo-mode' : null;
  };

/** Not past a trial's size caps; a hosted or ordinary server has none. */
const uncappedOutsideTrial: Rule = (ctx) => (ctx.profile === 'trial' ? 'size-cap' : null);

/** Allowed until a trial ends; a hosted or ordinary server has no end. */
const untilTrialEnds: Rule = (ctx) => (ctx.ended ? 'trial-ended' : null);

/** Off in trial mode and under `ADMINIUM_AI_OPERATOR_ONLY`; the hosted profile drops operator AI. */
const unlessOperatorAi: Rule = (ctx) => profiles(false, true)(ctx) ?? (ctx.aiOperatorOnly ? 'operator-ai-only' : null);

/** Every question and its rule, grouped by what they switch off. */
const QUESTIONS = {
  // ── connections ──────────────────────────────────────────────────────────
  /** "Allow databases on this server" (`connections.allowLocalDatabases`). Also locked by `ADMINIUM_LOCAL_DATABASES=off`. */
  localDatabases: profiles(false, false),
  /** A SQLite file as a source, on every front door (the wizards show it disabled with the reason). */
  sqliteSources: profiles(false, false),
  /** The server's own network (private ranges) for sources, webhooks and storage: `ADMINIUM_NETWORK_POLICY=open`. */
  privateNetwork: profiles(false, false),
  /** (A demo's connections are locked with its setup, and its visitors each have a database of their own.) On an operator host, a login other than `ADMINIUM_SOURCE_URL`'s user and database. */
  anyDatabaseLogin: profiles(false, false, true),
  /** `POST /connections/test` without the per-instance rate limit. */
  unlimitedConnectionTests: profiles(false, false),
  /** `/meta/relocate`, `/setup/probe`, `/setup/adopt`: the meta store is fixed by env. */
  metaStoreRoutes: profiles(false, false),
  /** A source host that is not on `ADMINIUM_DATABASE_HOSTS`: otherwise the list is the only hosts allowed. */
  unlistedDatabaseHosts: profiles(false, false),
  /**
   * Renaming, re-setting or removing the user's own database (`yours`, an operator project) in Studio: the
   * operator's environment is its truth, and adminium.app is where it changes (`routes/connections`).
   */
  yourDatabaseEdits: profiles(false, false),
  // ── storage ──────────────────────────────────────────────────────────────
  /** Creating or testing storage destinations; only the default `local` one under the data dir. */
  storageDestinations: profiles(false, false),
  // ── outgoing traffic ─────────────────────────────────────────────────────
  /** The automation webhook action, at save and at run. */
  webhooks: profiles(false, true),
  /** Add-on HTTP for every add-on (the egress client's declared hosts). */
  addOnHttp: profiles(false, true),
  /** Payment provider connections. */
  paymentProviders: profiles(false, true),
  /** Text message providers: connecting one, its door, and asking it what was missed. */
  smsProviders: profiles(false, true),
  /** Mailboxes this server reads mail from: connecting one, and reading it. */
  mailboxes: profiles(false, true),
  /** The owner's malware scanner a stranger's files are handed to: setting one up, and testing it. */
  fileScanner: profiles(false, true),
  /** Map pictures and routing servers (`ADMINIUM_MAP_SERVER` / `_ROUTING_SERVER`, enforced off in trial mode). */
  geoServers: profiles(false, true),
  /** The Designer's picture search and Figma. */
  designerNetwork: profiles(false, true),
  /** The release check (`updates.checkEnabled`, locked off). */
  updateCheck: profiles(false, true),
  /** Usage data (`telemetry.enabled`, and `ADMINIUM_TELEMETRY` enforced off). */
  telemetry: profiles(false, true),
  /** The user's own SMTP server: in trial mode all mail goes through the operator's relay. */
  ownSmtp: profiles(false, true),
  /** Marketing campaigns. */
  marketingCampaigns: profiles(false, true),
  /** Taking today's bounce and spam reports off the do-not-email list: on a trial they hold user mail until tomorrow. */
  liftMailHold: profiles(false, true),
  /** A user-typed `llm.baseUrl`, for every provider. */
  aiBaseUrl: unlessOperatorAi,
  /** AI connections other than the user's own key to a fixed public provider (`openai-compatible`, Ollama). */
  customAiProviders: unlessOperatorAi,
  /** AI of any kind: the assistant, translations, schema help, the Designer, an add-on's own. */
  ai: profiles(true, true, false),
  /** Handing mail to a mail server at all, the account's own mail included. */
  mailOut: profiles(true, true, false),
  // ── setup ────────────────────────────────────────────────────────────────
  /** Changing how the installation is set up: pages, tables, roles, settings, apps and add-ons (`demo/locked-setup.ts`). */
  setupWrites: profiles(true, true, false),
  // ── own code ─────────────────────────────────────────────────────────────
  /**
   * `POST /add-ons/upload`, `/apps/upload` and `/apps/upload-workspace`: under a profile, installs only from the
   * catalogue or the image's bundle, unless the operator checks every upload (`ADMINIUM_PACKAGE_REVIEW=operator`).
   */
  packageUploads: (ctx) => (ctx.packageReview ? null : profiles(false, false)(ctx)),
  /** An uploaded package with a server part (a provider's or an event's server half, deciding code): never under a profile. */
  serverCodeUploads: profiles(false, false),
  /** Designer uploads of site zips, styles and skills, and `PUT` of files. */
  designerUploads: profiles(false, false),
  /** The Designer writing code: hooks, actions, build code, `run_tests` (declarative only). */
  designerCode: profiles(false, false),
  /** Own build commands, and "Start with an app" (it fetches a repository and runs its build). */
  ownBuilds: profiles(false, false),
  /** The Designer's `request_package`. */
  requestPackage: profiles(false, false),
  /** The project's `.env` (read, and the Designer writing a key to it): not read at all. */
  projectDotEnv: profiles(false, false),
  // ── public pages ─────────────────────────────────────────────────────────
  /** Search engines may index public pages: no `noindex`, no disallowing `robots.txt`. */
  searchIndexing: profiles(false, true),
  /** Editing `system.publicOrigin`: the origin is the operator's. */
  publicOriginSetting: profiles(false, false),
  /** Answering any `Host`: otherwise only the public origin and `ADMINIUM_OPERATOR_DOMAINS` (421). */
  anyHost: profiles(false, false),
  /** Mapped domains of the user's own (`publicPages.websites`): only the operator's list. */
  mappedDomains: profiles(false, false),
  /** Pay pages. */
  payPages: profiles(false, true),
  /** Inbound payment webhooks. */
  paymentWebhooks: profiles(false, true),
  // ── past the end date ────────────────────────────────────────────────────
  /** Creating, editing and deleting: read-only once the trial has ended. */
  writes: untilTrialEnds,
  /** Public pages answering at all. */
  publicPages: untilTrialEnds,
  /** User-authored mail (system mail keeps its own quota). */
  userMail: untilTrialEnds,
  // ── size caps: asked only once a cap is passed ───────────────────────────
  /** Adding to a source database past `ADMINIUM_TRIAL_DATA_MAX_MB` of live data: INSERT, UPDATE, DDL that adds. */
  dataOverCap: uncappedOutsideTrial,
  /** Uploads, Designer writes and exports past `ADMINIUM_TRIAL_STORAGE_MAX_MB` in the data folder. */
  storageOverCap: uncappedOutsideTrial,
  /** More source connections than a trial's {@link TRIAL_SOURCE_CONNECTIONS}. */
  extraSourceConnections: uncappedOutsideTrial,
  // ── operator AI ──────────────────────────────────────────────────────────
  /** Customer screens built on the operator's AI connection. */
  customerScreensOnOperatorAi: (ctx) => (ctx.aiOperatorScope === 'dashboard' ? 'operator-ai-scope' : null),
} satisfies Record<string, Rule>;

export type PolicyQuestion = keyof typeof QUESTIONS;
export const POLICY_QUESTIONS = Object.keys(QUESTIONS) as PolicyQuestion[];

/** A trial's size caps, in bytes and counts; null outside trial mode (the hosted profile drops them). */
export interface TrialLimits {
  dataMaxBytes: number;
  uploadMaxBytes: number;
  storageMaxBytes: number;
  emailsPerDay: number;
  emailsPerHour: number;
  /** Source connections at most. */
  sourceConnections: number;
}

/** A trial's source connections, and the relay's hourly mail cap. */
export const TRIAL_EMAILS_PER_HOUR = 20;
export const TRIAL_SOURCE_CONNECTIONS = 3;

const MB = 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;

export type PolicyEnv = Pick<
  Env,
  | 'ADMINIUM_TRIAL_MODE'
  | 'ADMINIUM_HOSTED_MODE'
  | 'ADMINIUM_TRIAL_ENDS_AT'
  | 'ADMINIUM_TRIAL_UPGRADE_URL'
  | 'ADMINIUM_PUBLIC_ORIGIN'
  | 'ADMINIUM_TRIAL_DATA_MAX_MB'
  | 'ADMINIUM_TRIAL_UPLOAD_MAX_MB'
  | 'ADMINIUM_TRIAL_STORAGE_MAX_MB'
  | 'ADMINIUM_TRIAL_EMAIL_MAX_PER_DAY'
  | 'ADMINIUM_AI_OPERATOR_ONLY'
  | 'ADMINIUM_AI_OPERATOR_SCOPE'
> &
  Partial<Pick<Env, 'ADMINIUM_DEMO_MODE' | 'ADMINIUM_NETWORK_POLICY' | 'ADMINIUM_PACKAGE_REVIEW'>>;

export interface TrialState {
  on: boolean;
  /** The end date, ISO 8601 UTC; null outside trial mode. */
  endsAt: string | null;
  /**
   * Whole days left, counting a part day as one, so the last day before the
   * end reads 1. Null outside trial mode AND once the trial has ended: the end
   * is a state read from {@link endsAt}, never a count of 0.
   */
  daysLeft: number | null;
  /** Ended: `now` is at or past the end date. */
  ended: boolean;
}

export interface TrialPolicy {
  profile: Profile;
  /** The answer to one question, at `now` (only the questions of a trial's end read the clock). */
  allows(question: PolicyQuestion, now?: number): PolicyAnswer;
  /** The trial's clock at `now`. */
  trial(now?: number): TrialState;
  /** The Upgrade button's address with `?instance=<ADMINIUM_PUBLIC_ORIGIN>`; null outside trial mode or unset. */
  readonly upgradeUrl: string | null;
  /** A trial's size caps; null outside trial mode. */
  limits: TrialLimits | null;
  /**
   * `ADMINIUM_NETWORK_POLICY=strict`, which both profiles imply: outgoing calls (add-on HTTP among them)
   * never reach this server or its own network.
   */
  strictNetwork: boolean;
}

export function profileOf(env: Pick<Env, 'ADMINIUM_TRIAL_MODE' | 'ADMINIUM_HOSTED_MODE'> & Partial<Pick<Env, 'ADMINIUM_DEMO_MODE'>>): Profile {
  // Two on fails the boot (`config/env.ts`); a caller that built an env by hand still gets the stricter one.
  if (env.ADMINIUM_DEMO_MODE === true) return 'demo';
  if (env.ADMINIUM_TRIAL_MODE) return 'trial';
  if (env.ADMINIUM_HOSTED_MODE) return 'hosted';
  return 'off';
}

/**
 * The profile a RAW environment asks for, before it is parsed: for the project boot, which decides whether to read
 * the folder's `.env` before anything validates the environment that file would fill. On as the schema reads it.
 */
export function rawProfile(raw: Readonly<Record<string, string | undefined>>): Profile {
  const on = (name: string): boolean => ['on', 'true', '1'].includes(raw[name] ?? '');
  return profileOf({ ADMINIUM_DEMO_MODE: on('ADMINIUM_DEMO_MODE'), ADMINIUM_TRIAL_MODE: on('ADMINIUM_TRIAL_MODE'), ADMINIUM_HOSTED_MODE: on('ADMINIUM_HOSTED_MODE') });
}

/**
 * One question that depends on the profile alone (not the clock or an AI variable), for code that runs before the
 * environment is parsed; `packageReview` is the raw `ADMINIUM_PACKAGE_REVIEW` read as on.
 */
export function allowsIn(profile: Profile, question: PolicyQuestion, packageReview = false): PolicyAnswer {
  const reason = QUESTIONS[question]({ profile, ended: false, aiOperatorOnly: false, aiOperatorScope: null, packageReview });
  return { allowed: reason === null, reason };
}

/** The Upgrade address as the button opens it: the operator's page, told which instance as a hint. */
function upgradeUrlOf(env: PolicyEnv): string | null {
  if (!env.ADMINIUM_TRIAL_MODE || env.ADMINIUM_TRIAL_UPGRADE_URL === undefined) return null;
  const url = new URL(env.ADMINIUM_TRIAL_UPGRADE_URL);
  if (env.ADMINIUM_PUBLIC_ORIGIN !== undefined) url.searchParams.set('instance', env.ADMINIUM_PUBLIC_ORIGIN);
  return url.toString();
}

export function trialPolicy(env: PolicyEnv, clock: () => number = Date.now): TrialPolicy {
  const profile = profileOf(env);
  // The end date and the Upgrade address are read when asked: a hand-over changes them while the server runs (`operator/hand-over.ts`).
  const trial = (now: number = clock()): TrialState => {
    if (profile !== 'trial') return { on: false, endsAt: null, daysLeft: null, ended: false };
    const endsAt = env.ADMINIUM_TRIAL_ENDS_AT ?? null;
    const endMs = endsAt === null ? null : Date.parse(endsAt);
    // A trial with no end date fails the boot; one built by hand without it has not ended.
    const ended = endMs !== null && now >= endMs;
    return { on: true, endsAt, daysLeft: endMs === null || ended ? null : Math.ceil((endMs - now) / DAY_MS), ended };
  };

  return {
    profile,
    allows(question, now = clock()) {
      const reason = QUESTIONS[question]({
        profile,
        ended: trial(now).ended,
        aiOperatorOnly: env.ADMINIUM_AI_OPERATOR_ONLY,
        aiOperatorScope: env.ADMINIUM_AI_OPERATOR_SCOPE ?? null,
        packageReview: env.ADMINIUM_PACKAGE_REVIEW === 'operator',
      });
      return { allowed: reason === null, reason };
    },
    trial,
    get upgradeUrl() {
      return upgradeUrlOf(env);
    },
    limits:
      profile === 'trial'
        ? {
            dataMaxBytes: env.ADMINIUM_TRIAL_DATA_MAX_MB * MB,
            uploadMaxBytes: env.ADMINIUM_TRIAL_UPLOAD_MAX_MB * MB,
            storageMaxBytes: env.ADMINIUM_TRIAL_STORAGE_MAX_MB * MB,
            emailsPerDay: env.ADMINIUM_TRIAL_EMAIL_MAX_PER_DAY,
            emailsPerHour: TRIAL_EMAILS_PER_HOUR,
            sourceConnections: TRIAL_SOURCE_CONNECTIONS,
          }
        : null,
    strictNetwork: profile !== 'off' || env.ADMINIUM_NETWORK_POLICY === 'strict',
  };
}

/** An ordinary server's policy: everything allowed. The default of a route or service a harness builds without one. */
export const ORDINARY_POLICY: TrialPolicy = trialPolicy({
  ADMINIUM_TRIAL_MODE: false,
  ADMINIUM_HOSTED_MODE: false,
  ADMINIUM_TRIAL_ENDS_AT: undefined,
  ADMINIUM_TRIAL_UPGRADE_URL: undefined,
  ADMINIUM_PUBLIC_ORIGIN: undefined,
  ADMINIUM_TRIAL_DATA_MAX_MB: 500,
  ADMINIUM_TRIAL_UPLOAD_MAX_MB: 10,
  ADMINIUM_TRIAL_STORAGE_MAX_MB: 1000,
  ADMINIUM_TRIAL_EMAIL_MAX_PER_DAY: 50,
  ADMINIUM_AI_OPERATOR_ONLY: false,
  ADMINIUM_AI_OPERATOR_SCOPE: undefined,
});
