// SPDX-License-Identifier: AGPL-3.0-only
/**
 * One install's business identity (comp B1–B3): who sells here, as the
 * legal notice, the withdrawal form, the pay page and receipts name them.
 * Per install, never inherited from another install or from this server.
 *
 * While nothing is written here the app's own settings may name the business
 * (the app's `legal.identity` columns): the card says so, and starts from
 * those details so writing them here takes one Save. An empty name clears
 * what was written here, and the app's own settings speak again.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { CreditCard, Info, Receipt, Save, Scale, TriangleAlert, Undo2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Alert, Badge, Button, FormField, Input, Skeleton, Switch, Textarea } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { PageSurface } from '../../shell/PageSurface.js';
import { ScopePicker } from './LegalEditor.js';
import { LEGAL_QUERY_KEY, putIdentity, scopeQuery, type IdentityInput, type InstallState, type LegalIdentity, type LegalMatrix, type MatrixInstall, type ScopeRef } from './legalApi.js';

const CARD = 'flex min-w-0 flex-col gap-4 rounded-[14px] border border-border bg-surface p-5 shadow-card max-sm:p-4';

interface Fields {
  name: string;
  representative: string;
  address: string;
  email: string;
  phone: string;
  register: string;
  vatId: string;
  regulated: boolean;
  chamber: string;
  title: string;
  state: string;
  rulesUrl: string;
}

function fieldsOf(identity: LegalIdentity | null): Fields {
  return {
    name: identity?.name ?? '',
    representative: identity?.representative ?? '',
    address: identity?.address ?? '',
    email: identity?.email ?? '',
    phone: identity?.phone ?? '',
    register: identity?.register ?? '',
    vatId: identity?.vatId ?? '',
    regulated: identity?.profession !== undefined,
    chamber: identity?.profession?.chamber ?? '',
    title: identity?.profession?.title ?? '',
    state: identity?.profession?.state ?? '',
    rulesUrl: identity?.profession?.rulesUrl ?? '',
  };
}

function inputOf(fields: Fields): IdentityInput {
  const trim = (value: string) => value.trim();
  const out: IdentityInput = { name: trim(fields.name) };
  for (const key of ['address', 'email', 'phone', 'representative', 'vatId', 'register'] as const) {
    if (trim(fields[key]) !== '') out[key] = trim(fields[key]);
  }
  if (fields.regulated) {
    const profession: NonNullable<IdentityInput['profession']> = {};
    for (const key of ['title', 'chamber', 'state', 'rulesUrl'] as const) {
      if (trim(fields[key]) !== '') profession[key] = trim(fields[key]);
    }
    if (Object.keys(profession).length > 0) out.profession = profession;
  }
  return out;
}

/** The fields the legal notice needs before it can name the seller. */
const NEEDED = ['name', 'address', 'email', 'representative'] as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LegalIdentityView({ matrix, install, scopeRef }: { matrix: LegalMatrix; install: MatrixInstall; scopeRef: Extract<ScopeRef, { kind: 'install' }> }): ReactNode {
  const scope = useQuery(scopeQuery(scopeRef));
  const state = scope.data as InstallState | undefined;
  const subtitle = t('studio:legal.picker.install', '{name} · {address}', { name: install.name, address: install.address });
  return (
    <>
      <PageActions title={t('studio:legal.identity.title', 'Business identity')} subtitle={subtitle} backTo="/studio/legal" />
      <PageSurface width="full" className="mx-auto flex w-full max-w-[1240px] flex-col gap-[18px] leading-[normal]" testId="legal-identity">
        <div className="flex flex-col gap-2">
          <Link to="/studio/legal" className="self-start text-[12.5px] font-bold text-accent underline-offset-2 hover:underline">
            {t('studio:legal.title', 'Legal texts')}
          </Link>
          <ScopePicker matrix={matrix} current={install.address} view="identity" />
        </div>
        {scope.isError ? (
          <Alert tone="danger" role="alert" title={t('studio:legal.loadFailed', 'The legal texts could not be loaded. Try again.')} />
        ) : state === undefined ? (
          <Skeleton className="h-[420px] w-full" />
        ) : (
          <IdentityForm key={state.scope} install={install} state={state} scopeRef={scopeRef} />
        )}
      </PageSurface>
    </>
  );
}

function IdentityForm({ install, state, scopeRef }: { install: MatrixInstall; state: InstallState; scopeRef: Extract<ScopeRef, { kind: 'install' }> }): ReactNode {
  const queryClient = useQueryClient();
  const toasts = useAppToasts();
  const view = state.identity;
  const [fields, setFields] = useState<Fields>(() => fieldsOf(view.written ?? view.identity));
  const [busy, setBusy] = useState(false);
  const [savedNow, setSavedNow] = useState(false);
  const [problem, setProblem] = useState<{ field: string; words: string } | null>(null);
  const set = (key: keyof Fields) => (value: string | boolean) => {
    setFields((now) => ({ ...now, [key]: value }));
    setSavedNow(false);
    setProblem(null);
  };

  const missing = NEEDED.filter((key) => fields[key].trim() === '');
  const emailBad = fields.email.trim() !== '' && !EMAIL.test(fields.email.trim());
  const urlBad = fields.regulated && fields.rulesUrl.trim() !== '' && !/^https:\/\/\S+$/.test(fields.rulesUrl.trim());
  const clearing = fields.name.trim() === '' && view.written !== null;
  const empty = view.identity === null && view.written === null && NEEDED.every((key) => fields[key].trim() === '');
  const status = savedNow
    ? { label: t('studio:legal.identity.savedNow', 'Saved just now'), tone: 'pos' as const }
    : missing.length > 0
      ? { label: t('studio:legal.identity.missingCount', '{count, plural, one {# needed field empty} other {# needed fields empty}}', { count: missing.length }), tone: 'warn' as const }
      : view.source === 'studio'
        ? { label: t('studio:legal.identity.saved', 'Saved'), tone: 'pos' as const }
        : { label: t('studio:legal.identity.notSaved', 'Not saved yet'), tone: 'warn' as const };

  async function save(): Promise<void> {
    if (emailBad || urlBad) return;
    setBusy(true);
    try {
      await putIdentity(scopeRef, inputOf(fields));
      setSavedNow(true);
      await queryClient.invalidateQueries({ queryKey: LEGAL_QUERY_KEY });
      toasts.push({
        variant: 'success',
        title: clearing
          ? t('studio:legal.identity.cleared', 'Cleared. The app’s own settings name the business again.')
          : missing.length > 0
            ? t('studio:legal.identity.savedMissing', 'Saved. {count, plural, one {# needed field is} other {# needed fields are}} still empty.', { count: missing.length })
            : t('studio:legal.identity.savedToast', 'Business identity saved'),
      });
    } catch (error) {
      const field = error instanceof ApiError ? (error.details as { field?: unknown } | null | undefined)?.field : undefined;
      if (error instanceof ApiError && error.status === 422 && typeof field === 'string') setProblem({ field, words: error.message });
      else toasts.push({ variant: 'error', title: t('studio:legal.identity.saveFailed', 'The business identity was not saved. Try again.') });
    } finally {
      setBusy(false);
    }
  }

  const need = (value: string): string | null => (value.trim() === '' ? t('studio:legal.identity.missing', 'Missing') : null);
  const lines: { key: string; label: string; value: string; needed: boolean }[] = [
    { key: 'name', label: t('studio:legal.identity.line.seller', 'Seller'), value: fields.name, needed: true },
    { key: 'address', label: t('studio:legal.identity.line.address', 'Address'), value: fields.address, needed: true },
    { key: 'email', label: t('studio:legal.identity.line.email', 'E-mail'), value: fields.email, needed: true },
    { key: 'phone', label: t('studio:legal.identity.line.phone', 'Phone'), value: fields.phone, needed: false },
    { key: 'representative', label: t('studio:legal.identity.line.responsible', 'Responsible'), value: fields.representative, needed: true },
    { key: 'register', label: t('studio:legal.identity.line.register', 'Register'), value: fields.register, needed: false },
    { key: 'vatId', label: t('studio:legal.identity.line.vat', 'VAT number'), value: fields.vatId, needed: false },
    ...(fields.regulated
      ? [
          { key: 'chamber', label: t('studio:legal.identity.line.chamber', 'Chamber'), value: fields.chamber, needed: true },
          { key: 'title', label: t('studio:legal.identity.line.title', 'Title'), value: [fields.title, fields.state].filter((part) => part.trim() !== '').join(', '), needed: true },
          { key: 'rulesUrl', label: t('studio:legal.identity.line.rules', 'Rules'), value: fields.rulesUrl, needed: true },
        ]
      : []),
  ];
  const errorOf = (field: string): string | undefined => (problem?.field === field ? problem.words : undefined);

  return (
    <>
      <div className="flex">
        <Badge tone={status.tone} dot data-testid="legal-identity-status">
          {status.label}
        </Badge>
      </div>
      {empty ? (
        <div role="status" className="flex items-start gap-[11px] rounded-[12px] border border-warn/30 bg-warn-soft px-[15px] py-[13px] text-[12.5px] leading-[1.5] text-fg" data-testid="legal-identity-empty">
          <TriangleAlert aria-hidden className="mt-px size-[18px] shrink-0 text-warn" />
          <p>
            <span className="font-bold">{t('studio:legal.identity.emptyTitle', '{name} has no business identity yet.', { name: install.name })}</span>{' '}
            {t('studio:legal.identity.emptyBody', 'Its legal notice, withdrawal form, pay page and receipts name no seller until you fill this in. It is never taken from another app or from this server.')}
          </p>
        </div>
      ) : null}
      {view.source === 'app' ? (
        <div role="note" className="flex items-start gap-[11px] rounded-[12px] border border-info/25 bg-info-soft px-[15px] py-[13px] text-[12.5px] leading-[1.5] text-fg" data-testid="legal-identity-from-app">
          <Info aria-hidden className="mt-px size-[18px] shrink-0 text-info" />
          <p>
            <span className="font-bold">{t('studio:legal.identity.fromAppTitle', 'Read from {name}’s own settings.', { name: install.name })}</span>{' '}
            {t('studio:legal.identity.fromAppBody', 'Save here to name the business from Studio instead: these details then win over the app’s settings.')}
          </p>
        </div>
      ) : null}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <section aria-labelledby="legal-who-h" className={CARD}>
          <div>
            <h2 id="legal-who-h" className="text-[14px] font-bold">
              {t('studio:legal.identity.who', 'Who sells here')}
            </h2>
            <p className="mt-[3px] text-[12.5px] leading-[1.5] text-fg-muted">
              {t('studio:legal.identity.whoSub', 'Used on the legal notice, the withdrawal form, the pay page and receipts. Per app: never inherited from another app.')}
            </p>
          </div>
          <form
            id="legal-identity-form"
            className="grid gap-x-4 gap-y-3.5 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <FormField label={t('studio:legal.identity.name', 'Business name')} required className="sm:col-span-2" error={errorOf('name')}>
              <Input value={fields.name} maxLength={200} autoComplete="organization" placeholder={t('studio:legal.identity.namePlaceholder', 'As registered, e.g. Brindle Yarns GmbH')} onChange={(event) => set('name')(event.target.value)} data-testid="legal-identity-name" />
            </FormField>
            <FormField label={t('studio:legal.identity.responsible', 'Person responsible')} required className="sm:col-span-2" error={errorOf('representative')}>
              <Input value={fields.representative} maxLength={200} autoComplete="name" placeholder={t('studio:legal.identity.responsiblePlaceholder', 'Owner or managing director')} onChange={(event) => set('representative')(event.target.value)} />
            </FormField>
            <FormField label={t('studio:legal.identity.address', 'Address')} required className="sm:col-span-2" helper={t('studio:legal.identity.addressHelp', 'A street address customers can write to. Not a post-office box.')} error={errorOf('address')}>
              <Textarea rows={2} value={fields.address} maxLength={500} autoComplete="street-address" placeholder={t('studio:legal.identity.addressPlaceholder', 'Street and number, postcode and town, country')} onChange={(event) => set('address')(event.target.value)} />
            </FormField>
            <FormField label={t('studio:legal.identity.email', 'E-mail')} required error={emailBad ? t('studio:legal.identity.emailBad', 'Use one e-mail address, such as hello@example.com.') : errorOf('email')}>
              <Input type="email" dir="ltr" value={fields.email} maxLength={254} autoComplete="email" placeholder="hello@example.com" onChange={(event) => set('email')(event.target.value)} />
            </FormField>
            <FormField label={t('studio:legal.identity.phone', 'Phone')} error={errorOf('phone')}>
              <Input type="tel" dir="ltr" mono value={fields.phone} maxLength={60} autoComplete="tel" placeholder="+49 …" onChange={(event) => set('phone')(event.target.value)} />
            </FormField>
            <FormField label={t('studio:legal.identity.register', 'Register entry (if registered)')} error={errorOf('register')}>
              <Input value={fields.register} maxLength={200} placeholder={t('studio:legal.identity.registerPlaceholder', 'Court and number')} onChange={(event) => set('register')(event.target.value)} />
            </FormField>
            <FormField label={t('studio:legal.identity.vat', 'VAT number (if you have one)')} error={errorOf('vatId')}>
              <Input dir="ltr" mono value={fields.vatId} maxLength={40} onChange={(event) => set('vatId')(event.target.value)} />
            </FormField>

            <div className="flex flex-col gap-3.5 border-t border-border pt-3.5 sm:col-span-2">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div id="legal-regulated-l" className="text-[13px] font-bold">
                    {t('studio:legal.identity.regulated', 'A regulated profession')}
                  </div>
                  <p id="legal-regulated-d" className="mt-0.5 text-[12px] leading-[1.5] text-fg-muted">
                    {t('studio:legal.identity.regulatedHelp', 'For a clinic, a therapist or an architect: the legal notice then names the chamber, the professional title and its rules.')}
                  </p>
                </div>
                <Switch checked={fields.regulated} onCheckedChange={(on) => set('regulated')(on)} aria-labelledby="legal-regulated-l" aria-describedby="legal-regulated-d" data-testid="legal-identity-regulated" />
              </div>
              {fields.regulated ? (
                <div className="grid gap-x-4 gap-y-3.5 sm:grid-cols-2">
                  <FormField label={t('studio:legal.identity.chamber', 'Chamber')} className="sm:col-span-2" error={errorOf('chamber')}>
                    <Input value={fields.chamber} maxLength={200} placeholder={t('studio:legal.identity.chamberPlaceholder', 'The chamber you belong to')} onChange={(event) => set('chamber')(event.target.value)} />
                  </FormField>
                  <FormField label={t('studio:legal.identity.professionTitle', 'Professional title')} error={errorOf('title')}>
                    <Input value={fields.title} maxLength={200} onChange={(event) => set('title')(event.target.value)} />
                  </FormField>
                  <FormField label={t('studio:legal.identity.awardedIn', 'Awarded in')} error={errorOf('state')}>
                    <Input value={fields.state} maxLength={100} placeholder={t('studio:legal.identity.awardedInPlaceholder', 'The country that awarded it')} onChange={(event) => set('state')(event.target.value)} />
                  </FormField>
                  <FormField label={t('studio:legal.identity.rulesUrl', 'Where its rules can be read (a link)')} className="sm:col-span-2" error={urlBad ? t('studio:legal.identity.rulesUrlBad', 'Use an address that starts with https://.') : errorOf('rulesUrl')}>
                    <Input type="url" dir="ltr" mono value={fields.rulesUrl} maxLength={500} placeholder="https://" onChange={(event) => set('rulesUrl')(event.target.value)} />
                  </FormField>
                </div>
              ) : null}
            </div>
          </form>
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border pt-3.5">
            <span id="legal-identity-note" className="min-w-0 flex-1 text-[12px] leading-[1.5] text-fg-subtle">
              {clearing
                ? t('studio:legal.identity.clearNote', 'With no name, Save clears what was written here: the app’s own settings name the business again.')
                : missing.length > 0
                  ? t('studio:legal.identity.neededNote', 'Fields marked * are needed before the legal notice can name the seller.')
                  : t('studio:legal.identity.showsNote', 'Changes show on the pages at once. Receipts already sent keep the details they had.')}
            </span>
            <Button type="submit" form="legal-identity-form" size="lg" loading={busy} disabled={busy || emailBad || urlBad || (fields.name.trim() === '' && view.written === null)} aria-describedby="legal-identity-note" data-testid="legal-identity-save">
              <Save aria-hidden />
              {t('studio:legal.identity.save', 'Save')}
            </Button>
          </div>
        </section>

        <aside aria-labelledby="legal-reads-h" className={`${CARD} gap-3`}>
          <div>
            <h2 id="legal-reads-h" className="text-[14px] font-bold">
              {t('studio:legal.identity.reads', 'How it reads on the legal notice')}
            </h2>
            <p className="mt-[3px] text-[12.5px] leading-[1.5] text-fg-muted">{t('studio:legal.identity.readsSub', 'Updates as you type. The same lines head the withdrawal form, the pay page and receipts.')}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge className="border border-border-strong bg-transparent text-fg-muted">
              <Scale aria-hidden className="size-[13px]" />
              {t('studio:legal.kind.legalNotice', 'Legal notice')}
            </Badge>
            <Badge className="border border-border-strong bg-transparent text-fg-muted">
              <Undo2 aria-hidden className="size-[13px]" />
              {t('studio:legal.identity.chip.form', 'Withdrawal form')}
            </Badge>
            <Badge className="border border-border-strong bg-transparent text-fg-muted">
              <CreditCard aria-hidden className="size-[13px]" />
              {t('studio:legal.identity.chip.pay', 'Pay page')}
            </Badge>
            <Badge className="border border-border-strong bg-transparent text-fg-muted">
              <Receipt aria-hidden className="size-[13px]" />
              {t('studio:legal.identity.chip.receipts', 'Receipts')}
            </Badge>
          </div>
          <dl className="flex flex-col gap-1 rounded-[12px] border border-border bg-surface-2 px-4 py-3.5 text-[13px] leading-[1.6]" data-testid="legal-identity-lines">
            {lines.map((line) => {
              const value = line.value.trim();
              const gap = line.needed ? need(value) : null;
              return (
                <div key={line.key} className="flex gap-2.5">
                  <dt className="w-[118px] shrink-0 font-semibold text-fg-muted">{line.label}</dt>
                  <dd dir="auto" className={`min-w-0 whitespace-pre-line [overflow-wrap:anywhere] ${gap === null ? '' : 'font-bold text-warn'}`}>
                    {value === '' ? (gap ?? '—') : value}
                  </dd>
                </div>
              );
            })}
          </dl>
        </aside>
      </div>
    </>
  );
}
