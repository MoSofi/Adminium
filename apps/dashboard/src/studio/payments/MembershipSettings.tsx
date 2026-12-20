// SPDX-License-Identifier: MIT
/**
 * The admin's settings for one member table: what members may do, the ways
 * to renew, and what happens when a renewal fails.
 *
 * "When a renewal fails" is three radios with none ticked until the admin
 * chooses (no preset). "Until the payment service gives up" with pay link on
 * asks the pay-link members' grace, required, and Save waits for it. A grace
 * runs 1 to 30 days; a number past that says so under its field. Credits in a
 * free trial are offered only where the app gives them: elsewhere the switch
 * stays off with the reason under it. Someone
 * who may not manage payments reads the values as plain text with one line
 * naming who can change them: no switch, no greyed control.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import { Info, Lock } from 'lucide-react';
import { Alert, Button, Checkbox, Input, Radio, RadioGroup, Switch } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import type { MembershipWay } from '../../payments-panel/memberPanelApi.js';
import { MEMBERSHIPS_QUERY_KEY, saveMembershipSettings, type FailedRule, type MembershipSettingsChange, type MembershipSettingsView } from './membershipsApi.js';

/** The days a grace may run: the provider's own retries stop at 30 (`PROVIDER_RULE_CAP_MS`). */
export const GRACE_MAX = 30;
const RENEW_MAX = 60;

export function ruleWord(rule: FailedRule): string {
  if (rule === 'lock') return t('studio:payments.memberships.rule.lock', 'Lock at once');
  if (rule === 'grace') return t('studio:payments.memberships.rule.grace', 'Give a grace period');
  return t('studio:payments.memberships.rule.provider', 'Until Stripe or PayPal gives up');
}

function ruleHint(rule: FailedRule): string {
  if (rule === 'lock') return t('studio:payments.memberships.rule.lockHint', 'The member loses access the moment a renewal fails.');
  if (rule === 'grace') return t('studio:payments.memberships.rule.graceHint', 'The member keeps access for the days you set while Stripe or PayPal tries again.');
  return t('studio:payments.memberships.rule.providerHint', 'The member keeps access while the provider retries, for at most 30 days.');
}

export function waysWord(ways: readonly MembershipWay[]): string {
  const words: string[] = [];
  if (ways.includes('provider')) words.push(t('studio:payments.memberships.way.provider', 'Automatically'));
  if (ways.includes('link')) words.push(t('studio:payments.memberships.way.link', 'Pay link'));
  if (ways.includes('trial')) words.push(t('studio:payments.memberships.way.trial', 'Trial without a card'));
  return words.join(' · ');
}

/** Whole days typed by a person, or null when it is not one in range. */
function daysOf(text: string, max: number): number | null {
  const plain = text.trim();
  if (!/^\d{1,3}$/.test(plain)) return null;
  const n = Number(plain);
  return n >= 1 && n <= max ? n : null;
}

interface Draft {
  upgradesAtOnce: boolean;
  trialsOn: boolean;
  trialsNeedCard: boolean;
  trialCredits: boolean;
  failedRule: FailedRule | null;
  graceDays: string;
  linkGraceDays: string;
  renewDaysBefore: string;
  ways: MembershipWay[];
  ukRules: 'auto' | 'on' | 'off';
  priceConsent: 'auto' | 'on' | 'off';
  usNotices: 'auto' | 'on' | 'off';
}

const draftOf = (settings: MembershipSettingsView): Draft => ({
  upgradesAtOnce: settings.upgradesAtOnce,
  trialsOn: settings.trialsOn,
  trialsNeedCard: settings.trialsNeedCard,
  trialCredits: settings.trialCredits,
  failedRule: settings.failedRule,
  graceDays: settings.graceDays === null ? '' : String(settings.graceDays),
  linkGraceDays: settings.linkGraceDays === null ? '' : String(settings.linkGraceDays),
  renewDaysBefore: settings.renewDaysBefore === null ? '' : String(settings.renewDaysBefore),
  ways: settings.ways,
  ukRules: settings.ukRules ?? 'auto',
  priceConsent: settings.priceConsent ?? 'auto',
  usNotices: settings.usNotices ?? 'auto',
});

export interface DraftCheck {
  change: MembershipSettingsChange;
  /** What keeps Save waiting, if anything. */
  missing: 'grace' | 'linkGrace' | 'renew' | 'ways' | null;
}

/** The change a draft makes to the saved settings, and whether it may be saved. */
export function checkDraft(settings: MembershipSettingsView, draft: Draft): DraftCheck {
  const change: MembershipSettingsChange = {};
  const link = draft.ways.includes('link');
  let missing: DraftCheck['missing'] = null;
  for (const key of ['upgradesAtOnce', 'trialsOn', 'trialsNeedCard', 'trialCredits'] as const) if (draft[key] !== settings[key]) change[key] = draft[key];
  if (draft.failedRule !== null && draft.failedRule !== settings.failedRule) change.failedRule = draft.failedRule;
  const grace = draft.graceDays.trim() === '' ? null : daysOf(draft.graceDays, GRACE_MAX);
  if (draft.failedRule === 'grace' && grace === null) missing = 'grace';
  else if (grace !== settings.graceDays && (draft.failedRule === 'grace' || draft.graceDays.trim() === '')) change.graceDays = grace;
  const linkGrace = draft.linkGraceDays.trim() === '' ? null : daysOf(draft.linkGraceDays, GRACE_MAX);
  if (draft.failedRule === 'provider' && link && linkGrace === null) missing ??= 'linkGrace';
  else if (draft.linkGraceDays.trim() !== '' && linkGrace === null) missing ??= 'linkGrace';
  else if (linkGrace !== settings.linkGraceDays) change.linkGraceDays = linkGrace;
  const renew = draft.renewDaysBefore.trim() === '' ? null : daysOf(draft.renewDaysBefore, RENEW_MAX);
  if (draft.renewDaysBefore.trim() !== '' && renew === null) missing ??= 'renew';
  else if (renew !== settings.renewDaysBefore) change.renewDaysBefore = renew;
  const uk = draft.ukRules === 'auto' ? null : draft.ukRules;
  if (uk !== settings.ukRules) change.ukRules = uk;
  const consent = draft.priceConsent === 'auto' ? null : draft.priceConsent;
  if (consent !== (settings.priceConsent ?? null)) change.priceConsent = consent;
  const us = draft.usNotices === 'auto' ? null : draft.usNotices;
  if (us !== (settings.usNotices ?? null)) change.usNotices = us;
  if (draft.ways.length === 0) missing ??= 'ways';
  else if (draft.ways.length !== settings.ways.length || draft.ways.some((way) => !settings.ways.includes(way))) change.ways = draft.ways;
  return { change, missing };
}

/** A switch with its label and, under it, what off means (or why it cannot be switched on). */
function SwitchRow({ id, label, help, checked, onChange, disabled, testId }: { id: string; label: string; help?: string; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean; testId?: string }): ReactNode {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-2.5">
        <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} aria-describedby={help === undefined ? undefined : `${id}-help`} data-testid={testId} />
        <label htmlFor={id} className="text-[13px] font-semibold">
          {label}
        </label>
      </div>
      {help === undefined ? null : (
        <span id={`${id}-help`} className="ps-[50px] text-[12.5px] text-fg-muted">
          {help}
        </span>
      )}
    </div>
  );
}

function DaysField({ id, label, value, onChange, unit, invalid, testId }: { id: string; label: string; value: string; onChange: (value: string) => void; unit: string; invalid: boolean; testId: string }): ReactNode {
  return (
    <span className="inline-flex items-center gap-2">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Input id={id} value={value} onChange={(event) => onChange(event.target.value)} inputMode="numeric" autoComplete="off" className="w-16 text-center font-mono" aria-invalid={invalid ? true : undefined} data-testid={testId} />
      <span className="text-[12.5px] text-fg-muted">{unit}</span>
    </span>
  );
}

/** A grace typed past what may be kept: 1 to 30 whole days. */
function graceOutOfRange(text: string): boolean {
  return text.trim() !== '' && daysOf(text, GRACE_MAX) === null;
}

function GraceRange({ id }: { id: string }): ReactNode {
  return (
    <span id={id} role="alert" className="text-[12.5px] font-semibold text-danger">
      {t('studio:payments.memberships.graceRange', 'A grace runs 1 to 30 days.')}
    </span>
  );
}

/** `trialCredits`: whether the app gives credits in a free trial at all (the table's, not the switch's). */
export function SettingsForm({ settings, trialCredits }: { settings: MembershipSettingsView; trialCredits: boolean }): ReactNode {
  const ids = useId();
  const client = useQueryClient();
  const toasts = useAppToasts();
  const [draft, setDraft] = useState<Draft>(() => draftOf(settings));
  const set = <K extends keyof Draft>(key: K, value: Draft[K]): void => setDraft((was) => ({ ...was, [key]: value }));
  const { change, missing } = checkDraft(settings, draft);
  const changed = Object.keys(change).length > 0;
  const link = draft.ways.includes('link');
  const save = useMutation({
    mutationFn: () => saveMembershipSettings({ id: settings.id, version: settings.version, change }),
    onSuccess: async () => {
      toasts.push({ variant: 'success', title: t('studio:payments.memberships.saved', 'Saved') });
      await client.invalidateQueries({ queryKey: MEMBERSHIPS_QUERY_KEY });
    },
  });
  const days = t('studio:payments.memberships.days', 'days (1–30)');
  const toggleWay = (way: MembershipWay, on: boolean): void => set('ways', on ? [...draft.ways.filter((one) => one !== way), way] : draft.ways.filter((one) => one !== way));
  const graceField = (
    <span className="mt-1.5 flex flex-col gap-1">
      <DaysField id={`${ids}-grace`} label={t('studio:payments.memberships.graceDays', 'Grace days')} value={draft.graceDays} onChange={(value) => set('graceDays', value)} unit={days} invalid={graceOutOfRange(draft.graceDays)} testId="memberships-grace-days" />
      {graceOutOfRange(draft.graceDays) ? <GraceRange id={`${ids}-grace-range`} /> : null}
    </span>
  );
  const linkGraceField = (
    <span className="mt-2 flex flex-col gap-1.5 rounded-[10px] bg-warn-soft px-3 py-2.5" data-testid="memberships-link-grace">
      <label htmlFor={`${ids}-link-grace`} className="text-[12.5px] font-bold text-fg">
        {t('studio:payments.memberships.linkGrace', 'Grace for members who renew by pay link')} <span className="text-danger">*</span>
      </label>
      <span className="text-[12.5px] text-fg">{t('studio:payments.memberships.linkGraceHelp', 'Nobody retries a pay link, so set how long these members keep access.')}</span>
      <span className="inline-flex items-center gap-2">
        <Input
          id={`${ids}-link-grace`}
          value={draft.linkGraceDays}
          onChange={(event) => set('linkGraceDays', event.target.value)}
          inputMode="numeric"
          autoComplete="off"
          aria-required="true"
          aria-invalid={graceOutOfRange(draft.linkGraceDays) ? true : undefined}
          className="w-16 text-center font-mono"
          data-testid="memberships-link-grace-days"
        />
        <span className="text-[12.5px] text-fg-muted">{days}</span>
      </span>
      {graceOutOfRange(draft.linkGraceDays) ? <GraceRange id={`${ids}-link-grace-range`} /> : null}
    </span>
  );

  return (
    <form
      className="grid gap-x-7 gap-y-[18px] border-t border-border px-[var(--card-pad,20px)] pb-[18px] pt-4 [grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))]"
      data-testid={`memberships-settings-${settings.id}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (changed && missing === null) save.mutate();
      }}
    >
      <fieldset className="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0">
        <legend className="mb-1.5 text-[13.5px] font-bold">{t('studio:payments.memberships.may', 'What members may do')}</legend>
        <SwitchRow id={`${ids}-upg`} label={t('studio:payments.memberships.upgrades', 'Members may upgrade at once and pay the difference')} checked={draft.upgradesAtOnce} onChange={(on) => set('upgradesAtOnce', on)} />
        <SwitchRow id={`${ids}-trials`} label={t('studio:payments.memberships.trialsOn', 'New free trials')} checked={draft.trialsOn} onChange={(on) => set('trialsOn', on)} />
        <SwitchRow id={`${ids}-card`} label={t('studio:payments.memberships.needCard', 'Trials need a card')} help={t('studio:payments.memberships.needCardHelp', 'Off: members choose a trial with or without a card.')} checked={draft.trialsNeedCard} onChange={(on) => set('trialsNeedCard', on)} />
        <SwitchRow
          id={`${ids}-credits`}
          label={t('studio:payments.memberships.trialCredits', 'Free classes during a trial without a card')}
          help={trialCredits ? t('studio:payments.memberships.trialCreditsHelp', 'Off: a trial without a card gives access, not classes.') : t('studio:payments.memberships.trialCreditsNone', 'This app gives no credits during a free trial.')}
          checked={draft.trialCredits}
          onChange={(on) => set('trialCredits', on)}
          // One kept on from before can still be switched off.
          disabled={!trialCredits && !draft.trialCredits}
          testId="memberships-trial-credits"
        />
        <div className="my-1.5 h-px bg-border" />
        <span className="text-[13.5px] font-bold" id={`${ids}-ways`}>
          {t('studio:payments.memberships.ways', 'Ways to renew')}
        </span>
        <div role="group" aria-labelledby={`${ids}-ways`} className="flex flex-col gap-2.5">
          <label className="flex items-start gap-2.5" htmlFor={`${ids}-auto`}>
            <Checkbox id={`${ids}-auto`} className="mt-px" checked={draft.ways.includes('provider')} onCheckedChange={(on) => toggleWay('provider', on === true)} data-testid="memberships-way-provider" />
            <span className="flex flex-col gap-0.5">
              <span className="text-[13px] font-bold">{t('studio:payments.memberships.wayAuto', 'Automatically, by Stripe or PayPal')}</span>
              <span className="text-[12.5px] text-fg-muted">{t('studio:payments.memberships.wayAutoHint', "The member's card or PayPal account is charged each period.")}</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5" htmlFor={`${ids}-link`}>
            <Checkbox id={`${ids}-link`} className="mt-px" checked={link} onCheckedChange={(on) => toggleWay('link', on === true)} data-testid="memberships-way-link" />
            <span className="flex flex-col gap-0.5">
              <span className="text-[13px] font-bold">{t('studio:payments.memberships.wayLink', 'Pay link')}</span>
              <span className="text-[12.5px] text-fg-muted">{t('studio:payments.memberships.wayLinkHint', 'For members who want no automatic charge. We e-mail a link before the period ends.')}</span>
            </span>
          </label>
          {link ? (
            <span className="flex flex-wrap items-center gap-2 ps-7">
              <span className="text-[12.5px] text-fg">{t('studio:payments.memberships.sendBefore', 'Send the pay link')}</span>
              <DaysField
                id={`${ids}-renew`}
                label={t('studio:payments.memberships.renewDays', 'Days before')}
                value={draft.renewDaysBefore}
                onChange={(value) => set('renewDaysBefore', value)}
                unit={t('studio:payments.memberships.daysBefore', 'days before')}
                invalid={missing === 'renew'}
                testId="memberships-renew-days"
              />
            </span>
          ) : null}
        </div>
      </fieldset>
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="mb-0.5 text-[13.5px] font-bold">{t('studio:payments.memberships.ukRules', 'UK subscription rules')}</legend>
        <span className="text-[12.5px] text-fg-muted">
          {t('studio:payments.memberships.ukRulesHelp', 'For memberships joined from 1 January 2027: members get a reminder before a paid period starts and a notice when their membership ends, which cannot be switched off.')}
        </span>
        <RadioGroup
          aria-label={t('studio:payments.memberships.ukRules', 'UK subscription rules')}
          value={draft.ukRules}
          onValueChange={(next) => (next === 'auto' || next === 'on' || next === 'off' ? set('ukRules', next) : undefined)}
          className="flex flex-col gap-2"
        >
          <Radio value="auto" label={t('studio:payments.memberships.ukAuto', 'When your shop is in the United Kingdom')} description={t('studio:payments.memberships.ukAutoHint', 'Read from the shop country of your pay page.')} data-testid="memberships-uk-auto" />
          <Radio value="on" label={t('studio:payments.memberships.ukOn', 'Always')} description={t('studio:payments.memberships.ukOnHint', 'You sell to members in the United Kingdom from elsewhere.')} data-testid="memberships-uk-on" />
          <Radio value="off" label={t('studio:payments.memberships.ukOff', 'Never')} data-testid="memberships-uk-off" />
        </RadioGroup>
      </fieldset>
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="mb-0.5 text-[13.5px] font-bold">{t('studio:payments.memberships.priceConsent', 'A dearer price needs the member’s yes')}</legend>
        <span className="text-[12.5px] text-fg-muted">
          {t('studio:payments.memberships.priceConsentHelp', 'German courts do not count silence as agreeing to a higher price. With this on, a new dearer price is offered by e-mail and applies only to members who accept it; the others keep their price. A cheaper price needs no yes.')}
        </span>
        <RadioGroup
          aria-label={t('studio:payments.memberships.priceConsent', 'A dearer price needs the member’s yes')}
          value={draft.priceConsent}
          onValueChange={(next) => (next === 'auto' || next === 'on' || next === 'off' ? set('priceConsent', next) : undefined)}
          className="flex flex-col gap-2"
        >
          <Radio value="auto" label={t('studio:payments.memberships.consentAuto', 'When your shop is in Germany')} description={t('studio:payments.memberships.ukAutoHint', 'Read from the shop country of your pay page.')} data-testid="memberships-consent-auto" />
          <Radio value="on" label={t('studio:payments.memberships.ukOn', 'Always')} data-testid="memberships-consent-on" />
          <Radio value="off" label={t('studio:payments.memberships.ukOff', 'Never')} data-testid="memberships-consent-off" />
        </RadioGroup>
      </fieldset>
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="mb-0.5 text-[13.5px] font-bold">{t('studio:payments.memberships.usNotices', 'US price notices')}</legend>
        <span className="text-[12.5px] text-fg-muted">
          {t('studio:payments.memberships.usNoticesHelp', 'California and other states ask for a second notice of a new price 7 to 30 days before it is charged. Adminium cannot tell a member’s state, so every member of this app gets it.')}
        </span>
        <RadioGroup
          aria-label={t('studio:payments.memberships.usNotices', 'US price notices')}
          value={draft.usNotices}
          onValueChange={(next) => (next === 'auto' || next === 'on' || next === 'off' ? set('usNotices', next) : undefined)}
          className="flex flex-col gap-2"
        >
          <Radio value="auto" label={t('studio:payments.memberships.usAuto', 'When your shop is in the United States')} description={t('studio:payments.memberships.ukAutoHint', 'Read from the shop country of your pay page.')} data-testid="memberships-us-auto" />
          <Radio value="on" label={t('studio:payments.memberships.ukOn', 'Always')} data-testid="memberships-us-on" />
          <Radio value="off" label={t('studio:payments.memberships.ukOff', 'Never')} data-testid="memberships-us-off" />
        </RadioGroup>
      </fieldset>
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="mb-0.5 text-[13.5px] font-bold">
          {t('studio:payments.memberships.fail', 'When a renewal fails')} <span className="text-danger">*</span>
        </legend>
        <span className="text-[12.5px] text-fg-muted">{t('studio:payments.memberships.failHelp', 'There is no preset. Choose what fits your business.')}</span>
        <RuleRadios
          value={draft.failedRule}
          onChange={(rule) => set('failedRule', rule)}
          extra={{ grace: draft.failedRule === 'grace' ? graceField : null, provider: draft.failedRule === 'provider' && link ? linkGraceField : null }}
        />
        <FixedLines />
        {save.isError ? <Alert tone="danger" role="alert" title={save.error instanceof ApiError ? save.error.message : t('studio:payments.error.unknown', 'That did not work. Try again.')} /> : null}
        <div className="mt-1 flex justify-end">
          <Button type="submit" aria-disabled={!changed || missing !== null} loading={save.isPending} data-testid="memberships-save">
            {t('studio:payments.memberships.save', 'Save changes')}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

/** The three rules, none chosen until the admin chooses; each may carry its own field under it. */
export function RuleRadios({ value, onChange, extra }: { value: FailedRule | null; onChange: (rule: FailedRule) => void; extra?: Partial<Record<FailedRule, ReactNode>> }): ReactNode {
  return (
    <RadioGroup
      aria-label={t('studio:payments.memberships.fail', 'When a renewal fails')}
      // An empty value ticks none: Radix reads '' as no choice.
      value={value ?? ''}
      onValueChange={(next) => (next === 'lock' || next === 'grace' || next === 'provider' ? onChange(next) : undefined)}
      className="flex flex-col gap-2"
    >
      {(['lock', 'grace', 'provider'] as const).map((rule) => (
        <div key={rule} className="flex flex-col rounded-[10px] border border-border px-3 py-2.5">
          <Radio value={rule} label={<span className="font-bold">{ruleWord(rule)}</span>} description={ruleHint(rule)} data-testid={`memberships-rule-${rule}`} />
          {extra?.[rule] ?? null}
        </div>
      ))}
    </RadioGroup>
  );
}

/** The two fixed lines under the rules. */
export function FixedLines(): ReactNode {
  return (
    <>
      <p className="flex gap-1.5 text-[12.5px] text-fg">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <span>{t('studio:payments.memberships.firstLocks', 'A failed first charge after a trial always locks.')}</span>
      </p>
      <p className="flex gap-1.5 text-[12.5px] text-fg-muted">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <span>{t('studio:payments.memberships.nextFailure', 'A change applies to the next failure, not to members already past due.')}</span>
      </p>
    </>
  );
}

/** For someone who may only view: the values as plain text, and who can change them. */
export function SettingsReadOnly({ settings }: { settings: MembershipSettingsView }): ReactNode {
  const on = t('studio:payments.memberships.on', 'On');
  const off = t('studio:payments.memberships.off', 'Off');
  const rows: [string, ReactNode][] = [
    [t('studio:payments.memberships.upgrades', 'Members may upgrade at once and pay the difference'), settings.upgradesAtOnce ? on : off],
    [t('studio:payments.memberships.trialsOn', 'New free trials'), settings.trialsOn ? on : off],
    [t('studio:payments.memberships.needCard', 'Trials need a card'), settings.trialsNeedCard ? on : off],
    [t('studio:payments.memberships.trialCredits', 'Free classes during a trial without a card'), settings.trialCredits ? on : off],
    [
      t('studio:payments.memberships.fail', 'When a renewal fails'),
      settings.failedRule === null ? (
        t('studio:payments.memberships.notChosen', 'Not chosen yet')
      ) : settings.failedRule === 'grace' && settings.graceDays !== null ? (
        <bdi dir="ltr" className="font-mono">
          {t('studio:payments.memberships.ruleDays', '{rule} · {days} days', { rule: ruleWord(settings.failedRule), days: String(settings.graceDays) })}
        </bdi>
      ) : (
        ruleWord(settings.failedRule)
      ),
    ],
    ...(settings.linkGraceDays === null ? [] : ([[t('studio:payments.memberships.linkGrace', 'Grace for members who renew by pay link'), t('studio:payments.memberships.daysCount', '{days} days', { days: String(settings.linkGraceDays) })]] as [string, ReactNode][])),
    [t('studio:payments.memberships.ways', 'Ways to renew'), waysWord(settings.ways)],
    ...(settings.ways.includes('link') && settings.renewDaysBefore !== null
      ? ([[t('studio:payments.memberships.sendBefore', 'Send the pay link'), t('studio:payments.memberships.daysBeforeCount', '{days} days before', { days: String(settings.renewDaysBefore) })]] as [string, ReactNode][])
      : []),
  ];
  return (
    <div className="flex flex-col px-[var(--card-pad,20px)] pb-3.5 pt-1" data-testid={`memberships-readonly-${settings.id}`}>
      <Alert tone="info" className="my-2.5" title={t('studio:payments.memberships.readOnly', 'Only people who manage payments can change these.')} />
      <dl className="m-0">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-wrap gap-3 border-t border-border py-2.5">
            <dt className="flex-[1_1_260px] text-[13px] text-fg-muted">{label}</dt>
            <dd className="m-0 text-[13px] font-bold">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
