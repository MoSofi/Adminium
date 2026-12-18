// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What each install still needs of its legal texts (`GET /legal/needs`): one
 * line per needed kind that has no text, and one when nothing names the
 * business. Said twice, never as a pause: orders keep coming in.
 *
 *  - `LegalNeedsCard`: on an install's own card (Studio › Apps), the lines of
 *    that install, with the way to Legal texts.
 *  - `LegalNeedsWarning`: one Studio warning for every install at once, a line
 *    per empty needed kind per install.
 */
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { CircleCheck, Scale, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@adminium/ui';

import { t } from '../../i18n/t.js';
import { legalNeedsQuery, type LegalKind, type LegalNeeds } from './legalApi.js';
import { legalSearch } from './legalNav.js';

/** One line of what an install needs: its words, and what the line is about. */
export interface NeedLine {
  key: string;
  title: string;
  body: string | null;
  kind: LegalKind | null;
}

export function needLines(needs: LegalNeeds): NeedLine[] {
  const unknown = needs.eu === null ? t('studio:legal.needs.noCountry', 'No country is set in the app, so its EU texts count as needed until you set one.') : null;
  const lines = needs.missing.map((kind): NeedLine => {
    switch (kind) {
      case 'legal_notice':
        return {
          key: kind,
          kind,
          title: needs.eu === true ? t('studio:legal.needs.noticeEu', 'This app sells to consumers in the EU but has no legal notice') : t('studio:legal.needs.notice', 'This app has no legal notice'),
          body: t('studio:legal.needs.noticeBody', 'Customers can’t see who sells to them. Write one, or use this server’s, in Legal texts.'),
        };
      case 'privacy':
        return { key: kind, kind, title: t('studio:legal.needs.privacy', 'This app has no privacy notice'), body: null };
      case 'terms':
        return { key: kind, kind, title: t('studio:legal.needs.terms', 'This app has no terms'), body: null };
      case 'withdrawal_info':
        return {
          key: kind,
          kind,
          title: needs.eu === true ? t('studio:legal.needs.withdrawalEu', 'This app sells to consumers in the EU but has no withdrawal information') : t('studio:legal.needs.withdrawal', 'This app has no withdrawal information'),
          body: unknown,
        };
      case 'accessibility':
        return { key: kind, kind, title: t('studio:legal.needs.accessibility', 'This app has no accessibility statement'), body: null };
    }
  });
  if (needs.identityMissing) {
    lines.push({ key: 'identity', kind: null, title: t('studio:legal.needs.identity', 'This app names no business'), body: t('studio:legal.needs.identityBody', 'Its legal notice, pay page and receipts name no seller until its business identity is filled in.') });
  }
  if (needs.importFailed === true) {
    lines.push({ key: 'import', kind: null, title: t('studio:legal.needs.importFailed', 'Earlier texts not copied yet'), body: null });
  }
  return lines;
}

/** The comp's "Orders keep coming in. Nothing is paused." */
function NothingPaused({ className = '' }: { className?: string }): ReactNode {
  return (
    <p className={`flex items-center gap-1.5 text-[12px] leading-[1.5] text-fg-muted ${className}`}>
      <CircleCheck aria-hidden className="size-3.5 shrink-0 text-pos" />
      {t('studio:legal.needs.paused', 'Orders keep coming in. Nothing is paused.')}
    </p>
  );
}

/** One install's needs, on its card in Studio › Apps; nothing when it needs nothing. */
export function LegalNeedsCard({ needs }: { needs: LegalNeeds | null | undefined }): ReactNode {
  if (needs === null || needs === undefined) return null;
  const lines = needLines(needs);
  if (lines.length === 0) return null;
  return (
    <section aria-label={t('studio:legal.needs.cardLabel', 'Legal texts this app still needs')} className="mt-2 flex flex-col gap-2 rounded-[10px] border border-warn/35 bg-warn-soft px-3 py-2.5" data-testid="legal-needs-card">
      <ul className="flex flex-col gap-1.5">
        {lines.map((line) => (
          <li key={line.key} className="flex items-start gap-2.5">
            <TriangleAlert aria-hidden className="mt-px size-[18px] shrink-0 text-warn" />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-bold text-fg">{line.title}</span>
              {line.body === null ? null : <span className="mt-0.5 block text-[12px] leading-[1.5] text-fg">{line.body}</span>}
            </span>
          </li>
        ))}
      </ul>
      <NothingPaused className="text-fg" />
      <div className="flex flex-wrap gap-2">
        <Button asChild size="md">
          <Link to="/studio/legal" search={legalSearch(needs.address, lines[0]!.key === 'identity' ? { view: 'identity' } : lines[0]!.kind === null ? {} : { kind: lines[0]!.kind }) as never}>
            <Scale aria-hidden />
            {t('studio:legal.title', 'Legal texts')}
          </Link>
        </Button>
      </div>
    </section>
  );
}

/** The kind's words inside a line of the Studio warning. */
function kindLine(kind: LegalKind): string {
  switch (kind) {
    case 'legal_notice':
      return t('studio:legal.needs.lineNotice', 'no legal notice');
    case 'privacy':
      return t('studio:legal.needs.linePrivacy', 'no privacy notice');
    case 'terms':
      return t('studio:legal.needs.lineTerms', 'no terms');
    case 'withdrawal_info':
      return t('studio:legal.needs.lineWithdrawal', 'no withdrawal information');
    case 'accessibility':
      return t('studio:legal.needs.lineAccessibility', 'no accessibility statement');
  }
}

/** One Studio warning: a line per empty needed kind per install; nothing when every install has what it needs. */
export function LegalNeedsWarning({ enabled }: { enabled: boolean }): ReactNode {
  const needs = useQuery({ ...legalNeedsQuery(), enabled });
  const installs = (needs.data ?? []).filter((one) => one.missing.length > 0 || one.identityMissing || one.importFailed === true);
  if (installs.length === 0) return null;
  return (
    <section aria-labelledby="legal-needs-h" className="flex items-start gap-[11px] rounded-[12px] border border-warn/30 bg-warn-soft px-[15px] py-[13px] text-[12.5px] leading-[1.5] text-fg" data-testid="legal-needs-warning">
      <TriangleAlert aria-hidden className="mt-px size-[18px] shrink-0 text-warn" />
      <div className="min-w-0 flex-1">
        <h2 id="legal-needs-h" className="font-bold">
          {t('studio:legal.needs.warningTitle', 'Some apps are missing legal texts')}
        </h2>
        <ul className="mt-1 flex list-disc flex-col gap-0.5 ps-4">
          {installs.flatMap((install) => [
            ...install.missing.map((kind) => (
              <li key={`${install.scope}:${kind}`}>
                <Link to="/studio/legal" search={legalSearch(install.address, { kind }) as never} className="underline-offset-2 hover:underline">
                  {t('studio:legal.needs.line', '{name} ({address}): {missing}', { name: install.name, address: install.address, missing: kindLine(kind) })}
                </Link>
              </li>
            )),
            ...(install.identityMissing
              ? [
                  <li key={`${install.scope}:identity`}>
                    <Link to="/studio/legal" search={legalSearch(install.address, { view: 'identity' }) as never} className="underline-offset-2 hover:underline">
                      {t('studio:legal.needs.line', '{name} ({address}): {missing}', { name: install.name, address: install.address, missing: t('studio:legal.needs.lineIdentity', 'no business identity') })}
                    </Link>
                  </li>,
                ]
              : []),
            ...(install.importFailed === true
              ? [
                  <li key={`${install.scope}:import`}>
                    <Link to="/studio/legal" search={legalSearch(install.address) as never} className="underline-offset-2 hover:underline">
                      {t('studio:legal.needs.line', '{name} ({address}): {missing}', { name: install.name, address: install.address, missing: t('studio:legal.needs.lineImport', 'earlier texts not copied yet') })}
                    </Link>
                  </li>,
                ]
              : []),
          ])}
        </ul>
        <NothingPaused className="mt-1.5 text-fg" />
      </div>
    </section>
  );
}
