// SPDX-License-Identifier: MIT
/**
 * Admin → Payments → Memberships → cancellations for a serious reason.
 *
 * One line per request a member sent on the cancel page, or staff recorded
 * from a letter or an e-mail: when it arrived, how, the end asked and the
 * ordinary end set meanwhile. A serious reason is often a medical one, so
 * only an owner (Super Admin) reads it and decides: accept it (end now, the
 * unused part refunded as pre-filled, or on the day the member asked) or
 * refuse it, saying why. The member is mailed the decision either way.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Lock } from 'lucide-react';
import { Alert, Badge, Button, Card, CardHeader, Checkbox, FormDialog, FormDialogBody, FormDialogFooter, FormDialogHeader, FormField, Input, Skeleton, Textarea } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { hrefForRecord } from '../../app/links.js';
import { slugForTable, type BootstrapData } from '../../app/bootstrap.js';
import { t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import type { CancelRequestView } from '../../payments-panel/memberPanelApi.js';
import { dayOf, dayTimeOf } from '../../payments-panel/memberText.js';
import { formatMoney, moreThan, typedAmount } from '../../payments-panel/paymentText.js';
import { decideRequest, MEMBERSHIPS_QUERY_KEY, requestsQuery, type MemberTable, type RequestDecision } from './membershipsApi.js';
import { locale } from './paymentsWords.js';

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : t('studio:payments.memberships.requests.failed', 'That did not work. Try again.');
}

type Deciding = { request: CancelRequestView; mode: 'now' | 'asked' | 'refuse' };

/** Whether the day asked is still ahead and before the ordinary end: accepting "on the day asked" changes something. */
function askedAhead(request: CancelRequestView): boolean {
  if (request.wishedOn === null) return false;
  const wished = Date.parse(request.wishedOn);
  return wished > Date.now() && (request.fallbackAt === null || wished < Date.parse(request.fallbackAt));
}

function DecideDialog({ deciding, onClose }: { deciding: Deciding; onClose: () => void }): ReactNode {
  const client = useQueryClient();
  const toasts = useAppToasts();
  const { request, mode } = deciding;
  const offered = mode === 'now' ? request.unused : mode === 'asked' ? request.unusedAsked : null;
  const [refunding, setRefunding] = useState(offered !== null);
  const [amount, setAmount] = useState(offered ?? '');
  const [note, setNote] = useState('');
  const typed = typedAmount(amount);
  const wrongAmount = refunding && (typed === null || typed === '0' || (offered !== null && moreThan(typed, offered)));
  const blocked = mode === 'refuse' ? note.trim() === '' : wrongAmount;
  const decide = useMutation({
    mutationFn: (input: RequestDecision) => decideRequest(input),
    onSuccess: async (answer) => {
      toasts.push({
        variant: answer.refunded === false ? 'warning' : 'success',
        title:
          mode === 'refuse'
            ? t('studio:payments.memberships.requests.refusedDone', 'Refused. The member is mailed why, and the ordinary end stands.')
            : answer.owed !== undefined
              ? t('studio:payments.memberships.requests.acceptedOwed', 'Accepted. A refund of {amount} is owed to the member: the payment service did not pay it out.', { amount: money(answer.owed.amount) })
              : answer.disputed !== undefined
                ? t('studio:payments.memberships.requests.acceptedDisputed', 'Accepted. A refund of {amount} is owed, and the payment is disputed. Do not pay it another way: if the dispute is won, Adminium sends the money by itself.', { amount: money(answer.disputed) })
              : answer.refunded === false
                ? t('studio:payments.memberships.requests.acceptedNothingLeft', 'Accepted. Nothing more was refunded: what was paid was given back already.')
                : answer.amount !== undefined
                  ? t('studio:payments.memberships.requests.acceptedRefund', 'Accepted. {amount} is on its way back, and the member is mailed the decision.', { amount: money(answer.amount) })
                  : t('studio:payments.memberships.requests.acceptedDone', 'Accepted. The member is mailed the decision.'),
        ...(answer.owed?.reason == null ? {} : { description: t('studio:payments.activity.flag.serviceSaid', 'The payment service said: “{reason}”', { reason: answer.owed.reason }) }),
      });
      await client.invalidateQueries({ queryKey: MEMBERSHIPS_QUERY_KEY });
      onClose();
    },
  });
  const money = (sum: string): string => formatMoney(sum, request.currency ?? 'EUR', locale());
  const title =
    mode === 'refuse'
      ? t('studio:payments.memberships.requests.refuseTitle', 'Refuse the serious reason')
      : mode === 'now'
        ? t('studio:payments.memberships.requests.nowTitle', 'Accept and end it now')
        : t('studio:payments.memberships.requests.askedTitle', 'Accept and end it on {date}', { date: request.wishedOn === null ? '' : dayOf(request.wishedOn, locale()) });
  return (
    <FormDialog open onOpenChange={(open) => (open || decide.isPending ? undefined : onClose())} width={520}>
      <form
        className="flex min-h-0 flex-col"
        data-testid="memberships-decide"
        onSubmit={(event) => {
          event.preventDefault();
          if (blocked) return;
          if (mode === 'refuse') decide.mutate({ id: request.id, decision: 'refuse', note: note.trim() });
          else decide.mutate({ id: request.id, decision: 'accept', end: mode, refund: refunding ? typed : null });
        }}
      >
        <FormDialogHeader title={title} closeLabel={t('studio:payments.memberships.close', 'Close')} />
        <FormDialogBody className="flex flex-col gap-3.5">
          {decide.isError ? <Alert tone="danger" role="alert" title={errorText(decide.error)} /> : null}
          {mode === 'refuse' ? (
            <FormField label={t('studio:payments.memberships.requests.why', 'Why the reason is not accepted')} required helper={t('studio:payments.memberships.requests.whyHelp', 'The member reads this in the decision mail.')}>
              <Textarea value={note} maxLength={1000} rows={4} onChange={(event) => setNote(event.target.value)} data-testid="memberships-decide-note" />
            </FormField>
          ) : offered === null ? (
            <p className="text-[12.5px] text-fg-muted">{t('studio:payments.memberships.requests.noRefund', 'Nothing was paid online for that period, so nothing is refunded here.')}</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              <label className="flex items-center gap-2.5 text-[13px] font-bold" htmlFor="memberships-decide-refund">
                <Checkbox id="memberships-decide-refund" checked={refunding} onCheckedChange={(next) => setRefunding(next === true)} data-testid="memberships-decide-refund" />
                {t('studio:payments.memberships.requests.refund', 'Refund the unused part')}
              </label>
              {refunding ? (
                <FormField
                  label={t('studio:payments.memberships.requests.amount', 'Amount')}
                  helper={t('studio:payments.memberships.requests.amountOf', 'At most {amount}', { amount: money(offered) })}
                  error={wrongAmount ? t('studio:payments.memberships.requests.amountErr', 'Enter an amount above zero and no more than {amount}.', { amount: money(offered) }) : undefined}
                >
                  <Input value={amount} inputMode="decimal" onChange={(event) => setAmount(event.target.value)} className="max-w-[180px]" data-testid="memberships-decide-amount" />
                </FormField>
              ) : null}
            </div>
          )}
          <p className="text-[12.5px] text-fg-muted">{t('studio:payments.memberships.requests.mailed', 'The member is mailed your decision.')}</p>
        </FormDialogBody>
        <FormDialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('studio:payments.memberships.requests.back', 'Back')}
          </Button>
          <Button type="submit" variant={mode === 'refuse' ? 'secondary' : 'primary'} aria-disabled={blocked} loading={decide.isPending} data-testid="memberships-decide-submit">
            {mode === 'refuse' ? t('studio:payments.memberships.requests.refuse', 'Refuse') : t('studio:payments.memberships.requests.accept', 'Accept')}
          </Button>
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}

function stateWord(request: CancelRequestView): string {
  if (request.state === 'accepted') return t('studio:payments.memberships.requests.accepted', 'Accepted');
  if (request.state === 'refused') return t('studio:payments.memberships.requests.refused', 'Refused');
  return t('studio:payments.memberships.requests.open', 'Waiting');
}

function RequestRow({ request, mayDecide, href, onDecide }: { request: CancelRequestView; mayDecide: boolean; href: string | null; onDecide: (mode: Deciding['mode']) => void }): ReactNode {
  const at = locale();
  return (
    <li className="flex flex-wrap items-start gap-3.5 border-t border-border px-[var(--card-pad,20px)] py-3 first:border-t-0" data-testid={`memberships-request-${request.id}`}>
      <div className="flex min-w-[260px] flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <bdi dir="ltr" className="font-mono text-[13px] font-bold">
            {request.memberKey ?? request.membershipId}
          </bdi>
          <Badge tone={request.state === 'open' ? 'warn' : request.state === 'accepted' ? 'pos' : 'neutral'}>{stateWord(request)}</Badge>
          {request.planKey === null ? null : <span className="text-[12.5px] text-fg-muted">{request.planKey}</span>}
        </div>
        <span className="text-[12.5px] text-fg">
          {request.source === 'form'
            ? t('studio:payments.memberships.requests.fromForm', 'On the cancel page, {date}', { date: dayTimeOf(request.receivedAt, at) })
            : t('studio:payments.memberships.requests.fromLetter', 'By letter or e-mail, arrived {date}', { date: dayTimeOf(request.receivedAt, at) })}
        </span>
        <span className="text-[12.5px] text-fg-muted">
          {request.wishedOn === null
            ? t('studio:payments.memberships.requests.askedEarliest', 'Asked to end as early as possible.')
            : t('studio:payments.memberships.requests.askedOn', 'Asked to end on {date}.', { date: dayOf(request.wishedOn, at) })}{' '}
          {request.fallbackAt === null ? null : t('studio:payments.memberships.requests.fallback', 'The ordinary end is set for {date}.', { date: dayOf(request.fallbackAt, at) })}
        </span>
        {request.reasonHidden ? (
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-fg-muted" data-testid={`memberships-request-hidden-${request.id}`}>
            <Lock className="size-3.5" aria-hidden="true" />
            {t('studio:payments.memberships.requests.hidden', 'Only an owner reads the reason and decides.')}
          </span>
        ) : request.reason === null ? null : (
          <blockquote className="m-0 rounded-[10px] bg-surface-2 px-3 py-2 text-[13px] text-fg" data-testid={`memberships-request-reason-${request.id}`}>
            {request.reason}
          </blockquote>
        )}
        {request.state === 'refused' && request.note !== null ? <span className="text-[12.5px] text-fg">{t('studio:payments.memberships.requests.why', 'Why the reason is not accepted')}: {request.note}</span> : null}
        {request.state === 'accepted' && request.endsAt !== null ? <span className="text-[12.5px] text-fg">{t('studio:payments.memberships.requests.endsAt', 'Ends {date}.', { date: dayOf(request.endsAt, at) })}</span> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {mayDecide && request.state === 'open' ? (
          <>
            <Button size="sm" onClick={() => onDecide('now')} data-testid={`memberships-request-now-${request.id}`}>
              {t('studio:payments.memberships.requests.acceptNow', 'Accept: end now')}
            </Button>
            {askedAhead(request) ? (
              <Button size="sm" variant="secondary" onClick={() => onDecide('asked')} data-testid={`memberships-request-asked-${request.id}`}>
                {t('studio:payments.memberships.requests.acceptAsked', 'Accept: end on {date}', { date: dayOf(request.wishedOn!, at) })}
              </Button>
            ) : null}
            <Button size="sm" variant="secondary" onClick={() => onDecide('refuse')} data-testid={`memberships-request-refuse-${request.id}`}>
              {t('studio:payments.memberships.requests.refuse', 'Refuse')}
            </Button>
          </>
        ) : null}
        {href === null ? null : (
          <Button asChild size="sm" variant="ghost">
            <a href={href}>
              {t('studio:payments.memberships.openMember', 'Open member')}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </a>
          </Button>
        )}
      </div>
    </li>
  );
}

export function MembershipRequests({ table, appName, bootstrap, onBack }: { table: MemberTable; appName: string; bootstrap: BootstrapData | undefined; onBack: () => void }): ReactNode {
  const [decided, setDecided] = useState(false);
  const [deciding, setDeciding] = useState<Deciding | null>(null);
  const list = useQuery(requestsQuery(table.settings.id, decided));
  const slug = bootstrap === undefined ? null : slugForTable(bootstrap, table.settings.connectionId, table.settings.membersTable);
  const titleId = `memberships-requests-${table.settings.id}`;
  return (
    <Card padded={false} aria-labelledby={titleId} data-testid="memberships-requests">
      <CardHeader className="flex flex-wrap items-center gap-2.5">
        <h2 id={titleId} className="text-[14.5px] font-bold">
          {t('studio:payments.memberships.requests.title', 'Cancellations for a serious reason · {app}', { app: appName })}
        </h2>
        <Button size="sm" variant="ghost" onClick={() => setDecided(!decided)} data-testid="memberships-requests-toggle">
          {decided ? t('studio:payments.memberships.requests.showOpen', 'Show the waiting ones') : t('studio:payments.memberships.requests.showDecided', 'Show the decided ones')}
        </Button>
        <Button size="sm" variant="link" className="ms-auto" iconLeft={<ArrowLeft aria-hidden="true" />} onClick={onBack} data-testid="memberships-requests-back">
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
      ) : list.data.requests.length === 0 ? (
        <p className="px-[var(--card-pad,20px)] py-6 text-[13px] text-fg-muted">{decided ? t('studio:payments.memberships.requests.noneDecided', 'None decided yet.') : t('studio:payments.memberships.requests.none', 'Nothing waits for a decision.')}</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {list.data.requests.map((request) => (
            <RequestRow
              key={request.id}
              request={request}
              mayDecide={list.data.mayDecide}
              href={slug === null || request.memberKey === null ? null : hrefForRecord(slug, request.memberKey)}
              onDecide={(mode) => setDeciding({ request, mode })}
            />
          ))}
        </ul>
      )}
      {deciding === null ? null : <DecideDialog deciding={deciding} onClose={() => setDeciding(null)} />}
    </Card>
  );
}
