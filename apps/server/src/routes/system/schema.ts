// SPDX-License-Identifier: MIT
/**
 * Zod schemas for the system resource (naming:
 * `<resource><Action><Part>` consts, `z.infer` PascalCase types).
 */
import { z } from 'zod';

import { RUNTIMES } from '../../config/env.js';
import { CONNECT_PROVIDER_IDS } from '../../connect/providers.js';
import { settingLockSchema } from '../../trial/operator-lock.js';

/** Meta-store dialects; `null` until meta wiring (wave 2). */
export const metaDialect = z.enum(['postgres', 'mysql', 'sqlite']);

/**
 * The deployment wrapper, straight off `Env.ADMINIUM_RUNTIME` — the SAME enum,
 * imported rather than re-spelled. This reply is the
 * authority the SPA gates on ("the SPA trusts the server for feature gating and
 * the bridge only for native affordances"), so a copy that drifted from the env
 * schema would be a gate that disagrees with the server it is gating.
 */
export const systemRuntime = z.enum(RUNTIMES);

export const systemHealthzReply = z.object({
  /** Liveness only — always `true` when the process answers at all. */
  ok: z.literal(true),
  version: z.string(),
  /** Seconds since process start. */
  uptime: z.number().nonnegative(),
});
export type SystemHealthzReply = z.infer<typeof systemHealthzReply>;

/** Per-dependency readiness verdicts (`/readyz`). */
export const systemReadyzChecks = z.object({
  /** `not-configured` = booted without a meta store; `unreachable` = it failed. */
  meta: z.enum(['ok', 'unreachable', 'not-configured']),
  /**
   * `seeding` = the boot is still putting the apps and add-ons this server
   * carries in its store; an install checked now would see one as missing.
   */
  packages: z.enum(['ok', 'seeding']),
  /**
   * `?deep=1` only. `loading` = the boot is still loading the installed
   * add-ons' code, which it does in the background after the server answers;
   * a request now could reach an add-on that is not there yet.
   */
  addOns: z.enum(['ok', 'loading']).optional(),
});

/** `?deep=1`: also wait for the add-on runtime, the target for a waker. */
export const systemReadyzQuery = z.object({ deep: z.enum(['0', '1']).optional() });

export const systemReadyzReply = z.object({
  /** `false` ⇒ the route answers 503; take this instance out of rotation. */
  ok: z.boolean(),
  version: z.string(),
  checks: systemReadyzChecks,
});
export type SystemReadyzReply = z.infer<typeof systemReadyzReply>;

/**
 * Build/runtime info + the CAPABILITY FLAGS the SPA gates on. Unauthenticated,
 * like its two sibling probes — deliberately, because the surfaces that need the
 * answers earliest are pre-auth (`/login`, `/forgot`, `/setup`), and every field
 * here is either already public (`version`, `node`) or a yes/no about this
 * deployment's own configuration. Nothing names a host, a credential, or a user.
 *
 * WHAT EACH FLAG IS ENTITLED TO CLAIM — the schema is only honest if the
 * handler can actually answer it:
 *
 *  - `runtime` — parsed at boot from `ADMINIUM_RUNTIME`. Certain.
 *  - `smtpConfigured` — is `adminium_settings.email.smtp` set? Certain, and it
 * is the exact question email row asks. It is NOT "email will succeed": a
 *    configured-but-wrong SMTP host still fails at send time, and no flag can
 *    promise otherwise. The gap is narrow and the alternative — a probe
 *    connection per page load — is worse.
 *  - `networkFeaturesAllowed` — POLICY, from `ADMINIUM_NETWORK_FEATURES`, never
 *    reachability. See that variable's comment in `config/env.ts`; the short
 *    version is that a server which promises to make zero unprompted outbound
 *    calls cannot also report whether outbound calls would work.
 * - `lanShare` — is this desktop process bound to every interface? Certain,
 *  and the strongest kind of certain available: it is read off the bind this
 *  process was booted with, not off a config file describing what somebody
 *  meant to happen. See `desktop/lan-share.ts`.
 */
export const systemInfoReply = z.object({
  version: z.string(),
  /** Whether this server runs Adminium Designer: `local` under `adminium design`. */
  designer: z.object({
    mode: z.enum(['local', 'live', 'off']),
    /** `adminium design` opened a one-use sign-in link: a page with no session says the link was used, not "sign in". */
    link: z.boolean(),
    /**
     * The Designer can show the app being built in its preview here: always under `adminium design`; on a server
     * people reach, only when its operator gave it a preview address (`ADMINIUM_PREVIEW_ORIGIN`).
     */
    preview: z.boolean(),
    /** The operator's start prompt is set and has not run: the first-run wizard starts it (`POST /designer/start-prompt`). */
    startPrompt: z.boolean(),
    /**
     * The start prompt's run was refused at the operator's AI cap and starts again by itself at this time (ms since the
     * epoch); null when nothing waits. The wizard says when, and starts nothing.
     */
    startPromptWaitsUntil: z.number().nullable(),
    /**
     * The operator's start template is set, sites are on, and it was not offered yet: the first-run wizard opens its
     * Remix card (`POST /designer/start-template`). Absent from a server older than 0.3.96.
     */
    startTemplate: z.boolean(),
  }),
  node: z.string(),
  dialect: metaDialect.nullable(),
  /** Which wrapper booted this process (detection contract). */
  runtime: systemRuntime,
  /** `email.smtp` is set ⇒ email actions are offered. False without a meta
   * store. */
  smtpConfigured: z.boolean(),
  /** Operator policy for outbound features. NOT a reachability claim — see above. */
  networkFeaturesAllowed: z.boolean(),
  /** This server has sites (`ADMINIUM_EXPERIMENTAL_SITES` and the operator's `ADMINIUM_SITES`): Studio offers Templates then. */
  sites: z.boolean(),
  /**
   * This desktop process is bound to every interface, so other devices on the
   * LAN can reach it. Always `false` off the desktop runtime — see
   * `desktop/lan-share.ts` for why a `0.0.0.0` Docker bind is not this fact.
   *
   * THIS FIELD IS WHY THE CHIP CAN EXIST. A whole sentence forbids the
   * obvious source — "fed by `GET /api/v1/system/info` + a lightweight
   * connection-health poll — no preload involvement" — and neither of those two
   * feeds carried a bind address until this line. Without it the `lan-share`
   * chip state is unreachable: the component renders it, the precedence function
   * ranks it, and nothing can ever pass `true`.
   *
   * Unauthenticated, like the rest of this reply, and that is sound rather than
   * tolerated: a caller who reached this route over the LAN has already proved
   * the answer is `true` by the act of connecting, and a loopback caller is the
   * person who owns the machine. The field discloses nothing a peer does not
   * already hold.
   */
  lanShare: z.boolean(),
  /** The "Put this online" link to adminium.dev/deploy is shown (`ADMINIUM_DEPLOY_LINK`, default on). */
  deployLink: z.boolean(),
  /**
   * The dashboard sends `GET /presence` once a minute while a person is using it (`ADMINIUM_PRESENCE`, default
   * off): for an operator whose proxy puts idle instances to sleep.
   */
  presence: z.boolean(),
  /**
   * The wizard's demo card: can this build seed the demo database?
   *
   * The SAME condition `compose.ts` registers the route on — desktop runtime AND
   * an `ADMINIUM_DEMO_SEED_SCRIPT` that exists — so a `true` here means
   * `POST /desktop/demo-database` is mounted, and a `false` means it would 404.
   * Deriving it twice would be a flag that disagrees with the router it
   * describes; `demoSeedAvailable()` is the one predicate, imported by both.
   *
   * IT EXISTS FOR RULE: "never hide, always explain". The wizard's fourth source
   * card must either work or say why it does not, and without this field the SPA
   * has no way to tell the two apart — it would offer a card whose button 404s,
   * which is worse than a card that explains itself. `desktopDemoEnabled` on
   * `composeServer`'s return value is the same fact, but only the process that
   * called compose can see it, and the SPA is not that process.
   */
  desktopDemo: z.boolean(),
  /**
   * The operators this instance can take a connection from ("Connect
   * Supabase"): one entry per provider whose connect address the operator set
   * (`ADMINIUM_SUPABASE_CONNECT_URL`). Empty: the connect wizards show only
   * today's form. The address itself is not sent: the browser is given it by
   * `POST /connect/start`, signed in.
   */
  connect: z.array(z.object({ provider: z.enum(CONNECT_PROVIDER_IDS) })),
  /**
   * Trial mode (`trial/policy.ts`): the banners' words and the
   * Upgrade button. Signed out too: the sign-in and setup pages show the
   * banners. Nothing here is a secret: the end date is the instance's own, and
   * the Upgrade address is the operator's public page.
   *
   * The end is a STATE read from `endsAt` (at or past it, the trial has ended),
   * never a count of 0: `daysLeft` counts a part day as one, so the last day
   * reads 1, and is null once the trial has ended.
   */
  trial: z.object({
    on: z.boolean(),
    /** ISO 8601, UTC. Null outside trial mode. */
    endsAt: z.string().nullable(),
    daysLeft: z.number().int().positive().nullable(),
    /** The operator's Upgrade page with `?instance=` added; null when unset (no button) or outside trial mode. */
    upgradeUrl: z.string().nullable(),
  }),
  /**
   * The user's own database in an operator project (`ADMINIUM_YOUR_DATABASE`), connected after the server
   * listens: `connecting`, `ready`, or `down` with a coarse reason (the classes `adminium check-source` prints).
   * No host, login or message: this reply answers before sign-in. Null when the server has none.
   */
  ownDatabase: z
    .object({
      state: z.enum(['connecting', 'ready', 'down']),
      reason: z.enum(['auth', 'unreachable', 'dns', 'tls', 'refused-by-us', 'locked', 'ipv6-only', 'no-database', 'no-permission', 'empty']).nullable(),
      readOnly: z.boolean(),
    })
    .nullable(),
  /**
   * A public demo (`ADMINIUM_DEMO_MODE`): the accounts its sign-in page shows,
   * passwords included. They are everybody's, and open only the visitor's own
   * copy. Null on any other server.
   */
  demo: z.object({ accounts: z.array(z.object({ label: z.string(), email: z.string(), password: z.string() })) }).nullable(),
  /**
   * What the operator has switched off for this installation (trial mode, the
   * hosted profile), for the screens that offer it before anyone signs in or
   * without a reply of their own: each `{ allowed, reason }` under the name
   * of its policy question (`trial/policy.ts`), the same name a 403
   * `OFF_BY_OPERATOR` carries in `details.question`. Drawn disabled with the
   * reason, never hidden.
   */
  /**
   * `ADMINIUM_PACKAGE_REVIEW=operator`: an uploaded package is held until the
   * server's operator has checked its bytes, and is installed after that.
   */
  packageReview: z.boolean(),
  offByOperator: z.object({
    /** A SQLite file as a source, and making one: the connect wizards' SQLite choice. */
    sqliteSources: settingLockSchema,
    /** Storage destinations other than the default local one. */
    storageDestinations: settingLockSchema,
    /** The automation webhook step (and Slack message, which is one). */
    webhooks: settingLockSchema,
    /** Moving or adopting the meta store: the setup wizard's and Studio's placement choices. */
    metaStoreRoutes: settingLockSchema,
    /** Uploads of add-ons and apps (`trial/own-code.ts`). */
    packageUploads: settingLockSchema,
    /** Uploads and hand edits in the Designer. */
    designerUploads: settingLockSchema,
    /** Builds of an app's own: "Start with an app", an app's own build command. */
    ownBuilds: settingLockSchema,
  }),
});
export type SystemInfoReply = z.infer<typeof systemInfoReply>;

/**
 * A trial's size caps as last measured (`trial/size-cap.ts`): each database
 * on the operator's host, and the data folder. For the notice on the pages of
 * a held database. Outside trial mode: no databases, no folder.
 */
export const systemSizeCapsReply = z.object({
  data: z.array(
    z.object({
      connectionId: z.string(),
      /** Live data, in bytes. */
      usedBytes: z.number().int().nonnegative(),
      limitBytes: z.number().int().positive(),
      /** ISO 8601, when it was measured. */
      measuredAt: z.string(),
      /** Held by the size cap: nothing that adds runs until it is back under 90% of the limit. */
      held: z.boolean(),
    }),
  ),
  storage: z
    .object({
      usedBytes: z.number().int().nonnegative(),
      limitBytes: z.number().int().positive(),
      measuredAt: z.string().nullable(),
      /** Past the limit: uploads, Designer writes and exports are refused. */
      over: z.boolean(),
    })
    .nullable(),
});
export type SystemSizeCapsReply = z.infer<typeof systemSizeCapsReply>;
