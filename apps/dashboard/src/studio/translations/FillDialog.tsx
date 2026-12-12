// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Fill with AI: the estimate, then Start.
 *
 * Before anything is sent to a model the server says what a fill would do:
 *
 * - the parts with their untranslated words, each ticked, and what is left
 *   alone (locked words, drafts waiting, a person's words);
 * - for whoever holds "Run AI assist", the connection and the model; for
 *   anyone else one line naming the default connection, its model and the
 *   limit of one run of theirs;
 * - the terms the AI keeps to, as chips: kept as they are, or X → Y;
 * - four figures: words and batches, tokens in, tokens out, and an "about"
 *   price for a listed model (any other model shows tokens only);
 * - Stop at: the cap, with how far one batch may pass it. Read-only for a
 *   person who may not choose: it is their limit, with a warning when the
 *   ticked parts need more;
 * - three checks: room for edits, the server's allowance, drafts hidden.
 *
 * Start runs it in the background; the run's card is on the editor page.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CircleCheck, EyeOff, Lock, Pencil, Plug, Plus, Sparkles, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, Checkbox, Modal, ModalBody, ModalFooter, ModalHeader, Select, Spinner, cn } from '@adminium/ui';

import { estimateFill, fetchAiConnections, fetchAiModels, startFill, type FillBody, type FillEstimate, type FillRun, type FillTerms } from '../../api/i18n.js';
import { t } from '../../i18n/t.js';
import { AI_STATE_KEY, modelName, priceNote, providerName, usd, type FillGate } from './ai.js';
import { kb, LINK, num, partName } from './atoms.js';

const CAP_MIN = 1_000;
const CAP_MAX = 50_000_000;
const DEBOUNCE_MS = 300;

export interface FillTarget {
  scope: string;
  name: string;
  version: string | null;
}

export interface FillDialogProps {
  /** The package, or, from the new-language banner, the packages to pick from. */
  targets: readonly FillTarget[];
  install: string;
  installName: string | null;
  tag: string;
  languageName: string;
  gate: FillGate;
  onClose: () => void;
  onStarted: (run: FillRun) => void;
}

const LABEL = 'text-[12.5px] font-bold text-fg';
const HELP = 'text-[12px] leading-[1.5] text-fg-muted';

function parseCap(text: string): number | null {
  const n = Number(text.replace(/[\s,._\u00a0\u202f]/g, ''));
  return Number.isInteger(n) && n >= CAP_MIN && n <= CAP_MAX ? n : null;
}

/** `chk-line`: 12.5/600 lh 1.45, its icon in the check's tone. */
function CheckLine({ tone, icon: Icon, children, testId }: { tone: 'ok' | 'warn'; icon: LucideIcon; children: ReactNode; testId?: string }): ReactNode {
  return (
    <p className="flex items-start gap-2 text-[12.5px] font-semibold leading-[1.45] text-fg" data-check={tone} data-testid={testId}>
      <Icon aria-hidden="true" className={cn('mt-px size-[15px] shrink-0', tone === 'ok' ? 'text-pos' : 'text-warn')} />
      <span>{children}</span>
    </p>
  );
}

/** `est`: k 11.5/700, v mono 19/600, s 11.5/600 lh 1.4. */
function Figure({ k, v, s, accent = false, testId }: { k: string; v: string; s: string; accent?: boolean; testId?: string }): ReactNode {
  return (
    <div className={cn('flex flex-col gap-1 border-e border-border px-3.5 py-3 last:border-e-0', accent ? 'bg-accent-soft-solid' : '')} data-testid={testId}>
      <span className="text-[11.5px] font-bold text-fg-muted">{k}</span>
      <span className="font-mono text-[19px] font-semibold tracking-[-0.01em] text-fg">{v}</span>
      <span className="text-[11.5px] font-semibold leading-[1.4] text-fg-subtle">{s}</span>
    </div>
  );
}

/** `term`: 12/700 r8. */
function Term({ children, onRemove, removeLabel }: { children: ReactNode; onRemove?: (() => void) | undefined; removeLabel: string }): ReactNode {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-border-strong bg-surface-2 px-[9px] py-1 text-[12px] font-bold text-fg">
      {children}
      {onRemove === undefined ? null : (
        <button type="button" aria-label={removeLabel} onClick={onRemove} className="-me-1 grid size-4 place-items-center rounded-[4px] text-fg-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-accent">
          <X aria-hidden="true" className="size-3" />
        </button>
      )}
    </span>
  );
}

function TermsEditor({ terms, language, onChange }: { terms: FillTerms; language: string; onChange: (next: FillTerms) => void }): ReactNode {
  const [keep, setKeep] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const input = 'min-h-[34px] rounded-[9px] border border-border-strong bg-surface px-2.5 text-[12.5px] text-fg outline-none focus:border-accent';
  return (
    <div className="flex flex-wrap items-end gap-x-5 gap-y-2.5 rounded-[12px] border border-border bg-surface-2 px-3.5 py-3" data-testid="fill-terms-editor">
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const word = keep.trim();
          if (word === '' || terms.keep.includes(word)) return;
          onChange({ ...terms, keep: [...terms.keep, word] });
          setKeep('');
        }}
      >
        <label className="flex flex-col gap-1 text-[12px] font-bold text-fg">
          {t('studio:translations.fill.terms.keepLabel', 'Keep as it is')}
          <input value={keep} maxLength={80} onChange={(event) => setKeep(event.target.value)} className={cn(input, 'w-[170px]')} data-testid="fill-term-keep" />
        </label>
        <Button type="submit" variant="secondary" size="md" aria-label={t('studio:translations.fill.terms.addKeep', 'Add a word to keep')}>
          <Plus aria-hidden="true" className="size-4" />
        </Button>
      </form>
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const a = from.trim();
          const b = to.trim();
          if (a === '' || b === '') return;
          onChange({ ...terms, map: [...terms.map.filter((one) => one.from !== a), { from: a, to: b }] });
          setFrom('');
          setTo('');
        }}
      >
        <label className="flex flex-col gap-1 text-[12px] font-bold text-fg">
          {t('studio:translations.fill.terms.from', 'English')}
          <input value={from} maxLength={80} onChange={(event) => setFrom(event.target.value)} className={cn(input, 'w-[130px]')} data-testid="fill-term-from" />
        </label>
        <ArrowRight aria-hidden="true" className="mb-2.5 size-3.5 text-fg-subtle rtl:-scale-x-100" />
        <label className="flex flex-col gap-1 text-[12px] font-bold text-fg">
          {language}
          <input value={to} maxLength={80} onChange={(event) => setTo(event.target.value)} className={cn(input, 'w-[130px]')} data-testid="fill-term-to" />
        </label>
        <Button type="submit" variant="secondary" size="md" aria-label={t('studio:translations.fill.terms.addMap', 'Add a translation to keep to')}>
          <Plus aria-hidden="true" className="size-4" />
        </Button>
      </form>
    </div>
  );
}

export function FillDialog(props: FillDialogProps): ReactNode {
  const { gate, tag, languageName } = props;
  const queryClient = useQueryClient();
  const [scope, setScope] = useState(props.targets[0]?.scope ?? '');
  const target = props.targets.find((one) => one.scope === scope) ?? props.targets[0];
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const [terms, setTerms] = useState<FillTerms | null>(null);
  const [editingTerms, setEditingTerms] = useState(false);
  const [connectionId, setConnectionId] = useState<string | undefined>(undefined);
  const [model, setModel] = useState<string | undefined>(undefined);
  const [capText, setCapText] = useState<string | null>(null);

  const cap = capText === null ? null : parseCap(capText);
  const body = useMemo((): FillBody => {
    const out: FillBody = { scope, install: props.install, locale: tag };
    if (picked !== null) out.parts = [...picked];
    if (terms !== null) out.terms = terms;
    if (gate.mayChoose) {
      if (connectionId !== undefined) out.connectionId = connectionId;
      if (model !== undefined) out.model = model;
      if (cap !== null) out.capTokens = cap;
    }
    return out;
  }, [scope, props.install, tag, picked, terms, gate.mayChoose, connectionId, model, cap]);

  // The estimate waits for typing to pause.
  const wanted = JSON.stringify(body);
  const [asked, setAsked] = useState(wanted);
  useEffect(() => {
    if (wanted === asked) return;
    const timer = window.setTimeout(() => setAsked(wanted), DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [wanted, asked]);

  const estimate = useQuery({
    queryKey: ['i18n', 'fill', 'estimate', asked],
    queryFn: () => estimateFill(JSON.parse(asked) as FillBody),
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 10_000,
  });
  const data: FillEstimate | undefined = estimate.data;

  const connections = useQuery({ queryKey: ['i18n', 'fill', 'connections'], queryFn: fetchAiConnections, enabled: gate.mayChoose, retry: false, staleTime: 60_000 });
  const chosenConnection = connectionId ?? data?.connection?.id;
  const models = useQuery({
    queryKey: ['i18n', 'fill', 'models', chosenConnection ?? ''],
    queryFn: () => fetchAiModels(chosenConnection ?? ''),
    enabled: gate.mayChoose && chosenConnection !== undefined,
    retry: false,
    staleTime: 60_000,
  });

  const start = useMutation({
    mutationFn: () => {
      const out: FillBody = { ...body };
      if (gate.mayChoose && out.capTokens === undefined && data !== undefined) out.capTokens = data.cap.tokens;
      return startFill(out);
    },
    onSuccess: async (run) => {
      await queryClient.invalidateQueries({ queryKey: ['i18n', 'runs'] });
      void queryClient.invalidateQueries({ queryKey: AI_STATE_KEY });
      props.onStarted(run);
    },
  });

  const allParts = data?.parts ?? [];
  const isPicked = (part: string) => picked === null || picked.has(part);
  const togglePart = (part: string, on: boolean) => {
    const next = new Set(allParts.map((one) => one.part).filter(isPicked));
    if (on) next.add(part);
    else next.delete(part);
    setPicked(next.size === allParts.length ? null : next);
  };
  const shownTerms = terms ?? data?.terms ?? { keep: [], map: [] };
  const untranslated = allParts.reduce((sum, one) => sum + one.words, 0);
  const capError = capText !== null && cap === null;
  const sub = [
    target === undefined ? null : target.version === null ? target.name : `${target.name} ${target.version}`,
    props.installName ?? t('studio:translations.fill.everyInstall', 'every install'),
    t('studio:translations.fill.sub', 'writes AI drafts for a person to approve'),
  ]
    .filter((bit): bit is string => bit !== null)
    .join(' · ');

  const connectionLabel = (one: { provider: string; source: 'database' | 'environment' }) =>
    `${providerName(one.provider)} · ${one.source === 'database' ? t('studio:translations.fill.source.saved', 'saved in Settings › AI') : t('studio:translations.fill.source.env', 'the server’s own')}`;
  const modelValue = model ?? data?.connection?.model ?? '';
  const modelOptions = useMemo(() => {
    const list = models.data?.models ?? [];
    return modelValue !== '' && !list.some((one) => one.id === modelValue) ? [{ id: modelValue, label: modelValue }, ...list] : list;
  }, [models.data, modelValue]);

  const leftAlone = data?.leftAlone;
  const leftLine =
    data === undefined || leftAlone === undefined
      ? null
      : `${
          data.words === untranslated
            ? t('studio:translations.fill.untranslated', '{n, plural, one {# untranslated word} other {# untranslated words}}.', { n: untranslated })
            : t('studio:translations.fill.untranslatedOf', '{n} of {total, plural, one {# untranslated word} other {# untranslated words}}.', { n: num(data.words), total: untranslated })
        } ${t(
          'studio:translations.fill.leftAlone',
          'Left alone: {locked, plural, one {# locked word} other {# locked words}}, {drafts, plural, one {# AI draft} other {# AI drafts}} waiting for approval, and {people, plural, one {# word} other {# words}} a person wrote.',
          { locked: leftAlone.locked, drafts: leftAlone.drafts, people: leftAlone.people },
        )}`;

  const room = data?.checks.room;
  const roomLeft = room === undefined ? 0 : Math.max(0, room.budgetBytes - room.usedBytes);
  const capValue = capText ?? (data === undefined ? '' : String(data.cap.tokens));
  const startDisabled = data === undefined || data.words === 0 || data.noConnection !== null || data.connection === null || capError || estimate.isFetching;

  return (
    <Modal open onOpenChange={(open) => (open || start.isPending ? undefined : props.onClose())} size="lg" className="leading-[normal]">
      <ModalHeader
        icon={<Sparkles />}
        tone="info"
        title={t('studio:translations.fill.title', 'Fill {language} with AI', { language: languageName })}
        subtitle={sub}
        closeLabel={t('studio:translations.cancel', 'Cancel')}
      />
      <ModalBody className="flex flex-col gap-[18px]" data-testid="fill-dialog">
        {props.targets.length > 1 ? (
          <label className={cn(LABEL, 'flex flex-col gap-1.5')}>
            {t('studio:translations.fill.package', 'Package')}
            <Select
              value={scope}
              onChange={(event) => {
                setScope(event.target.value);
                setPicked(null);
              }}
              data-testid="fill-package"
            >
              {props.targets.map((one) => (
                <option key={one.scope} value={one.scope}>
                  {one.name}
                </option>
              ))}
            </Select>
          </label>
        ) : null}
        {data === undefined ? (
          estimate.isError ? (
            <p role="alert" className="text-[12.5px] font-semibold text-danger">
              {estimate.error instanceof Error ? estimate.error.message : t('studio:translations.failed', 'That didn’t work. Try again.')}
            </p>
          ) : (
            <div className="flex justify-center p-8">
              <Spinner size="md" />
            </div>
          )
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <span className={LABEL}>{t('studio:translations.fill.what', 'What gets written')}</span>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-2">
                {allParts.map((one) => (
                  <label key={one.part} className="flex items-center gap-2.5 rounded-[10px] border border-border-strong bg-surface px-[11px] py-[9px] text-[13px] font-bold text-fg" data-part={one.part}>
                    <Checkbox checked={isPicked(one.part)} onCheckedChange={(on) => togglePart(one.part, on === true)} />
                    {partName(one.part)}
                    <span className="ms-auto font-mono text-[12px] font-semibold text-fg-muted">{num(one.words)}</span>
                  </label>
                ))}
              </div>
              {leftLine === null ? null : (
                <p className={HELP} data-testid="fill-left-alone">
                  {leftLine}
                </p>
              )}
            </div>

            {gate.mayChoose ? (
              <div className="flex flex-col gap-1.5">
                <div className="grid grid-cols-2 gap-3">
                  <label className={cn(LABEL, 'flex flex-col gap-1.5')}>
                    {t('studio:translations.fill.connection', 'Connection')}
                    <Select
                      value={chosenConnection ?? ''}
                      onChange={(event) => {
                        setConnectionId(event.target.value);
                        setModel(undefined);
                      }}
                      data-testid="fill-connection"
                    >
                      {(connections.data?.connections ?? (data.connection === null ? [] : [{ ...data.connection, source: 'database' as const }])).map((one) => (
                        <option key={one.id} value={one.id}>
                          {connectionLabel(one)}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className={cn(LABEL, 'flex flex-col gap-1.5')}>
                    {t('studio:translations.fill.model', 'Model')}
                    <Select value={modelValue} onChange={(event) => setModel(event.target.value)} data-testid="fill-model">
                      {modelOptions.map((one) => (
                        <option key={one.id} value={one.id}>
                          {one.label}
                        </option>
                      ))}
                    </Select>
                  </label>
                </div>
                <p className={HELP}>
                  {t('studio:translations.fill.listed', 'A price shows only for the models Adminium lists: Claude Fable 5.2, Opus 5.5, Sonnet 5.5 and Haiku 5.5. Any other model shows tokens.')}
                </p>
              </div>
            ) : (
              <div role="note" className="flex items-start gap-2.5 rounded-[12px] border border-info/25 bg-info-soft-solid px-3.5 py-3 text-[12.5px] leading-[1.5] text-fg" data-testid="fill-connection-line">
                <Plug aria-hidden="true" className="mt-px size-[18px] shrink-0 text-info" />
                <p>
                  <strong>
                    {data.connection === null
                      ? t('studio:translations.fill.lineNone', 'There is no default connection.')
                      : t('studio:translations.fill.line', 'Uses the default connection: {provider} · {model}, up to {limit} tokens a run.', {
                          provider: providerName(data.connection.provider),
                          model: modelName(data.connection.model, data.price),
                          limit: num(data.limit ?? data.cap.tokens),
                        })}
                  </strong>{' '}
                  {t('studio:translations.fill.lineWhy', 'Your role’s limit, set in Settings › Roles. Choosing another connection or model needs “Run AI assist”.')}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <span className={cn(LABEL, 'flex-1')}>{t('studio:translations.fill.terms.title', 'Terms the AI keeps to')}</span>
                <button type="button" className={LINK} aria-expanded={editingTerms} onClick={() => setEditingTerms(!editingTerms)} data-testid="fill-edit-terms">
                  <Pencil aria-hidden="true" className="size-[13px]" />
                  {editingTerms ? t('studio:translations.fill.terms.done', 'Done') : t('studio:translations.fill.terms.edit', 'Edit terms')}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5" data-testid="fill-terms">
                {shownTerms.keep.length + shownTerms.map.length === 0 ? (
                  <span className={HELP}>{t('studio:translations.fill.terms.none', 'None yet. Add a name to keep as it is, or a word to translate one way.')}</span>
                ) : null}
                {shownTerms.keep.map((word) => (
                  <Term
                    key={`keep:${word}`}
                    removeLabel={t('studio:translations.fill.terms.remove', 'Remove {term}', { term: word })}
                    onRemove={editingTerms ? () => setTerms({ ...shownTerms, keep: shownTerms.keep.filter((one) => one !== word) }) : undefined}
                  >
                    <Lock aria-label={t('studio:translations.fill.terms.kept', 'kept as it is')} className="size-3 text-fg-subtle" />
                    <span dir="auto">{word}</span>
                  </Term>
                ))}
                {shownTerms.map.map((one) => (
                  <Term
                    key={`map:${one.from}`}
                    removeLabel={t('studio:translations.fill.terms.remove', 'Remove {term}', { term: one.from })}
                    onRemove={editingTerms ? () => setTerms({ ...shownTerms, map: shownTerms.map.filter((other) => other.from !== one.from) }) : undefined}
                  >
                    <span lang="en" dir="ltr">
                      {one.from}
                    </span>
                    <ArrowRight aria-label={t('studio:translations.fill.terms.becomes', 'becomes')} className="size-3 text-fg-subtle rtl:-scale-x-100" />
                    <span lang={tag} dir="auto">
                      {one.to}
                    </span>
                  </Term>
                ))}
              </div>
              {editingTerms ? <TermsEditor terms={shownTerms} language={languageName} onChange={setTerms} /> : null}
            </div>

            <div role="group" aria-label={t('studio:translations.fill.estimate', 'Estimate')} className="grid grid-cols-4 overflow-hidden rounded-[12px] border border-border-strong bg-surface" data-testid="fill-estimate">
              <Figure
                k={t('studio:translations.fill.words', 'Words')}
                v={num(data.words)}
                s={t('studio:translations.fill.batches', 'In about {n, plural, one {# batch} other {# batches}}', { n: data.batches })}
                testId="fill-words"
              />
              <Figure k={t('studio:translations.fill.in', 'Tokens in')} v={`≈ ${num(data.tokensIn)}`} s={t('studio:translations.fill.inNote', 'The English, sent as data')} />
              <Figure
                k={t('studio:translations.fill.out', 'Tokens out')}
                v={`≈ ${num(data.tokensOut)}`}
                s={data.thinking > 0 ? t('studio:translations.fill.thinking', 'Plus up to {n} thinking room, as far as it is used', { n: num(data.thinking) }) : t('studio:translations.fill.outNote', 'The answers')}
              />
              {data.price === null ? (
                <Figure
                  k={t('studio:translations.fill.about', 'About')}
                  v={t('studio:translations.fill.tokensOnly', 'Tokens only')}
                  s={t('studio:translations.fill.noPrice', '{model} has no list price here', { model: modelName(data.connection?.model ?? null, null) })}
                  accent
                  testId="fill-price"
                />
              ) : (
                <Figure k={t('studio:translations.fill.about', 'About')} v={usd(data.price.usd)} s={priceNote(data.price)} accent testId="fill-price" />
              )}
            </div>

            <div className="grid grid-cols-[180px_minmax(0,1fr)] items-start gap-3">
              <label className={cn(LABEL, 'flex flex-col gap-1.5')}>
                {t('studio:translations.fill.capLabel', 'Stop at')}
                <span className="flex items-center gap-1.5 font-normal">
                  <input
                    inputMode="numeric"
                    value={capValue}
                    readOnly={!gate.mayChoose}
                    aria-invalid={capError}
                    aria-describedby="fill-cap-help"
                    onChange={(event) => setCapText(event.target.value)}
                    className={cn(
                      'min-h-[34px] w-[110px] rounded-[9px] border bg-surface px-2.5 font-mono text-[12.5px] font-medium text-fg outline-none focus:border-accent read-only:bg-surface-2 read-only:text-fg-muted',
                      capError ? 'border-danger' : 'border-border-strong',
                    )}
                    data-testid="fill-cap"
                  />
                  <span className={HELP}>{t('studio:translations.fill.tokens', 'tokens')}</span>
                </span>
              </label>
              <p id="fill-cap-help" className={cn(HELP, 'pt-[22px]')}>
                {capError
                  ? t('studio:translations.fill.capBad', 'Write a whole number of tokens from {min} to {max}.', { min: num(CAP_MIN), max: num(CAP_MAX) })
                  : gate.mayChoose
                    ? t('studio:translations.fill.capHelp', 'Each call reserves its tokens before it starts, so a run passes the cap by one batch at most: about {n} tokens.', { n: num(data.cap.overspend) })
                    : t('studio:translations.fill.capHelpLimit', 'Your limit for one run. Each call reserves its tokens before it starts, so a run passes the limit by one batch at most: about {n} tokens.', { n: num(data.cap.overspend) })}
              </p>
            </div>

            <div className="flex flex-col gap-1.5" data-testid="fill-checks">
              {data.cap.overLimit ? (
                <CheckLine tone="warn" icon={TriangleAlert} testId="fill-over-limit">
                  {t('studio:translations.fill.overLimit', 'This fill needs about {need} tokens: more than your {limit}. Untick a part and fill it in a second run, or ask for a higher limit.', {
                    need: num(data.cap.suggested),
                    limit: num(data.cap.tokens),
                  })}
                </CheckLine>
              ) : null}
              {room === undefined ? null : room.ok ? (
                <CheckLine tone="ok" icon={CircleCheck}>
                  {t('studio:translations.fill.room', 'Fits the room left for {language} edits: about {need} KB of the {left} KB left.', { language: languageName, need: kb(room.expectedBytes), left: kb(roomLeft) })}
                </CheckLine>
              ) : (
                <CheckLine tone="warn" icon={TriangleAlert}>
                  {t('studio:translations.fill.roomShort', 'Needs about {need} KB, more than the {left} KB left for {language} edits: the run stops when the room runs out.', { language: languageName, need: kb(room.expectedBytes), left: kb(roomLeft) })}
                </CheckLine>
              )}
              {data.checks.allowance.operator ? (
                data.checks.allowance.ok ? (
                  <CheckLine tone="ok" icon={CircleCheck}>
                    {t('studio:translations.fill.allowance', 'The server’s AI allowance has about {n} tokens left.', { n: num(data.checks.allowance.left ?? 0) })}
                  </CheckLine>
                ) : (
                  <CheckLine tone="warn" icon={TriangleAlert}>
                    {t('studio:translations.fill.allowanceShort', 'The server’s AI allowance has about {n} tokens left, less than this fill needs: the run stops when it runs out.', { n: num(data.checks.allowance.left ?? 0) })}
                  </CheckLine>
                )
              ) : null}
              {data.checks.drafts.shown ? (
                <CheckLine tone="warn" icon={TriangleAlert}>
                  {t('studio:translations.fill.draftsShown', 'Customers see {language}’s AI drafts as soon as they are written: Languages › Show AI drafts to customers is on.', { language: languageName })}
                </CheckLine>
              ) : (
                <CheckLine tone="ok" icon={EyeOff}>
                  {t('studio:translations.fill.draftsHidden', 'Drafts stay hidden from customers until a person approves them (Languages › Show AI drafts to customers).')}
                </CheckLine>
              )}
            </div>
          </>
        )}
        {start.isError ? (
          <p role="alert" className="text-[12.5px] font-semibold text-danger" data-testid="fill-start-error">
            {start.error instanceof Error ? start.error.message : t('studio:translations.failed', 'That didn’t work. Try again.')}
          </p>
        ) : null}
      </ModalBody>
      <ModalFooter className="flex flex-wrap items-center gap-2.5">
        <span className="min-w-[220px] flex-1 text-[12px] leading-[1.5] text-fg-muted">
          {t('studio:translations.fill.foot', 'Runs in the background in small batches. Pause or cancel it any time; undo removes the whole run.')}
        </span>
        <Button variant="secondary" disabled={start.isPending} onClick={props.onClose}>
          {t('studio:translations.cancel', 'Cancel')}
        </Button>
        <Button className="gap-[7px]" disabled={startDisabled} loading={start.isPending} onClick={() => start.mutate()} data-testid="fill-start">
          <Sparkles aria-hidden="true" className="size-[15px]" />
          {t('studio:translations.fill.start', 'Start filling · {n, plural, one {# word} other {# words}}', { n: data?.words ?? 0 })}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
