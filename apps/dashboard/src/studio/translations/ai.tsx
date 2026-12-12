// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Fill with AI, its shared parts: whether this person may fill and whether
 * the server can call a model, the button in its three places (a language's
 * ⋯ menu, the editor's head, the new-language banner), the banner that says
 * why it is off, and the plain words for what the server reports in English
 * (a check a word failed, why a batch failed).
 *
 * The button is absent without "Fill translations with AI", and shown but
 * off when the server has no AI connection, with the banner and the way to
 * set one up.
 */
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Hash, ListX, PlugZap, Ruler, Settings, Sparkles, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, buttonVariants, cn } from '@adminium/ui';

import { fetchAiTranslationState, type AboutPrice } from '../../api/i18n.js';
import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { t } from '../../i18n/t.js';
import { fmt, longDate } from './atoms.js';

export const AI_STATE_KEY = ['i18n', 'ai'] as const;

export function aiStateQuery() {
  return { queryKey: AI_STATE_KEY, queryFn: fetchAiTranslationState, staleTime: 30_000, retry: false };
}

export interface FillGate {
  /** Holds "Fill translations with AI": the button shows. */
  may: boolean;
  /** No model can be called: the button shows off, with the banner. */
  off: boolean;
  /** Why it is off. */
  reason: string | null;
  /** May choose the connection, the model and the cap ("Run AI assist"). */
  mayChoose: boolean;
  /** May set up an AI connection: the banner links there. */
  maySetUp: boolean;
}

/** Whether this person may fill, and whether the server can. */
export function useFillGate(): FillGate {
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const holds = holdsSystemAction(bootstrap, 'translations.ai');
  const state = useQuery({ ...aiStateQuery(), enabled: holds });
  const may = holds && (state.data?.mayFill ?? true);
  const reason = state.data?.noConnection ?? null;
  return {
    may,
    off: state.data === undefined ? true : reason !== null,
    reason,
    mayChoose: state.data?.mayChoose ?? false,
    maySetUp: holdsSystemAction(bootstrap, 'llm.run'),
  };
}

/** Where an AI connection is set up. */
export const AI_SETTINGS = '/studio/settings/ai';

/** `p7-banner warn`: no AI connection, so Fill with AI stays off. */
export function NoConnectionBanner({ gate }: { gate: FillGate }): ReactNode {
  if (!gate.may || !gate.off || gate.reason === null) return null;
  return (
    <div role="note" className="flex flex-wrap items-start gap-2.5 rounded-[12px] border border-warn/30 bg-warn-soft-solid px-3.5 py-3 text-[12.5px] leading-[1.5] text-fg" data-testid="fill-off">
      <PlugZap aria-hidden="true" className="mt-px size-[18px] shrink-0 text-warn" />
      <p className="min-w-[240px] flex-1">
        <strong>{t('studio:translations.ai.off.title', 'Fill with AI needs an AI connection.')}</strong>{' '}
        {gate.reason === 'network-disabled'
          ? t('studio:translations.ai.off.network', 'This server makes no calls out, so the button stays off. Words can still be written by hand, imported or copied from another install.')
          : t('studio:translations.ai.off.none', 'None is set up on this server yet, so the button stays off. Words can still be written by hand, imported or copied from another install.')}
        {gate.maySetUp ? null : ` ${t('studio:translations.ai.off.ask', 'Ask the people who look after this server to set one up.')}`}
      </p>
      {gate.maySetUp && gate.reason !== 'network-disabled' ? (
        <Link to={AI_SETTINGS} className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'gap-[7px]')} data-testid="fill-set-up">
          <Settings aria-hidden="true" className="size-[15px]" />
          {t('studio:translations.ai.off.setUp', 'Set one up in Settings › AI')}
        </Link>
      ) : null}
    </div>
  );
}

/** The head's button: present for whoever may fill, off without a connection. */
export function FillButton({ gate, onOpen, variant = 'primary' }: { gate: FillGate; onOpen: () => void; variant?: 'primary' | 'secondary' }): ReactNode {
  if (!gate.may) return null;
  return (
    <Button variant={variant} className="gap-[7px]" disabled={gate.off} onClick={onOpen} data-testid="fill-open">
      <Sparkles aria-hidden="true" className="size-[15px]" />
      {t('studio:translations.ai.fill', 'Fill with AI')}
    </Button>
  );
}

/** "About $0.62": a price under a cent says so. */
export function usd(value: number): string {
  if (value > 0 && value < 0.01) return t('studio:translations.ai.underCent', 'under {price}', { price: fmt().currency(0.01, 'USD') });
  return fmt().currency(value, 'USD');
}

/** "Claude Fable 5.2 list price on 12 Dec 2026". */
export function priceNote(price: AboutPrice): string {
  const [year, month, day] = price.listPriceOn.split('-').map(Number);
  const on = year === undefined || month === undefined || day === undefined ? price.listPriceOn : longDate(Date.UTC(year, month - 1, day, 12));
  return t('studio:translations.ai.priceNote', '{model} list price on {date}', { model: price.name, date: on });
}

/** What a model is called: its listed name, else its id. */
export function modelName(model: string | null, price: AboutPrice | null): string {
  if (price !== null) return price.name;
  return model ?? t('studio:translations.ai.noModel', 'no model');
}

/** A provider as a person reads it. */
export function providerName(provider: string): string {
  switch (provider) {
    case 'anthropic':
      return 'Anthropic';
    case 'openai':
      return 'OpenAI';
    case 'openai-compatible':
      return t('studio:translations.ai.provider.compatible', 'Your own server');
    case 'ollama':
      return 'Ollama';
    case 'adminium-managed':
      return t('studio:translations.ai.provider.managed', 'The server’s allowance');
    default:
      return provider;
  }
}

/** A check a word failed, as the server words it in English, in the reader's words with its icon. */
export function problemLine(problem: string): { icon: LucideIcon; text: string } {
  let match: RegExpMatchArray | null;
  if (problem === 'The answer is empty.') return { icon: TriangleAlert, text: t('studio:translations.ai.why.empty', 'The answer is empty.') };
  if ((match = /^It needs (\d+) plural forms \((.*)\) joined by "\|", and has (\d+)\.$/.exec(problem)) !== null) {
    return { icon: ListX, text: t('studio:translations.ai.why.forms', 'It needs {n} plural forms ({forms}) and has {has}.', { n: Number(match[1]), forms: match[2] ?? '', has: Number(match[3]) }) };
  }
  if (problem === 'One of its plural forms is empty.') return { icon: ListX, text: t('studio:translations.ai.why.formEmpty', 'One of its plural forms is empty.') };
  if ((match = /^It misses the plural forms? (.*)\.$/.exec(problem)) !== null) return { icon: ListX, text: t('studio:translations.ai.why.missing', 'Missing plural forms: {forms}.', { forms: match[1] ?? '' }) };
  if (problem.startsWith('It has "{{"')) return { icon: TriangleAlert, text: t('studio:translations.ai.why.braces', 'It has double curly braces, which the English doesn’t.') };
  if ((match = /^It has markup the English does not: (.*)\.$/.exec(problem)) !== null) return { icon: TriangleAlert, text: t('studio:translations.ai.why.markup', 'Has markup the English doesn’t: {found}.', { found: match[1] ?? '' }) };
  if ((match = /^It has a web address the English does not: (.*)\.$/.exec(problem)) !== null) return { icon: TriangleAlert, text: t('studio:translations.ai.why.url', 'Has a web address the English doesn’t: {found}.', { found: match[1] ?? '' }) };
  if ((match = /^It has an e-mail address the English does not: (.*)\.$/.exec(problem)) !== null) return { icon: TriangleAlert, text: t('studio:translations.ai.why.email', 'Has an e-mail address the English doesn’t: {found}.', { found: match[1] ?? '' }) };
  if ((match = /^It has a number the English does not: (.*)\.$/.exec(problem)) !== null) return { icon: Hash, text: t('studio:translations.ai.why.number', 'Has a number the English doesn’t: {found}.', { found: match[1] ?? '' }) };
  if (/^It is \d+ characters long, more than four times the English/.test(problem)) return { icon: Ruler, text: t('studio:translations.ai.why.long', 'More than 4 times as long as the English.') };
  return { icon: TriangleAlert, text: problem };
}

/** Why a word failed, as the server words it in English, in the reader's words. */
export function failedWhy(why: string): string {
  if (why === 'The answer was cut off. Twice.') return t('studio:translations.ai.failed.cutOff', 'The answer for its batch was cut off twice.');
  if (why === 'The provider declined to answer. Twice.') return t('studio:translations.ai.failed.declined', 'The provider declined to answer, twice.');
  if (why === 'The answer left it out twice.') return t('studio:translations.ai.failed.leftOut', 'The answer left it out twice.');
  return why;
}
