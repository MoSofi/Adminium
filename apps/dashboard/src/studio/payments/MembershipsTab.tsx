// SPDX-License-Identifier: MIT
/**
 * Admin → Payments → Memberships.
 *
 * One card per member table an installed app declares: its head with the
 * switch, the counts in mono where a zero still shows, "Needs a look" linking
 * to its list of one-line reasons, each opening that member's panel on the
 * app's record page, the admin's settings (read-only to a viewer), and the two
 * bulk endings. Switching on asks the failed-renewal rule first, with no
 * preset; switching off while members still pay at a service is refused by
 * the server, and the sheet offers ending every membership at its period's
 * end instead.
 *
 * With no payment service connected memberships may still be switched on:
 * nobody joins for real until one is, and "Try as a customer" walks the app's
 * own sign-up in test mode, paid through the demo service. A database with no
 * currency is said on its card: its plans have no price, so none is offered.
 *
 * What a payment service's default card page lets members do beyond
 * Adminium's own (cancel, change plan, sign in from its login page) is said
 * on the card as the service last told it, with where to close it.
 *
 * Cancellations for a serious reason wait in a list of their own, opened
 * from the card; only an owner reads the reason and decides
 * (`MembershipRequests.tsx`).
 *
 * The card footer's webhook check and the plans line with its price move need
 * data the server does not send yet; they are left out rather than drawn from
 * nothing.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, CalendarX, FileText, Flag, FlaskConical, Hourglass, Repeat, RotateCw, TriangleAlert, Undo2 } from 'lucide-react';
import { Alert, Badge, Button, Card, CardHeader, IconTile, Modal, ModalBody, ModalFooter, ModalHeader, Skeleton, Switch } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { appPagesOf, appSectionsOf, bootstrapQuery, flattenNav, hiddenPagesOf, holdsSystemAction, slugForTable, type BootstrapData } from '../../app/bootstrap.js';
import { hrefForRecord } from '../../app/links.js';
import { t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { refusalReasonOf, type MemberView } from '../../payments-panel/memberPanelApi.js';
import { CHIP_TONES, chipOf, dayOf, type MemberChip } from '../../payments-panel/memberText.js';
import { EndEveryDialog, endEveryErrorText, endEveryUndoneText, followAgain, followUndo, leftToEnd, runningCount, SwitchOffRefused, SwitchOnSheet, TrialsEarlyDialog } from './MembershipDialogs.js';
import { MEMBERSHIPS_QUERY_KEY, membersQuery, membershipsQuery, saveMembershipSettings, tryEndEveryAgain, undoEndEvery, undoTrialsEarly, markMembershipChecked, type MemberTable, type PortalWarning, type PortalWarnings } from './membershipsApi.js';
import { SettingsForm, SettingsReadOnly } from './MembershipSettings.js';
import { MembershipRequests } from './MembershipRequests.js';
import { REHEARSAL_QUERY_KEY, setRehearsal } from './paymentsApi.js';
import { locale } from './paymentsWords.js';
import { serviceName } from '../../payments-panel/serviceName.js';

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : t('studio:payments.error.unknown', 'That did not work. Try again.');
}

// ─── Words ──────────────────────────────────────────────────────────────────

function chipWord(chip: MemberChip): string {
  switch (chip) {
    case 'current':
      return t('studio:payments.memberships.status.current', 'Current');
    case 'trial':
      return t('studio:payments.memberships.status.trial', 'Trial');
    case 'pastDue':
      return t('studio:payments.memberships.status.pastDue', 'Past due');
    case 'lapsed':
      return t('studio:payments.memberships.status.lapsed', 'Lapsed');
    case 'pausing':
      return t('studio:payments.memberships.status.pausing', 'Pausing');
    case 'paused':
      return t('studio:payments.memberships.status.paused', 'Paused');
    case 'ending':
      return t('studio:payments.memberships.status.ending', 'Ending');
    case 'ended':
      return t('studio:payments.memberships.status.ended', 'Ended');
    case 'signupOpen':
      return t('studio:payments.memberships.status.signupOpen', 'Sign-up open');
    case 'signupClosed':
      return t('studio:payments.memberships.status.signupClosed', 'Sign-up closed');
    case 'firstPayment':
      return t('studio:payments.memberships.status.firstPayment', 'Waiting for the first payment');
    case 'scheduled':
      return t('studio:payments.memberships.status.scheduled', 'Starts later');
  }
}

/** Why a membership is on the Needs-a-look list, in one line. */
function lookLine(member: MemberView): string {
  switch (member.needsLookReason) {
    case 'binding':
      return t('studio:payments.memberships.look.binding', 'The subscription at the payment service is not the one this membership signed up for.');
    case 'discounted':
      return t('studio:payments.memberships.look.discounted', 'A discount applies at the payment service.');
    case 'foreign':
      return t('studio:payments.memberships.look.foreign', 'The subscription was changed at the payment service in a way Adminium never makes.');
    case 'price':
      return t('studio:payments.memberships.look.price', 'The payment service charges another price than the one this membership keeps.');
    case 'amount':
      return t('studio:payments.memberships.look.amount', 'A period was charged another amount than the price this membership keeps.');
    case 'noMoney':
      return t('studio:payments.memberships.look.noMoney', 'A period is marked paid at the payment service with no payment behind it.');
    case 'second':
      return t('studio:payments.memberships.look.second', 'A second subscription for this membership was found at the payment service: it was cancelled and what it took refunded.');
    case 'secondWaits':
      return t('studio:payments.memberships.look.secondWaits', 'A second subscription for this membership was found at the payment service and cancelled. The refund of what it took is not confirmed yet: the payment service does not make it yet, or a debit or the refund is still on its way. Adminium asks again every day. If you give the money back yourself, look at the payment service first, then mark this as checked under Payments, Memberships: that ends the asking.');
    case 'secondKept':
      return t('studio:payments.memberships.look.secondKept', 'A second subscription for this membership was found at the payment service and cancelled, but no refund of all it took was confirmed. Look there what went back, give the member what is missing, then mark this as checked under Payments, Memberships.');
    case 'selfDeleted':
      return t('studio:payments.memberships.look.selfDeleted', 'The person who pays deleted their own details and is still charged. Cancel it, and give back what was charged since.');
    case 'mapping':
      return t('studio:payments.memberships.look.mapping', "The app's memberships could not be read.");
    default:
      if (member.status === 'past_due') return t('studio:payments.memberships.look.pastDue', 'The last renewal failed.');
      return t('studio:payments.memberships.look.other', 'Something about this membership needs a look.');
  }
}

function portalWarningWord(warning: PortalWarning): string {
  switch (warning) {
    case 'cancel':
      return t('studio:payments.memberships.portal.cancel', 'Members can cancel there, without the notice or minimum term Adminium keeps.');
    case 'plan_changes':
      return t('studio:payments.memberships.portal.planChanges', 'Members can change their plan there, outside the plans Adminium offers.');
    case 'login_page':
      return t('studio:payments.memberships.portal.loginPage', 'Its login link is on: members reach the portal without going through Adminium.');
  }
}

/** One service's card page warnings in one mode: what its default page allows, and where to close it. */
function PortalNotice({ notice, settingsId }: { notice: PortalWarnings; settingsId: string }): ReactNode {
  const service = serviceName(notice.provider);
  return (
    <Alert
      tone="warn"
      data-testid={`memberships-portal-${settingsId}-${notice.provider}-${notice.mode}`}
      title={
        notice.mode === 'live'
          ? t('studio:payments.memberships.portal.titleLive', '{service}’s default customer portal allows more than Adminium does', { service })
          : t('studio:payments.memberships.portal.titleTest', '{service}’s default customer portal allows more than Adminium does (test mode)', { service })
      }
    >
      <ul className="m-0 flex list-disc flex-col gap-0.5 ps-4">
        {notice.warnings.map((warning) => (
          <li key={warning}>{portalWarningWord(warning)}</li>
        ))}
      </ul>
      <p className="mt-1">{t('studio:payments.memberships.portal.fix', 'Turn these off in {service}’s customer portal settings. Adminium sends members to a portal of its own that allows none of them.', { service })}</p>
    </Alert>
  );
}

/** How this table's members pay, from its ways (the card's line under the app's name). */
function waysLine(table: MemberTable): string {
  const provider = table.settings.ways.includes('provider');
  const link = table.settings.ways.includes('link');
  if (provider && link) return t('studio:payments.memberships.paysBoth', 'Members pay on the Stripe or PayPal page, or renew by pay link');
  if (link) return t('studio:payments.memberships.paysLink', 'Members renew by pay link');
  return t('studio:payments.memberships.paysProvider', 'Members pay on the Stripe or PayPal page');
}

/** The app's name as its sidebar section says it; its key while the bootstrap is not in. */
function appNameOf(bootstrap: BootstrapData | undefined, table: MemberTable): string {
  if (bootstrap === undefined) return table.settings.appKey;
  const sections = appSectionsOf(bootstrap).filter((one) => one.appKey === table.settings.appKey);
  return (sections.find((one) => (one.connectionId ?? null) === table.settings.connectionId) ?? sections[0])?.label ?? table.settings.appKey;
}

/**
 * The database's currency, as its pages carry it: null when none is set,
 * undefined while no page of it says (an older server, or no page yet).
 */
function currencyOf(bootstrap: BootstrapData | undefined, connectionId: string): string | null | undefined {
  if (bootstrap === undefined) return undefined;
  const pages = [...flattenNav(bootstrap.nav), ...appPagesOf(bootstrap), ...hiddenPagesOf(bootstrap)];
  return pages.find((page) => page.connectionId === connectionId && page.currency !== undefined)?.currency;
}

// ─── Parts ──────────────────────────────────────────────────────────────────

function Counts({ table }: { table: MemberTable }): ReactNode {
  const c = table.counts;
  const tiles: [string, number, string][] = [
    ['current', c.current, t('studio:payments.memberships.count.current', 'Current')],
    ['trial', c.trial, t('studio:payments.memberships.count.trial', 'In a trial')],
    ['pastDue', c.pastDue, t('studio:payments.memberships.count.pastDue', 'Past due')],
    ['ending', c.ending, t('studio:payments.memberships.count.ending', 'Ending')],
    ['lapsed', c.lapsed, t('studio:payments.memberships.count.lapsed', 'Lapsed')],
    ['paused', c.paused + c.pausing, t('studio:payments.memberships.count.paused', 'Paused or pausing')],
    ['signups', c.signupsOpen, t('studio:payments.memberships.count.signups', 'Sign-ups open')],
  ];
  return (
    <div className="flex flex-wrap gap-2 px-[var(--card-pad,20px)] pb-3.5">
      {tiles.map(([id, value, label]) => (
        <div key={id} className="flex min-w-[116px] flex-[1_1_116px] flex-col gap-0.5 rounded-[12px] border border-border bg-surface-2 px-3.5 py-2.5" data-testid={`memberships-count-${id}`}>
          <bdi dir="ltr" className="font-mono text-[20px] font-semibold leading-tight">
            {String(value)}
          </bdi>
          <span className="text-[12.5px] text-fg-muted">{label}</span>
        </div>
      ))}
    </div>
  );
}

interface TableCardProps {
  table: MemberTable;
  appName: string;
  canManage: boolean;
  connected: boolean;
  stripe: boolean;
  /** The database has no currency set: its plans have no price. */
  noCurrency: boolean;
  /** This person may open Data connections, where a database's currency is set. */
  mayOpenConnections: boolean;
  onLook: () => void;
  onRequests: () => void;
}

function TableCard({ table, appName, canManage, connected, stripe, noCurrency, mayOpenConnections, onLook, onRequests }: TableCardProps): ReactNode {
  const client = useQueryClient();
  const toasts = useAppToasts();
  const s = table.settings;
  const [sheet, setSheet] = useState<'on' | 'endEvery' | 'trials' | null>(null);
  const [offRefused, setOffRefused] = useState<number | null>(null);
  const titleId = `memberships-${s.id}-title`;
  const switchOff = useMutation({
    mutationFn: () => saveMembershipSettings({ id: s.id, version: s.version, change: { enabled: false } }),
    onSuccess: async () => {
      toasts.push({ variant: 'success', title: t('studio:payments.memberships.switchOff.done', 'Memberships are off for {app}. Nobody new can join.', { app: appName }) });
      await client.invalidateQueries({ queryKey: MEMBERSHIPS_QUERY_KEY });
    },
    onError: (error) => {
      if (refusalReasonOf(error) === 'live-members') {
        const count = (error instanceof ApiError ? (error.details as { count?: unknown } | null)?.count : undefined) ?? 0;
        setOffRefused(typeof count === 'number' ? count : 0);
      } else toasts.push({ variant: 'error', title: errorText(error) });
    },
  });
  const undoEnd = useMutation({
    mutationFn: () => undoEndEvery(s.id),
    onSuccess: async () => {
      // A job takes it back: Undo stays busy until the card shows it.
      await followUndo(client, toasts.push, s.id);
    },
    onError: (error) => toasts.push({ variant: 'error', title: endEveryErrorText(error) }),
  });
  const tryAgain = useMutation({
    mutationFn: () => tryEndEveryAgain(s.id),
    onSuccess: async () => {
      await followAgain(client, toasts.push, s.id);
    },
    onError: (error) => toasts.push({ variant: 'error', title: endEveryErrorText(error) }),
  });
  const undoTrials = useMutation({
    mutationFn: () => undoTrialsEarly(s.id),
    onSuccess: async (moved) => {
      toasts.push({ variant: 'info', title: t('studio:payments.memberships.trials.undone', '{count, plural, one {# trial has} other {# trials have}} their own end again.', { count: moved }) });
      await client.invalidateQueries({ queryKey: MEMBERSHIPS_QUERY_KEY });
    },
    onError: (error) => toasts.push({ variant: 'error', title: errorText(error) }),
  });
  // Rehearsal on for this person, then the app's customer side on this address, where their session reaches it.
  const rehearse = useMutation({
    mutationFn: () => setRehearsal(true),
    onSuccess: (data) => {
      client.setQueryData(REHEARSAL_QUERY_KEY, data);
      if (data.until !== null) {
        toasts.push({
          variant: 'info',
          title: t('studio:payments.rehearsal.title', 'TEST · Rehearsal on until {time}', { time: new Date(data.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) }),
          description: t('studio:payments.rehearsal.body', 'Orders you make in your apps are sample data, and you pay for them with test payments. Their e-mails come to you. Remove sample data takes them away, but keeps those you typed on a staff screen and did not pay for, unless you choose otherwise there.'),
        });
      }
      window.open(`/apps/${encodeURIComponent(s.appKey)}/customer/`, '_blank', 'noopener');
    },
    onError: (error) => toasts.push({ variant: 'error', title: errorText(error) }),
  });
  const now = Date.now();
  const ending = table.endEvery !== null && !table.endEvery.undone ? table.endEvery : null;
  // Taken back, but not for all: how many still end, and why, for two weeks.
  const takenBack = table.endEvery?.undone === true && leftToEnd(table.endEvery) > 0 && table.endEvery.undoneAt != null && now - Date.parse(table.endEvery.undoneAt) < 14 * 86_400_000 ? table.endEvery : null;
  // Undo is offered until its day has passed; a request made before there was such a day keeps it.
  const endUndoable = ending !== null && (ending.undoUntil === null || Date.parse(ending.undoUntil) > now);
  // Trials ended early show while their new end is still ahead; until then they can be taken back.
  const trialsEarly = table.trialsEarly !== null && Date.parse(table.trialsEarly.endsAt) > now ? table.trialsEarly : null;
  const running = runningCount(table);

  return (
    <Card padded={false} aria-labelledby={titleId} data-testid={`memberships-card-${s.id}`}>
      <div className="flex flex-wrap items-start gap-3.5 px-[var(--card-pad,20px)] py-4">
        <IconTile icon={<Repeat />} />
        <div className="min-w-[220px] flex-1">
          <h3 id={titleId} className="text-[14px] font-bold">
            {appName}
          </h3>
          <p className="mt-0.5 text-[12.5px] text-fg-muted">
            {s.enabled ? (
              <>
                <bdi dir="ltr" className="font-mono">
                  {s.membersTable}
                </bdi>
                {' · '}
                {waysLine(table)}
              </>
            ) : (
              t('studio:payments.memberships.offLine', 'Memberships: off. Members cannot join until you switch them on.')
            )}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {canManage ? (
            <>
              <Switch
                id={`${titleId}-switch`}
                checked={s.enabled}
                disabled={switchOff.isPending}
                onCheckedChange={(on) => (on ? setSheet('on') : switchOff.mutate())}
                data-testid={`memberships-switch-${s.id}`}
              />
              <label htmlFor={`${titleId}-switch`} className="text-[13px] font-semibold">
                {t('studio:payments.memberships.sells', 'Sells memberships')}
              </label>
            </>
          ) : (
            <span className="text-[12.5px] text-fg-muted">{t('studio:payments.memberships.sells', 'Sells memberships')}</span>
          )}
          <Badge tone={s.enabled ? 'pos' : 'neutral'}>{s.enabled ? t('studio:payments.memberships.on', 'On') : t('studio:payments.memberships.off', 'Off')}</Badge>
        </div>
      </div>
      {noCurrency ? (
        <div className="px-[var(--card-pad,20px)] pb-3.5">
          <Alert
            tone="warn"
            role="status"
            data-testid={`memberships-no-currency-${s.id}`}
            title={t('studio:payments.memberships.noCurrency', 'Set a currency for this database first: plans have no price without one.')}
            action={
              mayOpenConnections ? (
                <Button asChild size="sm" variant="secondary">
                  <a href="/studio" data-testid={`memberships-no-currency-open-${s.id}`}>
                    {t('studio:payments.memberships.openConnections', 'Open Data connections')}
                  </a>
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : null}
      {(table.longTerms ?? []).length > 0 ? (
        <div className="px-[var(--card-pad,20px)] pb-3.5">
          <Alert
            tone="warn"
            data-testid={`memberships-long-term-${s.id}`}
            title={t('studio:payments.memberships.longTerm.title', 'A minimum term longer than 24 months')}
          >
            {t('studio:payments.memberships.longTerm.body', '{plans}: members are bound for longer than 24 months before they may cancel. In Germany a consumer membership may bind for 24 months at most; shorten the minimum term in the plans table.', {
              plans: (table.longTerms ?? []).map((one) => one.name).join(', '),
            })}
          </Alert>
        </div>
      ) : null}
      {s.enabled && table.portalWarnings.length > 0 ? (
        <div className="flex flex-col gap-2 px-[var(--card-pad,20px)] pb-3.5">
          {table.portalWarnings.map((notice) => (
            <PortalNotice key={`${notice.provider}:${notice.mode}`} notice={notice} settingsId={s.id} />
          ))}
        </div>
      ) : null}
      {s.enabled ? (
        <>
          <Counts table={table} />
          <div className="flex flex-wrap items-center gap-x-[18px] gap-y-2 px-[var(--card-pad,20px)] pb-3.5">
            {table.counts.needsLook > 0 ? (
              <button type="button" className="inline-flex items-center gap-1.5 rounded-[10px] bg-warn-soft px-3 py-1.5 text-[13px] font-bold text-fg" onClick={onLook} data-testid={`memberships-needs-look-${s.id}`}>
                <Flag className="size-3.5 text-warn" aria-hidden="true" />
                {t('studio:payments.memberships.needsLook', 'Needs a look: {count}', { count: String(table.counts.needsLook) })}
              </button>
            ) : (
              <span className="text-[13px] text-fg-muted" data-testid={`memberships-needs-look-${s.id}`}>
                {t('studio:payments.memberships.needsLook', 'Needs a look: {count}', { count: '0' })}
              </span>
            )}
            {(table.counts.requests ?? 0) > 0 ? (
              <button type="button" className="inline-flex items-center gap-1.5 rounded-[10px] bg-warn-soft px-3 py-1.5 text-[13px] font-bold text-fg" onClick={onRequests} data-testid={`memberships-requests-${s.id}`}>
                <FileText className="size-3.5 text-warn" aria-hidden="true" />
                {t('studio:payments.memberships.requests.count', 'Serious-reason cancellations: {count}', { count: String(table.counts.requests ?? 0) })}
              </button>
            ) : null}
            {canManage && ending === null && running > 0 ? (
              <Button size="sm" variant="ghost" iconLeft={<CalendarX aria-hidden="true" />} onClick={() => setSheet('endEvery')} data-testid={`memberships-end-every-${s.id}`}>
                {t('studio:payments.memberships.endEvery.open', 'End every membership at the end of its period…')}
              </Button>
            ) : null}
            {canManage && table.counts.trial > 0 ? (
              <Button size="sm" variant="ghost" iconLeft={<Hourglass aria-hidden="true" />} onClick={() => setSheet('trials')} data-testid={`memberships-trials-${s.id}`}>
                {t('studio:payments.memberships.trials.open', 'End trials without a card early…')}
              </Button>
            ) : null}
            {canManage ? (
              <Button size="sm" variant="ghost" iconLeft={<FlaskConical aria-hidden="true" />} loading={rehearse.isPending} onClick={() => rehearse.mutate()} data-testid={`memberships-try-${s.id}`}>
                {t('studio:payments.apps.tryAsCustomer', 'Try {app} as a customer', { app: appName })}
              </Button>
            ) : null}
          </div>
          {ending === null ? null : (
            <div className="mx-[var(--card-pad,20px)] mb-3.5 flex flex-wrap items-center gap-2.5 rounded-[10px] bg-warn-soft px-3 py-2.5 text-[12.5px] text-fg" role="status" data-testid={`memberships-ending-${s.id}`}>
              <TriangleAlert className="size-[15px] shrink-0 text-warn" aria-hidden="true" />
              <span className="flex-1">
                {ending.stopped != null
                  ? ending.stopped.undo
                    ? t('studio:payments.memberships.endEvery.stateUndoStopped', 'Taking it back stopped on {date} after several tries. Not taken back yet: {left}. Nobody is at work on them now; "Try again" goes on with the same list.', { date: dayOf(ending.stopped.at, locale()), left: ending.stopped.left })
                    : t('studio:payments.memberships.endEvery.stateStopped', 'Stopped on {date} after several tries. Still to end: {left}. Nobody is at work on them now; "Try again" goes on with the same list.', { date: dayOf(ending.stopped.at, locale()), left: ending.stopped.left })
                  : ending.undoing === true
                  ? t('studio:payments.memberships.endEvery.stateUndoing', 'Being taken back since {date}: the memberships it ended renew again, one after the other.', { date: dayOf(ending.undoneAt ?? ending.at, locale()) })
                  : ending.undoUntil !== null && endUndoable
                  ? t('studio:payments.memberships.endEvery.stateUntil', 'Every membership ends at the end of its period, asked {date}: {count, plural, one {# membership} other {# memberships}} so far. It can be taken back until {until}.', {
                      date: dayOf(ending.at, locale()),
                      count: ending.count,
                      until: dayOf(ending.undoUntil, locale()),
                    })
                  : t('studio:payments.memberships.endEvery.state', 'Every membership ends at the end of its period, asked {date}: {count, plural, one {# membership} other {# memberships}} so far.', { date: dayOf(ending.at, locale()), count: ending.count })}
              </span>
              {canManage && ending.stopped != null ? (
                <Button size="sm" variant="secondary" iconLeft={<RotateCw aria-hidden="true" />} loading={tryAgain.isPending} onClick={() => tryAgain.mutate()} data-testid={`memberships-ending-again-${s.id}`}>
                  {t('studio:payments.memberships.endEvery.again', 'Try again')}
                </Button>
              ) : null}
              {/* An undo that stopped goes on by "Try again". */}
              {canManage && endUndoable && ending.stopped?.undo !== true ? (
                <Button size="sm" variant="secondary" iconLeft={<Undo2 aria-hidden="true" />} loading={undoEnd.isPending} onClick={() => undoEnd.mutate()} data-testid={`memberships-ending-undo-${s.id}`}>
                  {t('studio:payments.memberships.undo', 'Undo')}
                </Button>
              ) : null}
            </div>
          )}
          {takenBack === null ? null : (
            <div className="mx-[var(--card-pad,20px)] mb-3.5 flex flex-wrap items-center gap-2.5 rounded-[10px] bg-info-soft px-3 py-2.5 text-[12.5px] text-fg" role="status" data-testid={`memberships-taken-back-${s.id}`}>
              <Undo2 className="size-[15px] shrink-0 text-info" aria-hidden="true" />
              <span className="flex-1">{endEveryUndoneText(takenBack)}</span>
            </div>
          )}
          {trialsEarly === null ? null : (
            <div className="mx-[var(--card-pad,20px)] mb-3.5 flex flex-wrap items-center gap-2.5 rounded-[10px] bg-info-soft px-3 py-2.5 text-[12.5px] text-fg" role="status" data-testid={`memberships-trials-state-${s.id}`}>
              <Hourglass className="size-[15px] shrink-0 text-info" aria-hidden="true" />
              <span className="flex-1">
                {t('studio:payments.memberships.trials.state', '{count, plural, one {# trial ends} other {# trials end}} on {date}.', { count: trialsEarly.count, date: dayOf(trialsEarly.endsAt, locale()) })}
              </span>
              {canManage ? (
                <Button size="sm" variant="secondary" iconLeft={<Undo2 aria-hidden="true" />} loading={undoTrials.isPending} onClick={() => undoTrials.mutate()} data-testid={`memberships-trials-undo-${s.id}`}>
                  {t('studio:payments.memberships.undo', 'Undo')}
                </Button>
              ) : null}
            </div>
          )}
          {/* Keyed by version: a save (or anyone's change) starts the form again from what is kept. */}
          {canManage ? <SettingsForm key={s.version} settings={s} trialCredits={table.trialCredits} /> : <SettingsReadOnly settings={s} />}
          {stripe && s.ways.includes('provider') ? (
            <div className="border-t border-border bg-surface-2 px-[var(--card-pad,20px)] py-3 text-[12.5px] text-fg-muted" data-testid={`memberships-fee-${s.id}`}>
              {t('studio:payments.memberships.fee', 'Stripe Billing adds 0.7% of what members pay, charged by Stripe to your account.')}
            </div>
          ) : null}
        </>
      ) : null}
      {sheet === 'on' ? <SwitchOnSheet table={table} appName={appName} connected={connected} onClose={() => setSheet(null)} /> : null}
      {sheet === 'endEvery' ? <EndEveryDialog table={table} onClose={() => setSheet(null)} /> : null}
      {sheet === 'trials' ? <TrialsEarlyDialog table={table} onClose={() => setSheet(null)} /> : null}
      {offRefused === null ? null : (
        <SwitchOffRefused
          appName={appName}
          count={offRefused}
          onClose={() => setOffRefused(null)}
          onEndEvery={() => {
            setOffRefused(null);
            setSheet('endEvery');
          }}
        />
      )}
    </Card>
  );
}

/** The marks a payment manager takes off here: about a second subscription's money. */
const CHECKED_HERE: ReadonlySet<string | null> = new Set(['second', 'secondWaits', 'secondKept']);

/** Checking one off ends the asking for its refund, so the sentence is read once more first. */
function CheckOffDialog({ member, onClose }: { member: MemberView | null; onClose: () => void }): ReactNode {
  const client = useQueryClient();
  const toasts = useAppToasts();
  const check = useMutation({
    mutationFn: async () => (member === null ? undefined : await markMembershipChecked(member.id)),
    onSuccess: async () => {
      toasts.push({ variant: 'success', title: t('studio:payments.activity.toast.checked', 'Marked as checked') });
      await client.invalidateQueries({ queryKey: MEMBERSHIPS_QUERY_KEY });
      onClose();
    },
  });
  const close = (): void => {
    check.reset();
    onClose();
  };
  return (
    <Modal open={member !== null} onOpenChange={(open) => (open ? undefined : close())}>
      {member === null ? null : (
        <>
          <ModalHeader title={t('studio:payments.activity.markChecked', 'Mark as checked')} closeLabel={t('studio:payments.activity.cancel', 'Cancel')} />
          <ModalBody className="flex flex-col gap-3.5">
            <p className="text-[13px] leading-normal">{lookLine(member)}</p>
            {check.isError ? <Alert tone="danger" role="alert" title={errorText(check.error)} /> : null}
          </ModalBody>
          <ModalFooter>
            <Button variant="secondary" onClick={close}>
              {t('studio:payments.activity.cancel', 'Cancel')}
            </Button>
            <Button loading={check.isPending} onClick={() => check.mutate()} data-testid="memberships-check-save">
              {t('studio:payments.activity.markChecked', 'Mark as checked')}
            </Button>
          </ModalFooter>
        </>
      )}
    </Modal>
  );
}

/** One line per member that needs a look, each opening the member's panel on the app's record page. */
function NeedsLook({ table, appName, canManage, bootstrap, onBack }: { table: MemberTable; appName: string; canManage: boolean; bootstrap: BootstrapData | undefined; onBack: () => void }): ReactNode {
  const [checking, setChecking] = useState<MemberView | null>(null);
  const list = useQuery(membersQuery(table.settings.id, { needsLook: true }));
  const slug = bootstrap === undefined ? null : slugForTable(bootstrap, table.settings.connectionId, table.settings.membersTable);
  const titleId = `memberships-look-${table.settings.id}`;
  return (
    <Card padded={false} aria-labelledby={titleId} data-testid="memberships-needs-look">
      <CardHeader className="flex flex-wrap items-center gap-2.5">
        <h2 id={titleId} className="text-[14.5px] font-bold">
          {t('studio:payments.memberships.lookTitle', 'Needs a look · {app}', { app: appName })}
        </h2>
        <Badge tone="warn">
          <bdi dir="ltr" className="font-mono">
            {String(table.counts.needsLook)}
          </bdi>
        </Badge>
        <Button size="sm" variant="link" className="ms-auto" iconLeft={<ArrowLeft aria-hidden="true" />} onClick={onBack} data-testid="memberships-look-back">
          {t('studio:payments.memberships.lookBack', 'Back to Memberships')}
        </Button>
      </CardHeader>
      {list.isPending ? (
        <div className="flex flex-col gap-2 p-5">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-2/3" />
        </div>
      ) : list.isError ? (
        <div className="p-5">
          <Alert tone="danger" role="alert" title={errorText(list.error)} />
        </div>
      ) : list.data.memberships.length === 0 ? (
        <p className="px-[var(--card-pad,20px)] py-6 text-[13px] text-fg-muted">{t('studio:payments.memberships.lookEmpty', 'Nothing needs a look now.')}</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {list.data.memberships.map((member) => {
            const chip = chipOf(member);
            const href = slug === null || member.memberKey === null ? null : hrefForRecord(slug, member.memberKey);
            return (
              <li key={member.id} className="flex flex-wrap items-center gap-3.5 border-t border-border px-[var(--card-pad,20px)] py-3 first:border-t-0" data-testid={`memberships-look-row-${member.id}`}>
                <div className="flex min-w-[240px] flex-1 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <bdi dir="ltr" className="font-mono text-[13px] font-bold">
                      {member.memberKey ?? member.customerKey}
                    </bdi>
                    <Badge tone={CHIP_TONES[chip]}>{chipWord(chip)}</Badge>
                    <span className="text-[12.5px] text-fg-muted">{member.planKey}</span>
                  </div>
                  <span className="text-[12.5px] text-fg">{lookLine(member)}</span>
                </div>
                {canManage && CHECKED_HERE.has(member.needsLookReason) ? (
                  <Button size="sm" variant="secondary" onClick={() => setChecking(member)} data-testid={`memberships-look-check-${member.id}`}>
                    {t('studio:payments.activity.markChecked', 'Mark as checked')}
                  </Button>
                ) : null}
                {href === null ? null : (
                  <Button asChild size="sm" variant="secondary">
                    <a href={href} data-testid={`memberships-look-open-${member.id}`}>
                      {t('studio:payments.memberships.openMember', 'Open member')}
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </a>
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <CheckOffDialog member={checking} onClose={() => setChecking(null)} />
    </Card>
  );
}

// ─── The tab ────────────────────────────────────────────────────────────────

export interface MembershipsTabProps {
  /** A payment service is connected (a check passed in test or live). */
  connected: boolean;
  /** Stripe is one of them: the card names Stripe Billing's fee. */
  stripe: boolean;
  onOpenSetup: () => void;
}

/** The tab's count: memberships that need a look, across every table. Zero while it cannot be read. */
export function useMembershipsLookCount(enabled: boolean): number {
  const list = useQuery({ ...membershipsQuery(), enabled, retry: false });
  return (list.data?.tables ?? []).reduce((sum, table) => sum + table.counts.needsLook, 0);
}

export function MembershipsTab({ connected, stripe, onOpenSetup }: MembershipsTabProps): ReactNode {
  const list = useQuery(membershipsQuery());
  const bootstrap = useQuery(bootstrapQuery()).data;
  const [looking, setLooking] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);

  if (list.isPending)
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  if (list.isError)
    return (
      <Alert
        tone="danger"
        role="alert"
        data-testid="memberships-load-error"
        title={
          list.error instanceof ApiError && list.error.status === 403
            ? t('studio:payments.memberships.forbidden', 'Seeing memberships needs the “Set up payments” or the “See payment activity” permission.')
            : errorText(list.error)
        }
      />
    );

  const { canManage, tables } = list.data;
  const lookingAt = looking === null ? null : (tables.find((table) => table.settings.id === looking) ?? null);
  if (lookingAt !== null) return <NeedsLook table={lookingAt} appName={appNameOf(bootstrap, lookingAt)} canManage={canManage} bootstrap={bootstrap} onBack={() => setLooking(null)} />;
  const askingAt = asking === null ? null : (tables.find((table) => table.settings.id === asking) ?? null);
  if (askingAt !== null) return <MembershipRequests table={askingAt} appName={appNameOf(bootstrap, askingAt)} bootstrap={bootstrap} onBack={() => setAsking(null)} />;

  return (
    <div className="flex flex-col gap-4" data-testid="payments-memberships">
      {!canManage ? <Alert tone="info" data-testid="memberships-view-only" title={t('studio:payments.memberships.viewOnly', 'You can view memberships. Ask someone who manages payments to change them.')} /> : null}
      <div className="flex flex-col gap-0.5">
        <h2 className="text-[16px] font-extrabold tracking-[-.01em]">{t('studio:payments.memberships.title', 'Apps that sell memberships')}</h2>
        <p className="max-w-[720px] text-[12.5px] text-fg-muted">
          {t('studio:payments.memberships.sub', 'Each installed app that declares memberships. Members pay on the Stripe or PayPal page, or renew by pay link. Memberships stay off until you switch them on.')}
        </p>
      </div>
      {!connected && tables.length > 0 ? (
        <Alert
          tone="warn"
          role="status"
          data-testid="memberships-no-service"
          title={t('studio:payments.memberships.testOnly', 'No payment service is connected yet. You can switch memberships on and try them as a customer in test mode. Members can join for real once Stripe or PayPal is connected.')}
          action={
            <Button size="sm" variant="secondary" onClick={onOpenSetup}>
              {t('studio:payments.activity.openSetup', 'Open setup')}
            </Button>
          }
        />
      ) : null}
      {tables.length === 0 ? (
        <Card data-testid="memberships-empty">
          <div className="flex flex-col items-center gap-2.5 px-6 py-[52px] text-center">
            <IconTile icon={<Repeat />} />
            <p className="text-[14px] font-bold">{t('studio:payments.memberships.empty', 'No installed app sells memberships')}</p>
            <p className="text-[12.5px] text-fg-muted">{t('studio:payments.memberships.emptySub', 'An app that declares memberships shows here once it is installed.')}</p>
          </div>
        </Card>
      ) : (
        tables.map((table) => (
          <TableCard
            key={table.settings.id}
            table={table}
            appName={appNameOf(bootstrap, table)}
            canManage={canManage}
            connected={connected}
            stripe={stripe}
            noCurrency={currencyOf(bootstrap, table.settings.connectionId) === null}
            mayOpenConnections={bootstrap !== undefined && holdsSystemAction(bootstrap, 'connections.manage')}
            onLook={() => setLooking(table.settings.id)}
            onRequests={() => setAsking(table.settings.id)}
          />
        ))
      )}
    </div>
  );
}
