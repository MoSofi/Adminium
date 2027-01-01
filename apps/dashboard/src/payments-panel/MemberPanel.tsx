// SPDX-License-Identifier: MIT
/**
 * The member panel: a member's membership beside their row on the app's
 * record page, as Adminium keeps it.
 *
 * The head reads in the comps' order: plan, status chip, paid through, renews
 * (date · amount · way), a booked price move or plan change, then what the
 * status says. The notices the server can tell sit above it: a sign-up still
 * open, a reason to look. Periods are newest first. The actions are the
 * server's (`actions`): the front desk's as buttons, the payment managers'
 * extras under **More**, and nothing shown that does not apply now — never a
 * greyed button.
 *
 * Every action is a sheet; the irreversible one (cancel now) has two steps
 * and says so. An upgrade at once shows what falls due now and what each
 * period costs after it, as the server works it out, before it is made. A
 * period is refunded through the Payment panel's own two-step
 * refund, by the period's online payment. A test membership the person may
 * rehearse gets the test panel beside it.
 *
 * A cancel that arrived through the cancel page with no sign-in, or by a
 * letter staff recorded, is marked so; a dearer price waiting for the
 * member's yes says whether it came. A cancellation by letter or e-mail is
 * recorded here with the moment it arrived, which sets the end.
 *
 * Loaded lazily, with its words, only on a member's record.
 */
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  DateInput,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  FormDialog,
  FormDialogBody,
  FormDialogFooter,
  FormDialogHeader,
  FormField,
  Input,
  InputGroup,
  Radio,
  RadioGroup,
  Select,
  Skeleton,
  Textarea,
} from '@adminium/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Banknote,
  CalendarCheck,
  CalendarX,
  CircleAlert,
  CircleArrowUp,
  CirclePause,
  CircleX,
  Clock,
  EllipsisVertical,
  FileText,
  FlaskConical,
  Hourglass,
  Info,
  Mail,
  Play,
  RefreshCw,
  Repeat,
  RotateCcw,
  Tag,
  TriangleAlert,
  Undo2,
  UserRound,
  type LucideIcon,
} from 'lucide-react';

import { t } from '../i18n/t.js';
import { useAppToasts } from '../pages/toasts.js';
import { DESK_ACTIONS, DESK_WAYS, type DeskWay, memberAction, memberPanelKey, previewUpgrade, type MemberActionAnswer, type MemberActionInput, type MemberPanelView, type MemberRecord, type MemberView, type PeriodView, type PlanLine, type StaffAction } from './memberPanelApi.js';
import { CHIP_TONES, NOTICE_DAYS, chipOf, dayInput, dayOf, dayTimeOf, endOf, endOfDay, lastDayOf, oneDayOf, spanOf } from './memberText.js';
import { actionErrorText, chipWord } from './memberWords.js';
import MemberTestPanel from './MemberTestPanel.js';
import { decimalsOf, formatMoney, moreThan, newPaymentKey, typedAmount } from './paymentText.js';
import { readerLocale, usePaymentsMessages } from './paymentsMessages.js';
import RefundDialog from './RefundDialog.js';
import { whyRefundFailed } from './refundWords.js';
import { serviceName } from './serviceName.js';

// ─── Words ──────────────────────────────────────────────────────────────────
// Switches, never assembled keys: a key built at runtime is invisible to the
// extractor and to the parity gate.

/** How the membership pays: online at its service, by pay link, or a trial with no card. */
function wayWord(membership: Pick<MemberView, 'way' | 'provider'>): string {
  if (membership.way === 'link') return t('payments:member.way.link', 'Pay link');
  if (membership.way === 'trial') return t('payments:member.way.trial', 'No card');
  return t('payments:member.way.online', 'Online · {service}', { service: serviceName(membership.provider ?? '') });
}

function lookWord(reason: string | null): string {
  switch (reason) {
    case 'binding':
      return t('payments:member.look.binding', 'The subscription at the payment service is not the one this membership signed up for. The member has no access until someone looks.');
    case 'discounted':
      return t('payments:member.look.discounted', 'A discount applies at the payment service. The member has no access until someone looks.');
    case 'foreign':
      return t('payments:member.look.foreign', 'The subscription was changed at the payment service in a way Adminium never makes. The member has no access until someone looks.');
    case 'price':
      return t('payments:member.look.price', 'The payment service charges another price than the one this membership keeps.');
    case 'amount':
      return t('payments:member.look.amount', 'A period was charged another amount than the price this membership keeps.');
    case 'noMoney':
      return t('payments:member.look.noMoney', 'A period is marked paid at the payment service with no payment behind it.');
    case 'periodCount':
      return t('payments:member.look.periodCount', 'This plan has a fixed number of payments, and the member changed plans on the way. Adminium cannot tell how many were paid on this plan, so it did not end the membership. Count them, and cancel it once the last one is paid.');
    case 'currency':
      return t('payments:member.look.currency', "The app's currency was changed while a change of plan or price was waiting for this member. The member goes on paying the price they have, in the currency they joined with. For another plan or price, they join again.");
    case 'chargedAfter':
      return t('payments:member.look.chargedAfter', 'PayPal went on charging after the member had cancelled. The membership is cancelled for good now. Give back what was charged after the cancellation.');
    case 'selfDeleted':
      return t('payments:member.look.selfDeleted', 'The person who pays deleted their own details, and the payment service went on charging them. They can no longer sign in to cancel. Cancel the membership, and give back what was charged since that day: the activity log has the day. Adminium cancelled and refunded nothing.');
    case 'second':
      return t('payments:member.look.second', 'A second subscription for this membership was found at the payment service: it was cancelled and what it took refunded.');
    case 'secondWaits':
      return t('payments:member.look.secondWaits', 'A second subscription for this membership was found at the payment service and cancelled. The refund of what it took is not confirmed yet: the payment service does not make it yet, or a debit or the refund is still on its way. Adminium asks again every day. If you give the money back yourself, look at the payment service first, then mark this as checked under Payments, Memberships: that ends the asking.');
    case 'secondKept':
      return t('payments:member.look.secondKept', 'A second subscription for this membership was found at the payment service and cancelled, but no refund of all it took was confirmed. Look there what went back, give the member what is missing, then mark this as checked under Payments, Memberships.');
    case 'mapping':
      return t('payments:member.look.mapping', "The app's memberships could not be read.");
    default:
      return t('payments:member.look.other', 'Something about this membership needs a look.');
  }
}

/** The plan's name as its row reads now; its key while the row cannot be read. */
function planNameOf(view: MemberPanelView): string {
  return view.plan?.name ?? view.membership.planKey;
}

/** A plan the member may move to, by its key: its name from the list, else the key. */
function otherPlanName(view: MemberPanelView, key: string): string {
  return view.plans.find((plan) => plan.key === key)?.name ?? key;
}

/** How often a plan charges: "month", "3 months". */
function intervalWord(plan: PlanLine): string {
  const count = plan.intervalCount;
  switch (plan.interval) {
    case 'day':
      return t('payments:member.every.day', '{count, plural, one {day} other {# days}}', { count });
    case 'week':
      return t('payments:member.every.week', '{count, plural, one {week} other {# weeks}}', { count });
    case 'year':
      return t('payments:member.every.year', '{count, plural, one {year} other {# years}}', { count });
    default:
      return t('payments:member.every.month', '{count, plural, one {month} other {# months}}', { count });
  }
}

/** A plan's price: "€89.00 / month". */
function planPrice(plan: PlanLine, locale: string): string {
  return t('payments:member.change.price', '{price} / {every}', { price: formatMoney(plan.amount, plan.currency, locale), every: intervalWord(plan) });
}

/** A plan as a choice reads: "Ten classes · €89.00 / month". */
function planChoice(plan: PlanLine, locale: string): string {
  return t('payments:member.change.option', '{name} · {price}', { name: plan.name, price: planPrice(plan, locale) });
}

function kindWord(period: PeriodView): string {
  if (period.kind === 'fee') return t('payments:member.kind.fee', 'Joining fee');
  if (period.kind === 'difference') return t('payments:member.kind.difference', 'Upgrade difference');
  if (period.kind === 'trial') return t('payments:member.kind.trial', 'Trial credits');
  return t('payments:member.kind.period', 'Period');
}

const STATE_TONES: Record<PeriodView['state'], 'pos' | 'danger' | 'warn' | 'neutral' | 'info'> = {
  open: 'neutral',
  due: 'info',
  paid: 'pos',
  failed: 'danger',
  refunded: 'neutral',
  disputed: 'warn',
  void: 'neutral',
};

function stateWord(state: PeriodView['state']): string {
  switch (state) {
    case 'open':
      return t('payments:member.state.open', 'Running');
    case 'due':
      return t('payments:member.state.due', 'Due');
    case 'paid':
      return t('payments:member.state.paid', 'Paid');
    case 'failed':
      return t('payments:member.state.failed', 'Failed');
    case 'refunded':
      return t('payments:member.state.refunded', 'Refunded');
    case 'disputed':
      return t('payments:member.state.disputed', 'Disputed');
    case 'void':
      return t('payments:member.state.void', 'Void');
  }
}

// ─── Parts ──────────────────────────────────────────────────────────────────

function Line({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }): ReactNode {
  return (
    <p className="flex items-start gap-2 text-[13px] leading-normal text-fg">
      <Icon className="mt-0.5 size-[15px] shrink-0 text-fg-subtle" aria-hidden="true" />
      <span className="min-w-0 flex-1">{children}</span>
    </p>
  );
}

/** A figure in a sentence: mono, left to right inside any text. */
function Fig({ children }: { children: ReactNode }): ReactNode {
  return (
    <bdi dir="ltr" className="font-mono text-[.95em] font-medium">
      {children}
    </bdi>
  );
}

const NOTICE_TONES = { info: 'bg-info-soft text-info', warn: 'bg-warn-soft text-warn', danger: 'bg-danger-soft text-danger' } as const;

function Notice({ tone, icon: Icon, children, testId }: { tone: keyof typeof NOTICE_TONES; icon: LucideIcon; children: ReactNode; testId: string }): ReactNode {
  return (
    <div role="status" className="flex items-start gap-2.5 rounded-[10px] border border-border bg-surface-2 px-3 py-2.5" data-testid={testId}>
      <span className={`flex size-7 shrink-0 items-center justify-center rounded-md ${NOTICE_TONES[tone]}`}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 pt-1 text-[13px] leading-normal text-fg">{children}</div>
    </div>
  );
}

/** The head's lines for this membership, in the comps' order. */
function headLines(view: MemberPanelView, locale: string): { icon: LucideIcon; text: ReactNode; id: string }[] {
  const m = view.membership;
  const money = (amount: string): string => formatMoney(amount, m.currency, locale);
  const chip = chipOf(m);
  const out: { icon: LucideIcon; text: ReactNode; id: string }[] = [];
  const put = (id: string, icon: LucideIcon, key: string, fallback: string, args: Record<string, string>): void => {
    out.push({ id, icon, text: t(key, fallback, args) });
  };
  if ((chip === 'paused' || chip === 'pausing') && m.pauseFrom !== null && m.pauseUntil != null) put('pausesUntil', CirclePause, 'payments:member.pausesUntil', 'Pauses from {date} to {until}, asked for by the member. It resumes by itself.', { date: dayOf(m.pauseFrom, locale), until: dayOf(m.pauseUntil, locale) });
  else if (chip === 'paused' && m.pauseFrom !== null) put('paused', CirclePause, 'payments:member.pausedSince', 'Paused since {date}', { date: dayOf(m.pauseFrom, locale) });
  if (m.paidThrough !== null && ['current', 'pausing', 'ending', 'pastDue'].includes(chip)) put('paid', CalendarCheck, 'payments:member.paidThrough', 'Paid through {date}', { date: dayOf(m.paidThrough, locale) });
  if (chip === 'current' && m.renewsOn !== null) {
    if (m.way === 'link') put('renews', Mail, 'payments:member.renewsLink', 'Renews by pay link · {amount} · the period from {date}', { amount: money(m.priceAmount), date: dayOf(m.renewsOn, locale) });
    else put('renews', RefreshCw, 'payments:member.renews', 'Renews {date} · {amount} · {way}', { date: dayOf(m.renewsOn, locale), amount: money(m.priceAmount), way: wayWord(m) });
  }
  if (m.priceMoveFrom !== null) put('price', Tag, 'payments:member.priceMove', "Moves to the plan's new price from {date}", { date: dayOf(m.priceMoveFrom, locale) });
  const offer = view.priceOffer ?? null;
  if (offer !== null && offer.acceptedAt === null && chip !== 'ended')
    put('offer', Tag, 'payments:member.offer.waiting', 'New price {amount} offered from {date}: the member has not agreed yet and keeps {previous} until they do.', {
      amount: formatMoney(offer.amount, offer.currency, locale),
      previous: formatMoney(offer.previous, offer.currency, locale),
      date: dayOf(offer.movesFrom, locale),
    });
  else if (offer !== null && offer.acceptedAt !== null && m.priceMoveFrom !== null)
    put('offer', Tag, 'payments:member.offer.accepted', 'The member agreed to the new price {amount} on {date}.', { amount: formatMoney(offer.amount, offer.currency, locale), date: dayOf(offer.acceptedAt, locale) });
  if (m.cancelledBy === 'form' && m.cancelReceivedAt != null)
    put('cancelledBy', Mail, 'payments:member.cancelledForm', 'Cancelled through the cancel page, without signing in, on {date}. The member is mailed 3 days before the end.', { date: dayTimeOf(m.cancelReceivedAt, locale) });
  else if (m.cancelledBy === 'letter' && m.cancelReceivedAt != null)
    put('cancelledBy', FileText, 'payments:member.cancelledLetter', 'Cancelled by a letter or e-mail that arrived on {date}.', { date: dayTimeOf(m.cancelReceivedAt, locale) });
  else if (m.cancelledBy === 'member' && m.cancelReceivedAt != null) put('cancelledBy', UserRound, 'payments:member.cancelledMember', 'Cancelled by the member on {date}.', { date: dayTimeOf(m.cancelReceivedAt, locale) });
  if (m.nextPlanKey !== null) {
    const next = otherPlanName(view, m.nextPlanKey);
    if (m.renewsOn !== null) put('next', ArrowRight, 'payments:member.nextPlan', '{plan} from {date}, booked', { plan: next, date: dayOf(m.renewsOn, locale) });
    else put('next', ArrowRight, 'payments:member.nextPlanPlain', '{plan} from the next renewal, booked', { plan: next });
  }
  if (chip === 'trial' && m.trialEndsAt !== null) {
    if (m.way === 'trial') put('trial', Hourglass, 'payments:member.trialNoCard', 'Trial ends {date} · no card yet', { date: dayTimeOf(m.trialEndsAt, locale) });
    else put('trial', Hourglass, 'payments:member.trialCard', 'Trial ends {date} · first charge {amount} · {way}', { date: dayTimeOf(m.trialEndsAt, locale), amount: money(m.priceAmount), way: wayWord(m) });
  }
  if (chip === 'scheduled' && m.startsAt != null) put('starts', Hourglass, 'payments:member.startsOn', 'Starts {date} · first charge {amount} · nothing is charged or open before', { date: dayOf(m.startsAt, locale), amount: money(m.priceAmount) });
  if (chip === 'ending') {
    const end = endOf(m);
    if (end !== null) put('ends', CalendarX, 'payments:member.ends', 'Ends {date}: access until {last}.', { date: dayOf(end, locale), last: lastDayOf(end, locale) });
    else put('ends', CalendarX, 'payments:member.endsPlain', 'Ends at the end of its period.', {});
  }
  if (chip === 'pastDue') {
    const failed = view.periods.find((period) => period.state === 'failed');
    if (failed === undefined) put('failed', CircleAlert, 'payments:member.pastDuePlain', 'The last renewal failed. The failure rule decides how long the member keeps access.', {});
    else put('failed', CircleAlert, 'payments:member.pastDue', 'The {date} renewal failed. The failure rule decides how long the member keeps access.', { date: oneDayOf(failed.startsAt, locale) });
    if (m.graceEndsAt !== null) put('grace', Clock, 'payments:member.graceEnds', 'The grace ends {date}: the member keeps access until then.', { date: dayTimeOf(m.graceEndsAt, locale) });
  }
  if (chip === 'lapsed') put('lapsed', CircleX, 'payments:member.lapsed', 'The renewal failed and the payment service gave up. The member can come back by paying.', {});
  // Still running until the pause begins: "Paused since" is only for a membership the pause has reached.
  if (chip === 'pausing' && m.pauseFrom !== null && m.pauseUntil == null) put('pausing', CirclePause, 'payments:member.pausesFrom', 'Pauses from {date}. Nothing is charged until someone resumes.', { date: dayOf(m.pauseFrom, locale) });
  if (chip === 'ended' && m.endedAt !== null) put('ended', CalendarX, 'payments:member.endedOn', 'Ended {date}', { date: dayOf(m.endedAt, locale) });
  if (m.quantity > 1) put('quantity', Info, 'payments:member.quantity', '{count} places', { count: String(m.quantity) });
  return out;
}

function PeriodRow({ period, membership, locale, first }: { period: PeriodView; membership: MemberView; locale: string; first: boolean }): ReactNode {
  const dates = period.kind === 'fee' ? oneDayOf(period.startsAt, locale) : spanOf(period, locale);
  const way = period.state !== 'paid' && period.state !== 'refunded' && period.state !== 'disputed' ? null : period.attemptId === null ? t('payments:member.way.desk', 'Desk') : wayWord({ way: 'provider', provider: period.provider ?? membership.provider });
  const sub =
    period.state === 'failed'
      ? period.failureMessage === null
        ? t('payments:member.row.failed', 'The renewal failed')
        : t('payments:member.row.failedWhy', 'The renewal failed: {message}', { message: period.failureMessage })
      : period.state === 'disputed'
        ? period.disputedAt === null
          ? t('payments:member.row.disputed', 'Open dispute: decide when it closes')
          : t('payments:member.row.disputedOn', 'Dispute opened {date}: decide when it closes', { date: dayOf(period.disputedAt, locale) })
        : period.state === 'due'
          ? t('payments:member.row.due', 'Due from {date}', { date: dayOf(period.startsAt, locale) })
          : null;
  return (
    <li className={`flex items-start gap-2.5 px-3 py-2.5 ${first ? '' : 'border-t border-border'}`} data-testid={`member-period-${period.id}`}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <bdi dir="ltr" className="font-mono text-[13px] font-semibold">
            {dates}
          </bdi>
          <span className="text-[12.5px] text-fg-muted">{kindWord(period)}</span>
          <Badge tone={STATE_TONES[period.state]}>{stateWord(period.state)}</Badge>
          {membership.mode === 'test' ? <Badge tone="warn">{t('payments:member.test', 'Test')}</Badge> : null}
        </div>
        {way === null ? null : (
          <div>
            <Badge tone="neutral">{way}</Badge>
          </div>
        )}
        {sub === null ? null : <span className="text-[12.5px] text-fg-muted">{sub}</span>}
      </div>
      <bdi dir="ltr" className="whitespace-nowrap font-mono text-[13px] font-semibold">
        {formatMoney(period.amount, period.currency, locale)}
      </bdi>
    </li>
  );
}

// ─── Sheets ─────────────────────────────────────────────────────────────────

type Sheet = 'pause' | 'resume' | 'undoPause' | 'cancel' | 'undoCancel' | 'change' | 'upgrade' | 'desk' | 'cancelNow' | 'movePrice' | 'endTrial' | 'refundPick' | 'recordCancel';

interface SheetProps {
  view: MemberPanelView;
  locale: string;
  run: (input: MemberActionInput) => void;
  pending: boolean;
  problem: string | null;
  onClose: () => void;
}

/** A one-paragraph sheet: what happens, and the one button that does it. */
function SimpleSheet({ title, body, note, submit, danger, onSubmit, pending, problem, onClose, testId }: { title: string; body: ReactNode; note?: ReactNode; submit: string; danger?: boolean; onSubmit: () => void; pending: boolean; problem: string | null; onClose: () => void; testId: string }): ReactNode {
  return (
    <FormDialog open onOpenChange={(open) => (open ? undefined : onClose())} width={520}>
      <form
        className="flex min-h-0 flex-col"
        data-testid={testId}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <FormDialogHeader title={title} closeLabel={t('payments:member.close', 'Close')} />
        <FormDialogBody className="flex flex-col gap-3.5">
          {problem === null ? null : <Alert tone="danger" role="alert" title={problem} />}
          <p className="text-[13.5px] leading-normal">{body}</p>
          {note === undefined ? null : (
            <p className="flex items-start gap-2 rounded-[10px] bg-surface-2 px-3 py-2.5 text-[12.5px] text-fg">
              <Info className="mt-0.5 size-[15px] shrink-0 text-fg-subtle" aria-hidden="true" />
              <span>{note}</span>
            </p>
          )}
        </FormDialogBody>
        <FormDialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('payments:member.dismiss', 'Cancel')}
          </Button>
          <Button type="submit" variant={danger === true ? 'destructive' : 'primary'} loading={pending} data-testid={`${testId}-submit`}>
            {submit}
          </Button>
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}

/** A plan from the plans it may move to (the server's `plans`: active, its currency, not its own). */
function ChangeSheet({ view, locale, run, pending, problem, onClose }: SheetProps): ReactNode {
  const [plan, setPlan] = useState('');
  const m = view.membership;
  const chosen = view.plans.some((one) => one.key === plan);
  return (
    <FormDialog open onOpenChange={(open) => (open ? undefined : onClose())} width={560}>
      <form
        className="flex min-h-0 flex-col"
        data-testid="member-sheet-change"
        onSubmit={(event) => {
          event.preventDefault();
          if (chosen) run({ id: m.id, action: 'change', plan });
        }}
      >
        <FormDialogHeader title={t('payments:member.change.title', 'Change the plan at renewal')} closeLabel={t('payments:member.close', 'Close')} />
        <FormDialogBody className="flex flex-col gap-3.5">
          {problem === null ? null : <Alert tone="danger" role="alert" title={problem} />}
          <FormField label={t('payments:member.change.plan', 'Plan')} helper={view.plan === null ? t('payments:member.change.nowPlain', 'Now on {plan}.', { plan: planNameOf(view) }) : t('payments:member.change.now', 'Now on {plan} · {price}.', { plan: view.plan.name, price: planPrice(view.plan, locale) })} required>
            <Select value={plan} onChange={(event) => setPlan(event.target.value)} data-testid="member-change-plan">
              <option value="" disabled>
                {t('payments:member.change.choose', 'Choose a plan')}
              </option>
              {view.plans.map((one) => (
                <option key={one.key} value={one.key}>
                  {planChoice(one, locale)}
                </option>
              ))}
            </Select>
          </FormField>
          <p className="flex items-start gap-2 rounded-[10px] bg-info-soft px-3 py-2.5 text-[12.5px] text-fg">
            <Info className="mt-0.5 size-[15px] shrink-0 text-info" aria-hidden="true" />
            <span>
              {m.renewsOn === null
                ? t('payments:member.change.notePlain', "The new plan starts at the next renewal, dearer or cheaper. Only “Move to the plan's new price” waits 30 days after an e-mail.")
                : t('payments:member.change.note', "The new plan starts at the renewal on {date}, dearer or cheaper. Only “Move to the plan's new price” waits 30 days after an e-mail.", { date: dayOf(m.renewsOn, locale) })}
            </span>
          </p>
        </FormDialogBody>
        <FormDialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('payments:member.dismiss', 'Cancel')}
          </Button>
          <Button type="submit" aria-disabled={!chosen} loading={pending} data-testid="member-sheet-change-submit">
            {t('payments:member.change.submit', 'Book the change')}
          </Button>
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}

/** The plans an upgrade at once may go to: dearer, and charged as often as the plan it is on. */
export function dearerPlans(view: MemberPanelView): PlanLine[] {
  const now = view.plan;
  return view.plans.filter((plan) => moreThan(plan.amount, view.membership.priceAmount) && (now === null || (plan.interval === now.interval && plan.intervalCount === now.intervalCount)));
}

/** A dearer plan from today: what falls due now and what each period costs after it, read from the server before it is made. */
function UpgradeSheet({ view, locale, run, pending, problem, onClose }: SheetProps): ReactNode {
  const plans = dearerPlans(view);
  const [plan, setPlan] = useState(plans.length === 1 ? plans[0]!.key : '');
  const m = view.membership;
  const chosen = plans.find((one) => one.key === plan) ?? null;
  // Apart from the panel's key: the panel read again after the upgrade must not ask for the preview again.
  const preview = useQuery({ queryKey: ['member-upgrade-preview', m.id, plan], queryFn: () => previewUpgrade(m.id, plan), enabled: chosen !== null, retry: false, staleTime: 0 });
  const told = chosen === null ? null : (preview.data ?? null);
  const money = (amount: string, currency: string): string => formatMoney(amount, currency, locale);
  return (
    <FormDialog open onOpenChange={(open) => (open ? undefined : onClose())} width={560}>
      <form
        className="flex min-h-0 flex-col"
        data-testid="member-sheet-upgrade"
        onSubmit={(event) => {
          event.preventDefault();
          if (told !== null) run({ id: m.id, action: 'upgrade', plan });
        }}
      >
        <FormDialogHeader title={t('payments:member.upgrade.title', 'Upgrade now')} closeLabel={t('payments:member.close', 'Close')} />
        <FormDialogBody className="flex flex-col gap-3.5">
          {problem === null ? null : <Alert tone="danger" role="alert" title={problem} />}
          <FormField label={t('payments:member.change.plan', 'Plan')} helper={view.plan === null ? t('payments:member.change.nowPlain', 'Now on {plan}.', { plan: planNameOf(view) }) : t('payments:member.change.now', 'Now on {plan} · {price}.', { plan: view.plan.name, price: planPrice(view.plan, locale) })} required>
            <Select value={plan} onChange={(event) => setPlan(event.target.value)} data-testid="member-upgrade-plan">
              <option value="" disabled>
                {t('payments:member.change.choose', 'Choose a plan')}
              </option>
              {plans.map((one) => (
                <option key={one.key} value={one.key}>
                  {planChoice(one, locale)}
                </option>
              ))}
            </Select>
          </FormField>
          {chosen === null ? null : preview.isError ? (
            <Alert tone="danger" role="alert" title={actionErrorText(preview.error, 'upgrade')} />
          ) : told === null ? (
            <div className="flex flex-col gap-2" aria-busy="true" data-testid="member-upgrade-loading">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-5 w-1/2" />
            </div>
          ) : (
            <dl className="m-0 flex flex-col rounded-[12px] border border-border-strong px-3.5" data-testid="member-upgrade-preview">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5">
                <dt className="flex-1 text-[13px] font-bold">{t('payments:member.upgrade.dueNow', 'Due now')}</dt>
                <dd className="m-0 flex flex-col items-end">
                  <bdi dir="ltr" className="font-mono text-[17px] font-bold" data-testid="member-upgrade-due">
                    {money(told.amount, told.currency)}
                  </bdi>
                  {told.until === null ? null : <span className="text-[12px] text-fg-muted">{t('payments:member.upgrade.until', 'for the days until {date}', { date: dayOf(told.until, locale) })}</span>}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-t border-border py-2.5">
                <dt className="flex-1 text-[13px] font-bold">{t('payments:member.upgrade.then', 'Then each period')}</dt>
                <dd className="m-0">
                  <bdi dir="ltr" className="font-mono text-[13px] font-semibold" data-testid="member-upgrade-then">
                    {t('payments:member.change.price', '{price} / {every}', { price: money(told.then, told.currency), every: intervalWord(chosen) })}
                  </bdi>
                </dd>
              </div>
            </dl>
          )}
          <p className="flex items-start gap-2 rounded-[10px] bg-info-soft px-3 py-2.5 text-[12.5px] text-fg">
            <Info className="mt-0.5 size-[15px] shrink-0 text-info" aria-hidden="true" />
            <span>{t('payments:member.upgrade.note', 'What is due now is a period of its own, taken at the desk or by pay link. The member moves to the new plan once it is paid.')}</span>
          </p>
        </FormDialogBody>
        <FormDialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('payments:member.dismiss', 'Cancel')}
          </Button>
          <Button type="submit" aria-disabled={told === null} loading={pending} data-testid="member-sheet-upgrade-submit">
            {t('payments:member.upgrade.submit', 'Upgrade now')}
          </Button>
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}

export function deskWayWord(way: DeskWay): string {
  if (way === 'card') return t('payments:member.desk.card', 'Card terminal');
  if (way === 'cash') return t('payments:member.desk.cash', 'Cash');
  if (way === 'till-receipt') return t('payments:member.desk.till', 'Till receipt');
  return t('payments:member.desk.bank', 'Bank transfer');
}

function DeskSheet({ view, locale, run, pending, problem, onClose, period }: SheetProps & { period: PeriodView }): ReactNode {
  // Only what this business records.
  const ways = DESK_WAYS.filter((one) => view.deskWays.includes(one));
  const [way, setWay] = useState<DeskWay | null>(ways[0] ?? null);
  const [reference, setReference] = useState('');
  // Made when the sheet opens: a retry after a lost answer is the same payment, never a second one.
  const [key] = useState(newPaymentKey);
  const amount = formatMoney(period.amount, period.currency, locale);
  const hints: Record<DeskWay, string> = {
    card: t('payments:member.desk.cardHint', 'Your own card terminal'),
    cash: t('payments:member.desk.cashHint', 'Counted at the desk'),
    'bank-transfer': t('payments:member.desk.bankHint', 'Arrived in your account'),
    'till-receipt': t('payments:member.desk.tillHint', 'Paid at your own till: the receipt number is needed'),
  };
  const wanting = way === null || (way === 'till-receipt' && reference.trim() === '');
  return (
    <FormDialog open onOpenChange={(open) => (open ? undefined : onClose())} width={540}>
      <form
        className="flex min-h-0 flex-col"
        data-testid="member-sheet-desk"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (wanting) return;
          run({ id: view.membership.id, action: 'desk-payment', periodId: period.id, way, reference: reference.trim() === '' ? null : reference.trim(), key });
        }}
      >
        <FormDialogHeader
          title={t('payments:member.desk.title', 'Take a desk payment')}
          subtitle={
            <span>
              {planNameOf(view)} · {kindWord(period)} · <Fig>{spanOf(period, locale)}</Fig>
            </span>
          }
          closeLabel={t('payments:member.close', 'Close')}
        />
        <FormDialogBody className="flex flex-col gap-3.5">
          {problem === null ? null : <Alert tone="danger" role="alert" title={problem} />}
          <div className="flex items-baseline gap-2.5">
            <span className="text-[12.5px] text-fg-muted">{t('payments:member.desk.amount', 'Amount')}</span>
            <bdi dir="ltr" className="font-mono text-[20px] font-bold" data-testid="member-desk-amount">
              {amount}
            </bdi>
            <span className="text-[12.5px] text-fg-muted">{t('payments:member.desk.fixed', 'set by the plan')}</span>
          </div>
          <RadioGroup aria-label={t('payments:member.desk.way', 'Way')} value={way ?? ''} onValueChange={(value) => setWay(ways.find((one) => one === value) ?? null)} className="flex flex-col gap-2">
            {ways.map((one) => (
              <Radio key={one} value={one} label={deskWayWord(one)} description={hints[one]} data-testid={`member-desk-way-${one}`} />
            ))}
          </RadioGroup>
          <FormField label={way === 'till-receipt' ? t('payments:member.desk.receipt', 'Receipt number') : t('payments:member.desk.reference', 'Reference')} required={way === 'till-receipt'}>
            <Input value={reference} onChange={(event) => setReference(event.target.value)} maxLength={64} autoComplete="off" className="max-w-[240px] font-mono" data-testid="member-desk-reference" />
          </FormField>
        </FormDialogBody>
        <FormDialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('payments:member.dismiss', 'Cancel')}
          </Button>
          <Button type="submit" loading={pending} aria-disabled={wanting || pending} data-testid="member-sheet-desk-submit">
            {t('payments:member.desk.submit', 'Record {amount}', { amount })}
          </Button>
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}

function CancelNowSheet({ view, locale, run, pending, problem, onClose }: SheetProps): ReactNode {
  const m = view.membership;
  const running = view.unused === null ? null : (view.periods.find((period) => period.id === view.unused!.periodId) ?? null);
  const [step, setStep] = useState<1 | 2>(1);
  // Pre-filled with the unused part and ticked; editable, and it can be unticked.
  const [refund, setRefund] = useState(view.unused !== null);
  const [typed, setTyped] = useState(view.unused?.amount ?? '');
  const amount = typedAmount(typed);
  const most = running?.amount ?? view.unused?.amount ?? '0';
  const wrong = refund && (amount === null || !/^\d{1,12}(\.\d{1,4})?$/.test(amount) || moreThan(amount, most) || decimalsOf(amount) > Math.max(decimalsOf(most), 2));
  const money = (value: string): string => formatMoney(value, m.currency, locale, decimalsOf(most));
  const stepWord = (text: string): ReactNode => <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-subtle">{text}</span>;
  const title = t('payments:member.cancelNow.title', 'Cancel this membership now');
  return (
    <FormDialog open onOpenChange={(open) => (open ? undefined : onClose())} width={540}>
      {step === 1 ? (
        <form
          className="flex min-h-0 flex-col"
          data-testid="member-sheet-cancel-now"
          onSubmit={(event) => {
            event.preventDefault();
            if (!wrong) setStep(2);
          }}
        >
          <FormDialogHeader
            title={
              <>
                {stepWord(t('payments:member.step1', 'Step 1 of 2'))}
                {title}
              </>
            }
            closeLabel={t('payments:member.close', 'Close')}
          />
          <FormDialogBody className="flex flex-col gap-3.5">
            {problem === null ? null : <Alert tone="danger" role="alert" title={problem} />}
            <p className="text-[13.5px] font-bold">{t('payments:member.cancelNow.accessEnds', 'Access ends now.')}</p>
            {view.unused === null ? (
              <p className="text-[12.5px] text-fg-muted">{t('payments:member.cancelNow.nothingOnline', 'Nothing was paid online for the period running now, so nothing is refunded here.')}</p>
            ) : (
              <div className="flex flex-col gap-2.5 rounded-[12px] border border-border-strong px-3.5 py-3">
                <label className="flex items-center gap-2.5 text-[13px] font-bold" htmlFor="member-cancel-refund">
                  <Checkbox id="member-cancel-refund" checked={refund} onCheckedChange={(value) => setRefund(value === true)} data-testid="member-cancel-refund" />
                  {t('payments:member.cancelNow.refund', 'Refund the unused part')}
                </label>
                {refund ? (
                  <FormField
                    label={t('payments:member.cancelNow.amount', 'Amount')}
                    helper={running === null ? undefined : t('payments:member.cancelNow.of', 'of {amount} paid for this period', { amount: money(running.amount) })}
                    error={wrong ? t('payments:member.cancelNow.amountErr', 'Enter an amount above zero and no more than {amount}.', { amount: money(most) }) : undefined}
                    className="ps-7"
                  >
                    <InputGroup dir="ltr" mono inputMode="decimal" autoComplete="off" prefix={m.currency} value={typed} onChange={(event) => setTyped(event.target.value)} data-testid="member-cancel-amount" />
                  </FormField>
                ) : null}
              </div>
            )}
          </FormDialogBody>
          <FormDialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              {t('payments:member.cancelNow.keep', 'Keep the membership')}
            </Button>
            <Button type="submit" aria-disabled={wrong} data-testid="member-sheet-cancel-now-next">
              {t('payments:member.continue', 'Continue')}
            </Button>
          </FormDialogFooter>
        </form>
      ) : (
        <div className="flex min-h-0 flex-col" data-testid="member-sheet-cancel-now-confirm">
          <FormDialogHeader
            icon={<CircleX aria-hidden="true" />}
            tone="danger"
            hideClose
            className="border-b-0"
            title={
              <>
                {stepWord(t('payments:member.step2', 'Step 2 of 2'))}
                {refund && amount !== null
                  ? t('payments:member.cancelNow.questionRefund', 'End this membership now and refund {amount}?', { amount: money(amount) })
                  : t('payments:member.cancelNow.question', 'End this membership now? Nothing is refunded.')}
              </>
            }
            subtitle={t('payments:member.cantUndo', "This can't be undone.")}
            closeLabel={t('payments:member.close', 'Close')}
          />
          {problem === null ? null : (
            <div className="px-5 pb-3">
              <Alert tone="danger" role="alert" title={problem} />
            </div>
          )}
          <FormDialogFooter>
            <Button type="button" variant="secondary" disabled={pending} onClick={() => setStep(1)}>
              {t('payments:member.back', 'Back')}
            </Button>
            <Button type="button" variant="destructive" loading={pending} onClick={() => run({ id: m.id, action: 'cancel-now', refund: refund && amount !== null ? amount : null })} data-testid="member-sheet-cancel-now-submit">
              {t('payments:member.action.cancelNow', 'Cancel now')}
            </Button>
          </FormDialogFooter>
        </div>
      )}
    </FormDialog>
  );
}

function EndTrialSheet({ view, locale, run, pending, problem, onClose }: SheetProps): ReactNode {
  const earliest = dayInput(NOTICE_DAYS);
  const [day, setDay] = useState(earliest);
  const endsAt = endOfDay(day);
  const tooSoon = endsAt === null || day < earliest;
  return (
    <FormDialog open onOpenChange={(open) => (open ? undefined : onClose())} width={520}>
      <form
        className="flex min-h-0 flex-col"
        data-testid="member-sheet-end-trial"
        onSubmit={(event) => {
          event.preventDefault();
          if (!tooSoon) run({ id: view.membership.id, action: 'end-trial', endsAt: endsAt! });
        }}
      >
        <FormDialogHeader title={t('payments:member.endTrial.title', 'End this trial early')} closeLabel={t('payments:member.close', 'Close')} />
        <FormDialogBody className="flex flex-col gap-3.5">
          {problem === null ? null : <Alert tone="danger" role="alert" title={problem} />}
          <FormField label={t('payments:member.endTrial.on', 'Trial ends on')} helper={t('payments:member.endTrial.helper', 'At least 3 days from today.')} error={tooSoon ? t('payments:member.endTrial.tooSoon', 'Choose a day at least 3 days from today.') : undefined}>
            <DateInput value={day} min={earliest} onChange={(event) => setDay(event.target.value)} className="max-w-[220px]" data-testid="member-end-trial-day" />
          </FormField>
          <p className="flex items-start gap-2 rounded-[10px] bg-info-soft px-3 py-2.5 text-[12.5px] text-fg">
            <Mail className="mt-0.5 size-[15px] shrink-0 text-info" aria-hidden="true" />
            <span>{t('payments:member.endTrial.mail', 'The member gets an e-mail with a link to keep the membership.')}</span>
          </p>
        </FormDialogBody>
        <FormDialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('payments:member.dismiss', 'Cancel')}
          </Button>
          <Button type="submit" aria-disabled={tooSoon} loading={pending} data-testid="member-sheet-end-trial-submit">
            {endsAt === null ? t('payments:member.endTrial.submitPlain', 'End the trial') : t('payments:member.endTrial.submit', 'End the trial on {date}', { date: dayOf(endsAt, locale) })}
          </Button>
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}

/** The moment typed in, a day and a time on the reader's clock, as an ISO instant; null when it does not read. */
function momentOf(day: string, time: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  const h = /^(\d{2}):(\d{2})$/.exec(time);
  if (d === null || h === null) return null;
  const at = new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(h[1]), Number(h[2]), 0, 0);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

/** A cancellation that came by letter or e-mail: the moment it arrived (which sets the end), its type, and the end asked for. */
function RecordCancelSheet({ view, run, pending, problem, onClose }: SheetProps): ReactNode {
  const today = dayInput(0);
  const [day, setDay] = useState(today);
  const [time, setTime] = useState(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  });
  const [kind, setKind] = useState<'ordinary' | 'extraordinary'>('ordinary');
  const [reason, setReason] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const receivedAt = momentOf(day, time);
  const late = receivedAt !== null && Date.parse(receivedAt) > Date.now() + 60_000;
  const noReason = kind === 'extraordinary' && reason.trim() === '';
  const blocked = receivedAt === null || late || noReason;
  return (
    <FormDialog open onOpenChange={(open) => (open ? undefined : onClose())} width={560}>
      <form
        className="flex min-h-0 flex-col"
        data-testid="member-sheet-record-cancel"
        onSubmit={(event) => {
          event.preventDefault();
          if (!blocked) run({ id: view.membership.id, action: 'record-cancel', receivedAt: receivedAt!, kind, reason: kind === 'extraordinary' ? reason.trim() : null, endsOn: endsOn === '' ? null : endsOn });
        }}
      >
        <FormDialogHeader title={t('payments:member.letter.title', 'Record a cancellation by letter or e-mail')} closeLabel={t('payments:member.close', 'Close')} />
        <FormDialogBody className="flex flex-col gap-3.5">
          {problem === null ? null : <Alert tone="danger" role="alert" title={problem} />}
          <div className="flex flex-wrap gap-3">
            <FormField label={t('payments:member.letter.day', 'Arrived on')} required error={late ? t('payments:member.letter.late', 'It cannot have arrived later than now.') : undefined}>
              <DateInput value={day} max={today} onChange={(event) => setDay(event.target.value)} className="max-w-[200px]" data-testid="member-record-day" />
            </FormField>
            <FormField label={t('payments:member.letter.time', 'At')} required>
              <Input type="time" value={time} onChange={(event) => setTime(event.target.value)} className="max-w-[140px]" data-testid="member-record-time" />
            </FormField>
          </div>
          <RadioGroup aria-label={t('payments:member.letter.kind', 'Type of cancellation')} value={kind} onValueChange={(value) => setKind(value === 'extraordinary' ? 'extraordinary' : 'ordinary')} className="flex flex-col gap-2">
            <Radio value="ordinary" label={t('payments:member.letter.ordinary', 'Ordinary')} description={t('payments:member.letter.ordinaryHint', 'At the end of the period that ran when it arrived, or of the minimum term.')} data-testid="member-record-ordinary" />
            <Radio value="extraordinary" label={t('payments:member.letter.extraordinary', 'For a serious reason')} description={t('payments:member.letter.extraordinaryHint', 'The ordinary end is set at once; an owner decides the reason.')} data-testid="member-record-extraordinary" />
          </RadioGroup>
          {kind === 'extraordinary' ? (
            <FormField label={t('payments:member.letter.reason', 'The reason, as the member gave it')} required helper={t('payments:member.letter.reasonHelp', 'Only the owners read it. Never type an illness the member did not name.')} error={noReason ? t('payments:member.letter.reasonMissing', 'Say the reason.') : undefined}>
              <Textarea value={reason} maxLength={500} rows={3} onChange={(event) => setReason(event.target.value)} data-testid="member-record-reason" />
            </FormField>
          ) : null}
          <FormField label={t('payments:member.letter.endsOn', 'End asked for')} helper={t('payments:member.letter.endsOnHelp', 'Leave empty for the earliest possible.')}>
            <DateInput value={endsOn} onChange={(event) => setEndsOn(event.target.value)} className="max-w-[200px]" data-testid="member-record-ends" />
          </FormField>
          <p className="flex items-start gap-2 rounded-[10px] bg-info-soft px-3 py-2.5 text-[12.5px] text-fg">
            <Mail className="mt-0.5 size-[15px] shrink-0 text-info" aria-hidden="true" />
            <span>{t('payments:member.letter.mail', 'The member is mailed a receipt with the moment it arrived and when the membership ends.')}</span>
          </p>
        </FormDialogBody>
        <FormDialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('payments:member.dismiss', 'Cancel')}
          </Button>
          <Button type="submit" aria-disabled={blocked} loading={pending} data-testid="member-sheet-record-cancel-submit">
            {t('payments:member.letter.submit', 'Record the cancellation')}
          </Button>
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}

/** Which period to refund, when more than one was paid online; the Payment panel's refund then does the rest. */
function RefundPick({ periods, locale, onPick, onClose }: { periods: PeriodView[]; locale: string; onPick: (period: PeriodView) => void; onClose: () => void }): ReactNode {
  const [chosen, setChosen] = useState(periods[0]?.id ?? '');
  return (
    <FormDialog open onOpenChange={(open) => (open ? undefined : onClose())} width={520}>
      <form
        className="flex min-h-0 flex-col"
        data-testid="member-sheet-refund-pick"
        onSubmit={(event) => {
          event.preventDefault();
          const period = periods.find((one) => one.id === chosen);
          if (period !== undefined) onPick(period);
        }}
      >
        <FormDialogHeader title={t('payments:member.action.refund', 'Refund a period')} closeLabel={t('payments:member.close', 'Close')} />
        <FormDialogBody className="flex flex-col gap-3.5">
          <RadioGroup aria-label={t('payments:member.refund.which', 'Which period')} value={chosen} onValueChange={setChosen} className="flex flex-col gap-2">
            {periods.map((period) => (
              <Radio key={period.id} value={period.id} label={<bdi dir="ltr" className="font-mono">{period.kind === 'fee' ? oneDayOf(period.startsAt, locale) : spanOf(period, locale)}</bdi>} description={`${kindWord(period)} · ${formatMoney(period.amount, period.currency, locale)}`} />
            ))}
          </RadioGroup>
          <RefundEndsNote />
        </FormDialogBody>
        <FormDialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('payments:member.dismiss', 'Cancel')}
          </Button>
          <Button type="submit" data-testid="member-sheet-refund-pick-submit">
            {t('payments:member.continue', 'Continue')}
          </Button>
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}

/** Said in the refund dialog: a whole period refunded ends it, and takes back what it gave. */
function RefundEndsNote(): ReactNode {
  return (
    <p className="flex items-start gap-2 rounded-[10px] bg-warn-soft px-3 py-2.5 text-[12.5px] text-fg" data-testid="member-refund-ends">
      <TriangleAlert className="mt-0.5 size-[15px] shrink-0 text-warn" aria-hidden="true" />
      <span>{t('payments:member.refund.ends', 'Refund the whole period ends it: classes from it are taken back.')}</span>
    </p>
  );
}

// ─── The panel ──────────────────────────────────────────────────────────────

export interface MemberPanelProps {
  record: MemberRecord;
  view: MemberPanelView;
  /** Called after a change, so the record page reads the member's row again (the app's mirror of the status). */
  onChanged?: (() => void) | undefined;
}

interface ActionEntry {
  id: string;
  label: string;
  icon: LucideIcon;
  sheet: Sheet;
  danger?: boolean;
}

export default function MemberPanel({ record, view, onChanged }: MemberPanelProps): ReactNode {
  usePaymentsMessages();
  const locale = readerLocale();
  const toasts = useAppToasts();
  const queryClient = useQueryClient();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [refunding, setRefunding] = useState<PeriodView | null>(null);
  const m = view.membership;
  const chip = chipOf(m);
  // In the price's decimals: a typed "20" reads €20.00, as the period it comes from.
  const money = (amount: string): string => formatMoney(amount, m.currency, locale, Math.max(decimalsOf(amount), decimalsOf(m.priceAmount)));

  const due = view.periods.find((period) => period.state === 'due') ?? null;
  const refundable = view.periods.filter((period) => period.state === 'paid' && period.attemptId !== null);
  // A payment manager: someone the server gives an action only they may take, or a refund. They read the rehearsal line.
  const manager = view.actions.some((action) => !DESK_ACTIONS.includes(action)) || view.mayRefund;

  // An action moves more than the panel: the member's row, its periods' rows and the lists of both are read again.
  const refresh = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: memberPanelKey }),
      queryClient.invalidateQueries({ queryKey: ['data', record.connectionId] }),
      queryClient.invalidateQueries({ queryKey: ['widget-data'] }),
    ]);
    onChanged?.();
  };

  const act = useMutation({
    mutationFn: memberAction,
    onSuccess: async (answer, input) => {
      setSheet(null);
      setProblem(null);
      const reason = answer.owed?.reason ?? null;
      toasts.push({ variant: answer.refunded === false ? 'warning' : 'success', title: doneWord(input, answer), ...(reason === null ? {} : { description: t('payments:member.serviceSaid', 'The payment service said: “{reason}”', { reason }) }) });
      await refresh();
    },
    onError: (error, input) => setProblem(actionErrorText(error, input.action)),
  });

  const endedOwing = (sum: string): string => t('payments:member.cancelNow.doneOwed', 'The membership has ended. A refund of {amount} is owed to the member: the payment service did not pay it out.', { amount: money(sum) });

  const endedDisputed = (sum: string): string => t('payments:member.cancelNow.doneDisputed', 'The membership has ended. A refund of {amount} is owed, and the payment is disputed. Do not pay it another way: if the dispute is won, Adminium sends the money by itself.', { amount: money(sum) });

  function doneWord(input: MemberActionInput, answer: MemberActionAnswer): string {
    const refunded = answer.refunded;
    switch (input.action) {
      case 'pause':
        return m.paidThrough === null ? t('payments:member.pause.donePlain', 'The membership pauses at the end of its period.') : t('payments:member.pause.done', 'The membership pauses from {date}.', { date: dayOf(m.paidThrough, locale) });
      case 'resume':
        return chip === 'pausing' ? t('payments:member.undoPause.done', 'The pause is taken back.') : t('payments:member.resume.done', 'The membership is running again.');
      case 'cancel':
        return m.paidThrough === null ? t('payments:member.cancel.donePlain', 'The membership ends at the end of its period.') : t('payments:member.cancel.done', 'The membership ends {date}.', { date: dayOf(m.paidThrough, locale) });
      case 'undo-cancel':
        return t('payments:member.undoCancel.done', 'The cancel is taken back.');
      case 'change':
        return t('payments:member.change.done', 'The change to {plan} is booked.', { plan: otherPlanName(view, input.plan) });
      case 'upgrade':
        return t('payments:member.upgrade.done', 'The upgrade to {plan} is made. The member moves to it once what is due is paid.', { plan: otherPlanName(view, input.plan) });
      case 'desk-payment':
        return t('payments:member.desk.done', 'Recorded {amount} · Desk · {way}', { amount: due === null ? '' : money(due.amount), way: deskWayWord(input.way) });
      case 'cancel-now':
        if (answer.owed !== undefined) return endedOwing(answer.owed.amount);
        if (answer.disputed !== undefined) return endedDisputed(answer.disputed);
        // The member was first: what their withdrawal gives back, and nothing on top.
        if (answer.withdrew === true) {
          return answer.amount === undefined
            ? t('payments:member.cancelNow.doneWithdrew', 'The member withdrew at the same moment. Their withdrawal decides what goes back.')
            : t('payments:member.cancelNow.doneWithdrewRefund', 'The member withdrew at the same moment. Their withdrawal gives {amount} back, and nothing is added.', { amount: money(answer.amount) });
        }
        if (input.refund !== null && refunded === false) return t('payments:member.cancelNow.doneNothingLeft', 'The membership has ended. Nothing more was refunded: what was paid was given back already.');
        return input.refund === null ? t('payments:member.cancelNow.done', 'The membership has ended.') : t('payments:member.cancelNow.doneRefund', 'The membership has ended. {amount} is on its way back.', { amount: money(answer.amount ?? input.refund) });
      case 'move-price':
        return answer.offered === true ? t('payments:member.movePrice.offered', 'The new price is offered. It applies only once the member agrees.') : t('payments:member.movePrice.done', "The member moves to the plan's new price.");
      case 'record-cancel':
        // Its end had passed while the letter waited: ended now, and the days since paid for given back.
        if (answer.owed !== undefined) return endedOwing(answer.owed.amount);
        if (answer.disputed !== undefined) return endedDisputed(answer.disputed);
        if (answer.request === true) return t('payments:member.letter.doneSerious', 'Recorded. The ordinary end is set, and an owner decides the serious reason.');
        return answer.endsAt == null ? t('payments:member.letter.donePlain', 'The cancellation is recorded.') : t('payments:member.letter.done', 'The cancellation is recorded: the membership ends {date}.', { date: dayOf(answer.endsAt, locale) });
      case 'end-trial':
        return t('payments:member.endTrial.done', 'The trial ends {date}.', { date: dayOf(input.endsAt, locale) });
    }
  }

  const has = (action: StaffAction): boolean => view.actions.includes(action);
  const entries = useMemo(() => {
    const front: ActionEntry[] = [];
    const extra: ActionEntry[] = [];
    if (has('pause')) front.push({ id: 'pause', label: t('payments:member.action.pause', 'Pause'), icon: CirclePause, sheet: 'pause' });
    if (has('resume')) front.push(chip === 'pausing' ? { id: 'resume', label: t('payments:member.action.undoPause', 'Undo the pause'), icon: Undo2, sheet: 'undoPause' } : { id: 'resume', label: t('payments:member.action.resume', 'Resume'), icon: Play, sheet: 'resume' });
    if (has('cancel')) front.push({ id: 'cancel', label: t('payments:member.action.cancel', 'Cancel at the end of the period'), icon: CalendarX, sheet: 'cancel' });
    if (has('undo-cancel')) front.push({ id: 'undo-cancel', label: t('payments:member.action.undoCancel', 'Undo the cancel'), icon: Undo2, sheet: 'undoCancel' });
    // Only with a plan to move to.
    if (has('change') && view.plans.length > 0) front.push({ id: 'change', label: t('payments:member.action.change', 'Change plan at renewal'), icon: Repeat, sheet: 'change' });
    // Only with a Due period: there is nothing to take before one.
    if (has('desk-payment') && due !== null) front.push({ id: 'desk-payment', label: t('payments:member.action.desk', 'Take a desk payment'), icon: Banknote, sheet: 'desk' });
    // Only with a dearer plan of the same period to go to.
    if (has('upgrade') && dearerPlans(view).length > 0) extra.push({ id: 'upgrade', label: t('payments:member.action.upgrade', 'Upgrade now'), icon: CircleArrowUp, sheet: 'upgrade' });
    if (has('cancel-now')) extra.push({ id: 'cancel-now', label: t('payments:member.action.cancelNow', 'Cancel now'), icon: CircleX, sheet: 'cancelNow', danger: true });
    if (has('move-price')) extra.push({ id: 'move-price', label: t('payments:member.action.movePrice', "Move to the plan's new price"), icon: Tag, sheet: 'movePrice' });
    if (has('end-trial')) extra.push({ id: 'end-trial', label: t('payments:member.action.endTrial', 'End this trial early'), icon: Hourglass, sheet: 'endTrial' });
    if (has('record-cancel')) extra.push({ id: 'record-cancel', label: t('payments:member.action.recordCancel', 'Record a cancellation by letter or e-mail'), icon: FileText, sheet: 'recordCancel' });
    if (view.mayRefund && refundable.length > 0) extra.push({ id: 'refund', label: t('payments:member.action.refund', 'Refund a period'), icon: RotateCcw, sheet: 'refundPick' });
    return { buttons: front.slice(0, 3), more: [...front.slice(3), ...extra] };
    // The words follow the reader's language; the rest is the server's view.
  }, [view, chip, due, refundable.length]);

  const open = (next: Sheet): void => {
    setProblem(null);
    if (next === 'refundPick' && refundable.length === 1) {
      setRefunding(refundable[0]!);
      return;
    }
    setSheet(next);
  };
  const close = (): void => {
    if (act.isPending) return;
    setSheet(null);
    setProblem(null);
  };
  const run = (input: MemberActionInput): void => act.mutate(input);
  const sheetProps: SheetProps = { view, locale, run, pending: act.isPending, problem, onClose: close };
  const lines = headLines(view, locale);

  return (
    <div className="flex flex-col gap-3.5" data-testid="member-panel">
      <section className="flex flex-col gap-3.5 overflow-hidden rounded-[14px] border border-border bg-surface p-5 shadow-sm" aria-label={t('payments:member.label', 'Membership')}>
        {m.mode === 'test' ? (
          <div role="note" className="-mx-5 -mt-5 flex items-center gap-2 bg-warn-soft px-5 py-2 text-[12.5px] font-bold text-fg" data-testid="member-test-band">
            <FlaskConical className="size-3.5 text-warn" aria-hidden="true" />
            {t('payments:member.testBand', 'Test membership — sample data only')}
          </div>
        ) : null}
        <div className="flex flex-wrap items-baseline gap-2.5">
          <span className="text-[17px] font-extrabold tracking-[-.01em]" data-testid="member-plan">
            {planNameOf(view)}
          </span>
          <Badge tone={CHIP_TONES[chip]} role="status" data-testid="member-chip">
            {chipWord(chip)}
          </Badge>
          <span className="ms-auto text-[12.5px] text-fg-muted">{t('payments:member.record', 'Adminium’s record')}</span>
        </div>
        {m.signupOpen ? (
          <Notice tone="info" icon={Clock} testId="member-notice-signup">
            {m.signupExpiresAt === null
              ? t('payments:member.notice.signup', 'A sign-up page is open. Nothing is charged until the member finishes it.')
              : t('payments:member.notice.signupUntil', 'A sign-up page is open until {date}. Nothing is charged until the member finishes it.', { date: dayTimeOf(m.signupExpiresAt, locale) })}
          </Notice>
        ) : null}
        {m.needsLook ? (
          <Notice tone={['binding', 'discounted', 'foreign'].includes(m.needsLookReason ?? '') ? 'danger' : 'warn'} icon={CircleAlert} testId="member-notice-look">
            {lookWord(m.needsLookReason)}
          </Notice>
        ) : null}
        {(view.requests ?? []).some((one) => one.state === 'open') ? (
          <Notice tone="warn" icon={CircleAlert} testId="member-notice-request">
            {t('payments:member.notice.request', 'A cancellation for a serious reason waits for an owner’s decision under Payments → Memberships. The ordinary end stands meanwhile.')}
          </Notice>
        ) : null}
        {lines.length === 0 ? null : (
          <div className="flex flex-col gap-1.5" data-testid="member-head">
            {lines.map((line) => (
              <Line key={line.id} icon={line.icon}>
                {line.text}
              </Line>
            ))}
          </div>
        )}
        {entries.buttons.length === 0 && entries.more.length === 0 ? null : (
          <div className="flex flex-wrap gap-2" data-testid="member-actions">
            {entries.buttons.map((entry) => (
              <Button key={entry.id} size="sm" variant="secondary" iconLeft={<entry.icon aria-hidden="true" />} onClick={() => open(entry.sheet)} data-testid={`member-action-${entry.id}`}>
                {entry.label}
              </Button>
            ))}
            {entries.more.length === 0 ? null : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="secondary" iconLeft={<EllipsisVertical aria-hidden="true" />} data-testid="member-more">
                    {t('payments:member.more', 'More')}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-[240px]">
                  {entries.more.map((entry) => (
                    <DropdownMenuItem key={entry.id} icon={<entry.icon className="size-[15px]" />} destructive={entry.danger === true} onSelect={() => open(entry.sheet)} data-testid={`member-action-${entry.id}`}>
                      {entry.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )}
        <div className="flex flex-col gap-2">
          <h3 className="text-[12.5px] font-bold">{t('payments:member.periods', 'Periods')}</h3>
          {view.periods.length === 0 ? (
            <p className="text-[12.5px] text-fg-muted">{t('payments:member.noPeriods', 'No periods yet.')}</p>
          ) : (
            <ul aria-label={t('payments:member.periodsLabel', 'Periods of this membership')} className="m-0 list-none rounded-[10px] border border-border p-0">
              {view.periods.map((period, index) => (
                <PeriodRow key={period.id} period={period} membership={m} locale={locale} first={index === 0} />
              ))}
            </ul>
          )}
        </div>
      </section>

      {view.rehearse.length > 0 ? (
        <MemberTestPanel view={view} onDone={refresh} />
      ) : m.mode === 'live' && manager ? (
        <p className="flex items-center gap-2.5 rounded-[12px] border border-dashed border-border-strong px-4 py-3 text-[12.5px] text-fg-muted" data-testid="member-rehearse-live">
          <FlaskConical className="size-4 shrink-0 text-warn" aria-hidden="true" />
          {t('payments:member.rehearse.live', 'Rehearsal needs test mode. Your live members are never touched.')}
        </p>
      ) : null}

      {sheet === 'pause' ? (
        <SimpleSheet
          testId="member-sheet-pause"
          title={t('payments:member.pause.title', 'Pause this membership')}
          body={
            m.paidThrough === null
              ? t('payments:member.pause.bodyPlain', 'Nothing is charged from the end of the paid period until you resume. Resuming starts a new paid period that day.')
              : t('payments:member.pause.body', 'The member keeps access until {last}. From {from} nothing is charged until you resume. Resuming starts a new paid period that day.', { last: lastDayOf(m.paidThrough, locale), from: dayOf(m.paidThrough, locale) })
          }
          note={t('payments:member.pause.note', 'The pause starts at the end of the period the member has paid for. The member gets an e-mail.')}
          submit={m.paidThrough === null ? t('payments:member.action.pause', 'Pause') : t('payments:member.pause.submit', 'Pause from {date}', { date: dayOf(m.paidThrough, locale) })}
          onSubmit={() => run({ id: m.id, action: 'pause' })}
          pending={act.isPending}
          problem={problem}
          onClose={close}
        />
      ) : null}
      {sheet === 'resume' ? (
        <SimpleSheet
          testId="member-sheet-resume"
          title={t('payments:member.resume.title', 'Resume this membership')}
          body={t('payments:member.resume.body', 'A new paid period starts today. The member gets an e-mail.')}
          submit={t('payments:member.action.resume', 'Resume')}
          onSubmit={() => run({ id: m.id, action: 'resume' })}
          pending={act.isPending}
          problem={problem}
          onClose={close}
        />
      ) : null}
      {sheet === 'undoPause' ? (
        <SimpleSheet
          testId="member-sheet-undo-pause"
          title={t('payments:member.action.undoPause', 'Undo the pause')}
          body={t('payments:member.undoPause.body', 'The pause booked from {date} is taken back. The membership renews as before.', { date: m.pauseFrom === null ? '' : dayOf(m.pauseFrom, locale) })}
          submit={t('payments:member.action.undoPause', 'Undo the pause')}
          onSubmit={() => run({ id: m.id, action: 'resume' })}
          pending={act.isPending}
          problem={problem}
          onClose={close}
        />
      ) : null}
      {sheet === 'cancel' ? (
        <SimpleSheet
          testId="member-sheet-cancel"
          title={t('payments:member.action.cancel', 'Cancel at the end of the period')}
          body={
            m.paidThrough === null
              ? t('payments:member.cancel.bodyPlain', 'The membership ends at the end of the period the member has paid for. The member gets an e-mail.')
              : t('payments:member.cancel.body', 'The membership ends {date}. The member keeps access until {last} and gets an e-mail.', { date: dayOf(m.paidThrough, locale), last: lastDayOf(m.paidThrough, locale) })
          }
          submit={t('payments:member.cancel.submit', 'Cancel at the end')}
          onSubmit={() => run({ id: m.id, action: 'cancel' })}
          pending={act.isPending}
          problem={problem}
          onClose={close}
        />
      ) : null}
      {sheet === 'undoCancel' ? (
        <SimpleSheet
          testId="member-sheet-undo-cancel"
          title={t('payments:member.action.undoCancel', 'Undo the cancel')}
          body={m.renewsOn === null ? t('payments:member.undoCancel.bodyPlain', 'The membership renews as before.') : t('payments:member.undoCancel.body', 'The membership renews {date} as before.', { date: dayOf(m.renewsOn, locale) })}
          submit={t('payments:member.action.undoCancel', 'Undo the cancel')}
          onSubmit={() => run({ id: m.id, action: 'undo-cancel' })}
          pending={act.isPending}
          problem={problem}
          onClose={close}
        />
      ) : null}
      {sheet === 'movePrice' ? (
        <SimpleSheet
          testId="member-sheet-move-price"
          title={t('payments:member.action.movePrice', "Move to the plan's new price")}
          body={
            view.priceConsent === true
              ? t('payments:member.movePrice.bodyConsent', "A dearer price is offered: it starts at the member's first renewal at least 30 days after today's e-mail, and only once they agree. A cheaper one needs no yes.")
              : t('payments:member.movePrice.body', "The new price starts at the member's first renewal at least 30 days after today's e-mail.")
          }
          note={
            view.priceConsent === true
              ? t('payments:member.movePrice.noteConsent', 'The member gets an e-mail today and agrees signed in. Whoever never agrees keeps their price.')
              : t('payments:member.movePrice.note', 'The member gets an e-mail today with a link to cancel. On PayPal they approve it at PayPal; until they do they keep their price.')
          }
          submit={t('payments:member.movePrice.submit', 'Move to the new price')}
          onSubmit={() => run({ id: m.id, action: 'move-price' })}
          pending={act.isPending}
          problem={problem}
          onClose={close}
        />
      ) : null}
      {sheet === 'change' ? <ChangeSheet {...sheetProps} /> : null}
      {sheet === 'upgrade' ? <UpgradeSheet {...sheetProps} /> : null}
      {sheet === 'desk' && due !== null ? <DeskSheet {...sheetProps} period={due} /> : null}
      {sheet === 'cancelNow' ? <CancelNowSheet {...sheetProps} /> : null}
      {sheet === 'endTrial' ? <EndTrialSheet {...sheetProps} /> : null}
      {sheet === 'recordCancel' ? <RecordCancelSheet {...sheetProps} /> : null}
      {sheet === 'refundPick' ? (
        <RefundPick
          periods={refundable}
          locale={locale}
          onClose={close}
          onPick={(period) => {
            setSheet(null);
            setRefunding(period);
          }}
        />
      ) : null}
      {refunding === null || refunding.attemptId === null ? null : (
        <RefundDialog
          open
          onOpenChange={(next) => (next ? undefined : setRefunding(null))}
          attemptId={refunding.attemptId}
          number={`${kindWord(refunding)} · ${refunding.kind === 'fee' ? oneDayOf(refunding.startsAt, locale) : spanOf(refunding, locale)}`}
          notice={<RefundEndsNote />}
          onRequested={(refund) => {
            const amount = formatMoney(refund.amount, refund.currency, locale);
            if (refund.state === 'failed') toasts.push({ variant: 'error', title: t('payments:panel.toast.refundFailed', 'The refund of {amount} failed: {reason}', { amount, reason: whyRefundFailed(refund) }) });
            else toasts.push({ variant: 'success', title: t('payments:panel.toast.refundRequested', 'Refund of {amount} requested.', { amount }) });
            void refresh();
          }}
        />
      )}
    </div>
  );
}
