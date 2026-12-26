// SPDX-License-Identifier: MIT
/**
 * First-run setup API client: GET /api/v1/setup/state and POST
 * /api/v1/setup/super-admin. Shapes mirror apps/server
 * src/routes/setup/schema.ts (type-only copy per the matrix — the dashboard
 * may not import server runtime code). Change both together.
 */
import type { BuiltinLocaleId } from '@adminium/i18n';

import { api, setCsrfToken } from '../app/api.js';

// The state query lives on its own so the router (on the first paint) does not pull in the wizard's calls.
export { SETUP_STATE_QUERY_KEY, setupStateQuery, type SetupState } from './setupState.js';

/** The two outbound-call consents. Both default OFF (v0.5 exit criterion). */
export interface SetupConsent {
  telemetry: boolean;
  updateCheck: boolean;
}

export interface SetupSuperAdminInput {
  email: string;
  password: string;
  name?: string | undefined;
  consent: SetupConsent;
  /** The language picked during setup: the workspace's default, and the one its email templates start in. */
  locale?: BuiltinLocaleId | undefined;
}

export interface SetupUser {
  id: string;
  email: string;
  name: string;
}

/**
 * The setup token the wizard's first screen accepted, for this tab only.
 *
 * In memory and nowhere else, by the rule `onboarding/heldAnswers.ts` sets for
 * everything collected before the account exists: a reload asks again. It rides
 * on the three calls a stranger must not make (probe, adopt, super-admin) and
 * is dropped once the account exists, when it is spent anyway.
 */
let heldSetupToken: string | null = null;

export function setSetupToken(token: string | null): void {
  heldSetupToken = token;
}

function withSetupToken<T extends object>(body: T): T & { setupToken?: string } {
  return heldSetupToken === null ? body : { ...body, setupToken: heldSetupToken };
}

/**
 * `POST /setup/token` — does this token open setup? Resolves when it does, and
 * holds it for the calls after. Rejects with the server's 403
 * (`SETUP_TOKEN_INVALID`) or 409 (setup already done).
 */
export async function checkSetupToken(token: string): Promise<void> {
  await api.post<null>('/api/v1/setup/token', { setupToken: token });
  heldSetupToken = token;
}

/** The email a welcome link carried (`#setup-token=…&email=…`), once read. */
let welcomeEmail: string | null = null;

function fragmentEmailOf(hash: string): string | null {
  const match = /(?:^#|&)email=([^&]+)/.exec(hash);
  if (match?.[1] === undefined) return null;
  try {
    const email = decodeURIComponent(match[1]).trim();
    // An address, or nothing: the account step's own check says the rest.
    return email.length > 0 && email.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
  } catch {
    return null;
  }
}

/** Tests only: forget the email a welcome link carried. */
export function forgetWelcomeEmail(): void {
  welcomeEmail = null;
}

/**
 * The address a trial's welcome link was sent to (`#setup-token=…&email=…`, operator-made), for the account step to
 * fill in. Read from the fragment the token screen already took, else from the address bar now (wiping it there);
 * null when the link carried none. The fragment never reaches the server.
 */
export function takeWelcomeEmail(): string | null {
  if (welcomeEmail !== null || typeof window === 'undefined') return welcomeEmail;
  const found = fragmentEmailOf(window.location.hash);
  if (found !== null) {
    welcomeEmail = found;
    const rest = window.location.hash.replace(/(^#|&)email=[^&]*/, '$1').replace(/^#&/, '#').replace(/^#$/, '');
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search + rest);
  }
  return welcomeEmail;
}

/**
 * A token handed over in the URL fragment by `adminium try`, which opens this
 * browser itself (`#setup-token=…`). Read once and wiped from the address bar,
 * so it is neither bookmarked nor left on screen. The fragment never reaches
 * the server.
 */
export function takeFragmentSetupToken(): string | null {
  if (typeof window === 'undefined') return null;
  const match = /(?:^#|&)setup-token=([^&]+)/.exec(window.location.hash);
  if (match?.[1] === undefined) return null;
  // The address the welcome link was sent to rides beside the token: kept for the account step before the fragment goes.
  welcomeEmail ??= fragmentEmailOf(window.location.hash);
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}


/**
 * Creates the one-and-only super admin. Resolves with the created user and a
 * session cookie already set (the server signs the wizard in). A 409 means
 * setup was already completed — the caller must send the user to /login rather
 * than retry, since no retry can ever succeed.
 *
 * ─── WHY THIS WRITES THE CSRF HOLDER ─────────────────────────────────────────
 *
 * This call MINTS a session, and from the instant it resolves every mutation
 * this tab makes carries an ambient credential — so `security/csrf.ts` starts
 * demanding the session-bound token (`app/api.ts`). `GET /bootstrap` is the
 * other place that issues it, and the self-host wizard reaches it for free by
 * navigating into `appRoute` on success. The DESKTOP wizard does not: it stays
 * on `/desktop/setup` (a child of the router root, because there is no account
 * to bootstrap as when it loads) and goes straight on to create a database,
 * introspect it and generate pages. Those three calls were 403ing, and the
 * first symptom was the first-run wizard never reaching "Generate dashboard".
 *
 * So the token comes back in this reply and is installed here — in the shared
 * client both wizards call, rather than in either wizard — because the thing
 * that needs it is the SESSION being created, which is this function's doing.
 */
export async function createSuperAdmin(input: SetupSuperAdminInput): Promise<SetupUser> {
  const body = await api.post<{ data: { user: SetupUser; csrfToken?: string } }>(
    '/api/v1/setup/super-admin',
    withSetupToken({
      email: input.email,
      password: input.password,
      ...(input.name === undefined || input.name.length === 0 ? {} : { name: input.name }),
      consent: input.consent,
      ...(input.locale === undefined ? {} : { locale: input.locale }),
    }),
  );
  heldSetupToken = null;
  // Optional on the wire only so fixtures predating the field keep typechecking
  // (the server's Zod reply schema makes it required), exactly as
  // `app/bootstrap.ts` treats its own copy.
  setCsrfToken(body.data.csrfToken ?? null);
  return body.data.user;
}

/**
 * `POST /setup/probe` — does this database already run an Adminium?
 *
 * Asked from the CONNECT step, before there is an account to ask with: the
 * route is open only while `setup.state.required` is true and closes forever
 * after the first one (`server/src/routes/setup/store.ts`). Advisory by design
 * — a database that will not answer comes back `reachable: false` rather than
 * throwing, because the wizard tests the DSN properly once a session exists.
 */
export interface SetupProbe {
  reachable: boolean;
  reason: string | null;
  tables: string[];
  /** The subset holding rows — what a relocation actually refuses over. */
  occupied: string[];
  /** `null` when the store holds nothing encrypted to test against. */
  secretMatches: boolean | null;
}

export async function probeStore(dsn: string): Promise<SetupProbe> {
  return (await api.post<{ data: SetupProbe }>('/api/v1/setup/probe', withSetupToken({ dsn }))).data;
}

/**
 * `POST /setup/adopt` — point this instance at a store that already exists.
 *
 * Nothing is copied and nothing is dropped: the bootstrap file is written and
 * the server restarts onto it. The reply is the health path to wait on, exactly
 * as `/meta/relocate` answers — a resolved promise means the file is written,
 * not that the server is back.
 */
export interface SetupAdopted {
  engine: string;
  restarting: boolean;
  healthPath: string;
}

export async function adoptStore(dsn: string): Promise<SetupAdopted> {
  return (await api.post<{ data: SetupAdopted }>('/api/v1/setup/adopt', withSetupToken({ dsn }))).data;
}
