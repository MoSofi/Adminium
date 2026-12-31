// SPDX-License-Identifier: MIT
/**
 * The install check's "Public access" card: what the app's customer screens
 * will be able to do through the public API, one line per thing, and the
 * operator's say on it — allowed by default, since the app does not work
 * for its guests without it, and narrowed later on the API keys page.
 *
 * Someone who may not manage API keys sees why the box is off: the app
 * installs without public access.
 */
import { Checkbox, MonoText } from '@adminium/ui';
import { AlertTriangle, Dot, Globe } from 'lucide-react';

import { t } from '../../i18n/t.js';
import type { AppInstallPlan } from './appsApi.js';

type PublicAccessPlan = NonNullable<AppInstallPlan['publicAccess']>;
type PlannedEndpoint = PublicAccessPlan['endpoints'][number];

const CARD = 'rounded-[14px] border border-border bg-surface p-[18px] shadow-sm';

/** `menu_items` → "menu items". */
const human = (table: string) => table.replace(/_/g, ' ');

/** What one endpoint lets a guest do, a line per method. */
function linesOf(endpoint: PlannedEndpoint): string[] {
  const table = human(endpoint.table);
  if (endpoint.kind === 'availability' || endpoint.pending) {
    return [t('studio:appPublicAccess.availability', 'Read free or full times of {table}', { table })];
  }
  return endpoint.methods.map((method) => {
    // No fields to look a row up by: the person is signed in by a link — an
    // emailed sign-in link, or a share link — so there is nothing to put after "by".
    if (method === 'GET' && endpoint.claim !== null && endpoint.claim.length === 0) {
      return t('studio:appPublicAccess.claimByLink', 'Look up their own {table} through a link sent to them', { table });
    }
    if (method === 'GET' && endpoint.claim !== null) {
      return t('studio:appPublicAccess.claim', 'Look up their own {table} by {fields}', {
        table,
        fields: endpoint.claim.map(human).join(', '),
      });
    }
    if (method === 'POST') {
      return endpoint.confirms === true
        ? t('studio:appPublicAccess.createConfirmed', 'Add to {table}, and get a confirmation email', { table })
        : t('studio:appPublicAccess.create', 'Add to {table}', { table });
    }
    if (method === 'PATCH') return t('studio:appPublicAccess.update', 'Change {table}', { table });
    return t('studio:appPublicAccess.read', 'Read {table}', { table });
  });
}

/**
 * Every line the card lists, once.
 *
 * An app may declare several entries on one table — a column each, a state
 * each — and each reads as the same sentence here: the install check listed
 * "Change proposals" four times for one app. What a person is agreeing to is
 * the sentence, so it is said once; "arrives in a later release" stays apart
 * from the same sentence that is already here.
 */
export function accessLines(endpoints: readonly PlannedEndpoint[]): { key: string; line: string; pending: boolean }[] {
  const seen = new Set<string>();
  const out: { key: string; line: string; pending: boolean }[] = [];
  for (const endpoint of endpoints) {
    for (const line of linesOf(endpoint)) {
      const key = `${line}|${endpoint.pending ? 'later' : 'now'}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ key, line, pending: endpoint.pending === true });
    }
  }
  return out;
}

/**
 * Why a sign-up's confirmation mail cannot go, as the server names it
 * (`confirmMailReason`): the same rule the mail door's page opens on. An
 * older server sends no reason: the sentence that names both.
 */
function confirmWarningText(reason: string | undefined): string {
  switch (reason) {
    case 'no-mail-server':
      return t(
        'studio:appPublicAccess.warning.noEmailConfirmMail',
        'A sign-up here is confirmed by email, and no mail server is set up, so nobody is signed up until one is.',
      );
    case 'not-set':
      return t(
        'studio:appPublicAccess.warning.noEmailConfirmAddress',
        'A sign-up here is confirmed by email, and this server has no public address for the link in that email, so nobody is signed up until it has one.',
      );
    case 'not-https':
    case 'this-computer':
    case 'private-network':
    case 'dot-local':
      return t(
        'studio:appPublicAccess.warning.noEmailConfirmHttps',
        'A sign-up here is confirmed by email, and this server’s public address is not an https address the internet can reach, so the link in that email would not open. No email goes, and nobody is signed up until it is.',
      );
    case 'network-off':
      return t(
        'studio:appPublicAccess.warning.noEmailConfirmNetwork',
        'A sign-up here is confirmed by email, and network features are switched off on this server, so the link in that email would not open. No email goes, and nobody is signed up until they are on.',
      );
    case 'desktop':
      return t(
        'studio:appPublicAccess.warning.noEmailConfirmDesktop',
        'A sign-up here is confirmed by email, and the desktop app can’t be reached from the internet, so the link in that email would not open. No email goes, and nobody is signed up here.',
      );
    default:
      return t(
        'studio:appPublicAccess.warning.noEmailConfirm',
        'A sign-up here is confirmed by email, and this server cannot send that email yet (no mail server, or no public address), so nobody is signed up until it can.',
      );
  }
}

function warningText(code: string, message: string, reason?: string): string {
  switch (code) {
    case 'PUBLIC_API_OFF':
      return t('studio:appPublicAccess.warning.apiOff', 'The public API is switched off, so none of this answers until it is on.');
    case 'ORIGIN_SELF_MISSING':
      return t(
        'studio:appPublicAccess.warning.originSelf',
        'The allowed origins do not include “self”, so the app’s own pages on this server cannot call it.',
      );
    case 'NO_EMAIL':
      return t(
        'studio:appPublicAccess.warning.noEmail',
        'Email is not set up, so guests will not be sent a confirmation.',
      );
    case 'NO_EMAIL_SIGN_IN':
      return t(
        'studio:appPublicAccess.warning.noEmailSignIn',
        'Email is not set up, so nobody can be sent a sign-in link.',
      );
    case 'NO_EMAIL_CONFIRM':
      return confirmWarningText(reason);
    case 'NO_PUBLIC_ADDRESS':
      return t(
        'studio:appPublicAccess.warning.noPublicAddress',
        'This app has no public address, so no sign-in link can be sent. Map a domain to its customer side, or set the server’s public address.',
      );
    case 'NO_TIME_ZONE':
      return t(
        'studio:appPublicAccess.warning.timeZone',
        'This database has no time zone set, which the public API needs for dates and times.',
      );
    case 'NO_CURRENCY':
      return t(
        'studio:appPublicAccess.warning.currency',
        'This database has no currency set, so the app’s money shows in US dollars on the dashboard and with no currency in its emails. Set one under Admin › Connections › Regional settings.',
      );
    default:
      return message;
  }
}

/** Whether the install may make the app's public access: asked for, allowed, and nothing in the way. */
export function publicAccessBlocked(access: PublicAccessPlan): boolean {
  return !access.canGrant || access.endpoints.some((endpoint) => endpoint.issues.length > 0);
}

/** The words under Update when the reader's update would close what visitors use now, with nobody able to allow it; null otherwise. */
export function publicAccessHold(access: PublicAccessPlan | null): string | null {
  if (access === null || access.canGrant || (access.closes ?? []).length === 0) return null;
  return t('studio:appPublicAccess.closesHold', 'Someone who may manage API keys has to run this update.');
}

/**
 * What the access lets the app's customer screens do: a line per thing, then
 * what it would open with no staff signed in, the phone app's key, and what
 * stops an entry. The install check's card lists it, and so does a folder
 * app's settings page where a person allows it afterwards.
 */
export function PublicAccessAsks({ access }: { access: PublicAccessPlan }) {
  const troubled = access.endpoints.filter((endpoint) => endpoint.issues.length > 0);
  return (
    <>
      <ul className="mb-[13px] flex flex-col gap-[7px]">
        {accessLines(access.endpoints).map(({ key, line, pending }) => (
          <li key={key} className="flex items-start gap-2 text-[12.5px] leading-[1.45] text-fg">
            <Dot aria-hidden className="mt-px size-3.5 shrink-0 text-accent" />
            <span>
              {line}
              {pending ? (
                <span className="text-fg-subtle">
                  {' · '}
                  {t('studio:appPublicAccess.later', 'arrives in a later release')}
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      {(access.opensWithoutStaff ?? []).length > 0 ? (
        <ul className="mb-[13px] flex flex-col gap-1.5" data-role="public-access-opens-without-staff">
          {(access.opensWithoutStaff ?? []).map((key) => (
            <li key={key} className="flex items-start gap-2 text-[12.5px] leading-[1.45] text-warn">
              <AlertTriangle aria-hidden className="mt-px size-3.5 shrink-0" />
              <span>
                {t(
                  'studio:appPublicAccess.opensWithoutStaff',
                  'Let anyone with a link open what the {key} key reads, with no staff member signed in',
                  { key },
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {access.phoneKey === 'made' ? (
        <p className="mb-[13px] flex items-start gap-2 text-[12.5px] leading-[1.45] text-warn" data-role="public-access-phone-key">
          <AlertTriangle aria-hidden className="mt-px size-3.5 shrink-0" />
          <span>
            {t(
              'studio:appPublicAccess.phoneKey',
              'Give the app’s phone app a key of its own, for what guests may already reach. It works from a phone app, never from a web page.',
            )}
          </span>
        </p>
      ) : null}
      {troubled.length > 0 ? (
        <ul className="mb-[13px] flex flex-col gap-1.5" data-role="public-access-issues">
          {troubled.map((endpoint) => (
            <li key={endpoint.ref} className="flex items-start gap-2 text-[12px] leading-[1.45] text-danger">
              <AlertTriangle aria-hidden className="mt-px size-3.5 shrink-0" />
              <span>
                <MonoText>{endpoint.ref}</MonoText>: {endpoint.issues.join(' ')}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

/** What would stop the access working though it is allowed: the public API off, no email set up. */
export function PublicAccessWarnings({ access }: { access: PublicAccessPlan }) {
  if (access.warnings.length === 0) return null;
  return (
    <ul className="mt-3 flex flex-col gap-1.5" data-role="public-access-warnings">
      {access.warnings.map((warning) => (
        <li key={warning.code} className="flex items-start gap-2 text-[12px] leading-[1.45] text-warn">
          <AlertTriangle aria-hidden className="mt-px size-3.5 shrink-0" />
          <span>{warningText(warning.code, warning.message, warning.reason)}</span>
        </li>
      ))}
    </ul>
  );
}

export function PublicAccessInstallCard({
  access,
  checked,
  onChange,
}: {
  access: PublicAccessPlan;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  const blocked = publicAccessBlocked(access);
  const closes = access.closes ?? [];
  return (
    <section className={CARD} data-testid="install-public-access">
      <h3 className="mb-[11px] flex items-center gap-[9px]">
        <Globe aria-hidden className="size-4 text-accent" />
        <span className="text-[13.5px] font-extrabold tracking-[-0.01em]">
          {t('studio:appPublicAccess.title', 'Public access')}
        </span>
      </h3>
      <p className="mb-2.5 text-[12.5px] leading-[1.5] text-fg-muted">
        {t('studio:appPublicAccess.intro', 'The app’s customer screens need to:')}
      </p>
      <PublicAccessAsks access={access} />
      {closes.length === 0 ? null : (
        <div className="mb-[13px] text-[12.5px] leading-[1.45] text-warn" data-role="public-access-closes">
          <p className="mb-1.5 flex items-start gap-2 font-bold">
            <AlertTriangle aria-hidden className="mt-px size-3.5 shrink-0" />
            <span>
              {t(
                'studio:appPublicAccess.closes',
                'Visitors can do this now. If it is not allowed, it stops with this update, until a later update where it is allowed:',
              )}
            </span>
          </p>
          <ul className="ms-[22px] flex flex-col gap-1">
            {accessLines(closes).map(({ key, line }) => (
              <li key={key}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      <label className={`flex items-start gap-2.5 ${blocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
        <Checkbox checked={checked && !blocked} disabled={blocked} onCheckedChange={(next) => onChange(next === true)} />
        <span className="text-[12.5px] font-bold">{t('studio:appPublicAccess.allow', 'Allow this public access')}</span>
      </label>
      <p className="ms-7 mt-[7px] text-[11.5px] leading-[1.45] text-fg-subtle">
        {!access.canGrant && closes.length > 0
          ? t('studio:appPublicAccess.closesNotYours', 'Only someone who may manage API keys can allow it. Ask them to run this update, so that nothing stops for visitors.')
          : !access.canGrant
          ? t(
              'studio:appPublicAccess.cannotGrant',
              'Only someone who may manage API keys can allow it, so the app installs without it.',
            )
          : t('studio:appPublicAccess.helper', 'You can narrow it later on the API keys page.')}
      </p>
      <PublicAccessWarnings access={access} />
    </section>
  );
}
