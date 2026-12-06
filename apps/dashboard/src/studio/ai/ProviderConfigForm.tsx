// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The AI-provider configuration form — provider choice, base URL, model, the
 * write-only API key, Save and Test connection.
 *
 * ONE FORM, TWO HOSTS. Settings → AI (`StudioAiPage`) has always rendered
 * it; the connect wizard's "Enrich with AI" step renders the same component
 * inline, so an operator who lands there with no provider configured can set one
 * up without leaving the wizard and losing the section toggles, locales and
 * sampling opt-in they have already chosen. It is extracted rather than copied
 * for the obvious reason: a fix to the key contract, the model list or the test
 * button has to reach both places, and a second copy is a second thing to forget.
 *
 * The API key is WRITE-ONLY end to end: `getConfig` only ever returns
 * `apiKeySet` + `apiKeyLast4`, `putConfig` sends a key but no reply echoes
 * it, so the raw key never lives in this component's state after a save.
 *
 * Seed patterns: `API Keys.dc.html` (write-only key entry → masked
 * `sk-…last4` + Replace) and `Integrations.dc.html` (provider connect cards).
 * RBAC is enforced by the hosts' route guards and again by every
 * `/api/v1/llm/*` route — Editors/Viewers never reach either surface.
 */
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import { getFormatters } from '@adminium/i18n';
import { CheckCircle2, PlugZap } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  FormField,
  IconTile,
  Input,
  MonoText,
  RadioCard,
  RadioGroup,
  Select,
  Spinner,
  Tag,
} from '@adminium/ui';

import { bootstrapQuery } from '../../app/bootstrap.js';
import { providerFailureOf } from '../../assistant/api.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { OffByOperatorNote, OffByOperatorTip, offByOperatorText, offByOperatorWords } from '../../settings/OffByOperator.js';
import { isLocked, SetByOperatorChip } from '../../settings/SetByOperator.js';
import { useCommonWords } from '../../i18n/commonWords.js';
import {
  aiApi,
  type LlmConfig,
  type LlmAssistantTestResult,
  type LlmConfigTestResult,
  type LlmModelInfo,
} from './api.js';
import {
  CONFIGURABLE_PROVIDERS,
  isConfigurableProvider,
  providerCatalogEntry,
  type ConfigurableProvider,
} from './providerCatalog.js';

// ── Queries ──────────────────────────────────────────────────────────────────

/** The one config cache key. The assistant card writes the same row, so it reads it too. */
export const CONFIG_QUERY_KEY = ['llm', 'config'] as const;

/**
 * The provider config, held under one key both hosts share: Settings suspends
 * on it, the wizard's inline panel reads it without suspending, and a save from
 * either seeds the other.
 */
export function aiConfigQuery() {
  return queryOptions({ queryKey: CONFIG_QUERY_KEY, queryFn: () => aiApi.getConfig() });
}

/** Locale-bound Intl formatters, test-safe (ConnectionsHub precedent). */
function fmt() {
  return getFormatters(getI18nInstance()?.language ?? 'en-US');
}

// ── Provider display copy ──────────────────────────────────────────────────────

function providerLabel(id: ConfigurableProvider): string {
  switch (id) {
    case 'anthropic':
      return t('studio:settingsAi.provider.anthropic.label', 'Anthropic');
    case 'openai':
      return t('studio:settingsAi.provider.openai.label', 'OpenAI');
    case 'openai-compatible':
      return t('studio:settingsAi.provider.openaiCompatible.label', 'OpenAI-compatible');
    case 'ollama':
      return t('studio:settingsAi.provider.ollama.label', 'Ollama (local)');
  }
}

function providerDescription(id: ConfigurableProvider): string {
  switch (id) {
    case 'anthropic':
      return t('studio:settingsAi.provider.anthropic.desc', 'Claude models via the Anthropic API.');
    case 'openai':
      return t('studio:settingsAi.provider.openai.desc', 'GPT models via the OpenAI API.');
    case 'openai-compatible':
      return t(
        'studio:settingsAi.provider.openaiCompatible.desc',
        'Any endpoint that speaks the OpenAI wire format — Groq, Together, vLLM, LM Studio.',
      );
    case 'ollama':
      return t('studio:settingsAi.provider.ollama.desc', 'Models run through your own Ollama — no key.');
  }
}

// ── Provider config panel ──────────────────────────────────────────────────────

interface DraftState {
  provider: ConfigurableProvider;
  model: string;
  baseUrl: string;
  /** Non-empty ⇒ the user typed a new key to store; empty ⇒ keep the stored one. */
  keyDraft: string;
  /** Whether the key input is shown even though a key is already stored. */
  replacingKey: boolean;
}

function initialDraft(provider: ConfigurableProvider, config: LlmConfig): DraftState {
  const entry = providerCatalogEntry(provider);
  const savedForProvider = config.provider === provider;
  return {
    provider,
    model: savedForProvider ? (config.model ?? '') : '',
    baseUrl: savedForProvider ? (config.baseUrl ?? entry.baseUrlDefault ?? '') : (entry.baseUrlDefault ?? ''),
    keyDraft: '',
    replacingKey: false,
  };
}

export interface ProviderConfigFormProps {
  config: LlmConfig;
  /** False on an air-gapped install: the form stays, and says why a key buys nothing. */
  networkAllowed: boolean;
  /**
   * Where this form sits in its host's outline. Settings renders it as a
   * top-level section (`2`, the default); the connect wizard renders it under
   * the step's own "Enrich with AI" heading, so there it is `3` and the
   * per-provider card below follows one level down.
   */
  headingLevel?: 2 | 3;
  /**
   * The assistant's name, where this form may offer to test the saved model
   * with it (Settings). Left out in the connect wizard: there the question is
   * whether enrichment can reach a model at all, and the assistant has not
   * been met yet.
   */
  assistantName?: string;
}

export function ProviderConfigForm({
  config,
  networkAllowed,
  headingLevel = 2,
  assistantName,
}: ProviderConfigFormProps): ReactNode {
  const SectionHeading = headingLevel === 3 ? 'h3' : 'h2';
  const CardHeading = headingLevel === 3 ? 'h4' : 'h3';
  const queryClient = useQueryClient();
  const toasts = useAppToasts();

  const initialProvider: ConfigurableProvider | null = isConfigurableProvider(config.provider)
    ? config.provider
    : null;
  const [draft, setDraft] = useState<DraftState | null>(() =>
    initialProvider === null ? null : initialDraft(initialProvider, config),
  );

  const entry = draft === null ? null : providerCatalogEntry(draft.provider);
  const savedForSelected = draft !== null && config.provider === draft.provider;
  const hasStoredKey = savedForSelected && config.apiKeySet;

  // Live model list only reflects the *saved* provider (the API has no provider
  // param), so gate the fetch on the selection matching what is persisted.
  const modelsQuery = useQuery({
    queryKey: ['llm', 'models', config.provider] as const,
    queryFn: () => aiApi.listModels(),
    enabled: savedForSelected && entry !== null && !entry.freeTextModel,
    staleTime: 5 * 60_000,
  });

  const remoteModel = draft !== null && draft.provider === 'ollama' && isRemoteOllamaModel(draft.model, savedForSelected ? modelsQuery.data?.models : undefined);

  const saveMutation = useMutation({
    mutationFn: (next: DraftState) => {
      const catalog = providerCatalogEntry(next.provider);
      return aiApi.putConfig({
        provider: next.provider,
        model: next.model.trim() === '' ? null : next.model.trim(),
        baseUrl: catalog.baseUrl === 'none' ? null : next.baseUrl.trim() === '' ? null : next.baseUrl.trim(),
        // Only send the key when the user typed one; never for keyless providers.
        ...(catalog.key !== 'none' && next.keyDraft.length > 0 ? { apiKey: next.keyDraft } : {}),
      });
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(CONFIG_QUERY_KEY, saved);
      void queryClient.invalidateQueries({ queryKey: ['llm', 'models'] });
      // `bootstrap.llm.enabled` is "an admin has set llm.provider" (the server's
      // bootstrap handler reads the same settings row this PUT just wrote), and
      // it is what the ⌘K "Ask AI" affordance and the wizard's provider card
      // gate on. Held at `staleTime: Infinity`, so nothing refetches it on its
      // own: without this line the card the operator just enabled stays grey
      // until a reload — which is the whole point of the inline host.
      void queryClient.invalidateQueries({ queryKey: bootstrapQuery().queryKey });
      // Drop the raw key from local state the instant it is stored.
      setDraft((prev) => (prev === null ? prev : { ...prev, keyDraft: '', replacingKey: false }));
      toasts.push({ variant: 'success', title: t('studio:settingsAi.saved', 'AI provider saved') });
    },
    onError: (cause: unknown) => {
      toasts.push({
        variant: 'error',
        title: offByOperatorText(cause) ?? t('studio:settingsAi.saveFailed', 'Could not save the AI provider. Try again.'),
      });
    },
  });

  // Trial mode: a provider reached at an address of one's own, and the address itself, are the operator's to allow.
  // The words below are the deferred `operatorSwitches` group: in before this paints.
  useCommonWords();
  const customOff = isLocked(config.locks?.customProviders);
  const baseUrlOff = isLocked(config.locks?.baseUrl);
  const offByOperator = (provider: string): boolean => customOff && (provider === 'openai-compatible' || provider === 'ollama');
  const customReason = offByOperatorWords('customAiProviders');

  const testMutation = useMutation({ mutationFn: () => aiApi.testConfig() });
  const assistantTest = useMutation({ mutationFn: () => aiApi.testAssistant() });

  function selectProvider(provider: ConfigurableProvider): void {
    if (offByOperator(provider)) return;
    setDraft(initialDraft(provider, config));
    testMutation.reset();
    assistantTest.reset();
  }

  function patch(partial: Partial<DraftState>): void {
    setDraft((prev) => (prev === null ? prev : { ...prev, ...partial }));
    testMutation.reset();
    assistantTest.reset();
  }

  // Derived validity + dirtiness.
  const derived = useMemo(() => {
    if (draft === null || entry === null) return { valid: false, dirty: false };
    const modelOk = draft.model.trim().length > 0;
    const baseUrlOk = entry.baseUrl !== 'required' || draft.baseUrl.trim().length > 0;
    const keyOk =
      entry.key !== 'required' || draft.keyDraft.length > 0 || (hasStoredKey && !draft.replacingKey);
    const valid = modelOk && baseUrlOk && keyOk;

    const baseUrlDefault = entry.baseUrlDefault ?? '';
    const savedBaseUrl = savedForSelected ? (config.baseUrl ?? baseUrlDefault) : baseUrlDefault;
    const dirty =
      config.provider !== draft.provider ||
      draft.model.trim() !== (savedForSelected ? (config.model ?? '') : '') ||
      draft.baseUrl.trim() !== savedBaseUrl.trim() ||
      draft.keyDraft.length > 0;
    return { valid, dirty };
  }, [draft, entry, hasStoredKey, savedForSelected, config]);

  const canTest = savedForSelected && !derived.dirty && (config.model ?? '') !== '';

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <SectionHeading className="text-section text-fg">
            {t('studio:settingsAi.provider.heading', 'AI provider')}
          </SectionHeading>
          {/* LLM row: provider-API mode is "Available,
              LABELED". The wizard gives the label its words. It rides beside the
              heading in every runtime, not just desktop — the direct path needs
              the internet on a self-host too, and a self-host admin choosing
              between the two paths deserves the same fact. */}
          <Tag>{t('studio:settingsAi.provider.requiresNetwork', 'Requires internet & an API key')}</Tag>
        </div>
        <p className="mt-0.5 text-body-sm text-fg-muted">
          {t(
            'studio:settingsAi.provider.subtitle',
            'Choose how Adminium reaches a model to enrich your schema. Keys are stored encrypted and never shown again.',
          )}
        </p>
      </div>

      {/* A model the server's environment names, with nothing saved here: the one in use, so it can be tested
          like a saved one (the routes fall back to it). Saving a provider below takes its place. */}
      {config.provider === null && config.environment?.inUse === true && config.environment.selected !== null ? (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4" data-testid="ai-environment-model">
          <p className="m-0 text-body-sm text-fg">
            {t('studio:settingsAi.environment.inUse', 'This server uses {model}, set in its environment. A provider saved below takes its place.', {
              model: config.environment.selected,
            })}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" disabled={testMutation.isPending} loading={testMutation.isPending} onClick={() => testMutation.mutate()}>
              {t('studio:settingsAi.test', 'Test connection')}
            </Button>
            {assistantName === undefined ? null : (
              <Button variant="secondary" disabled={assistantTest.isPending} loading={assistantTest.isPending} onClick={() => assistantTest.mutate()}>
                {t('studio:settingsAi.assistantTest.button', 'Test {name} with this model', { name: assistantName })}
              </Button>
            )}
          </div>
          <TestResult mutation={testMutation} />
          {assistantName === undefined ? null : <AssistantTestResult mutation={assistantTest} name={assistantName} />}
        </div>
      ) : null}

      {/* Never hide, always explain (`Empty States.dc.html`): an
          air-gapped install keeps the whole form visible and readable, and says
          why saving a key here would buy nothing. The copy-paste round-trip
          below is the path that works, and still does. */}
      {networkAllowed ? null : (
        <Alert
          tone="info"
          title={t('studio:settingsAi.provider.networkDisabledTitle', 'Direct AI providers are turned off on this install')}
          body={t(
            'studio:settingsAi.provider.networkDisabledBody',
            'This Adminium is configured with no outbound internet access, so it cannot reach a provider API. Use the copy-paste round-trip below — it needs no key and no network.',
          )}
        />
      )}

      <RadioGroup
        aria-label={t('studio:settingsAi.provider.heading', 'AI provider')}
        value={draft?.provider ?? ''}
        onValueChange={(next) => selectProvider(next as ConfigurableProvider)}
        className="grid gap-2.5 sm:grid-cols-2"
      >
        {CONFIGURABLE_PROVIDERS.map((id) => {
          const providerEntry = providerCatalogEntry(id);
          const Icon = providerEntry.icon;
          const isActive = config.provider === id;
          const off = offByOperator(id);
          return (
            <OffByOperatorTip key={id} off={off} reason={customReason}>
              <RadioCard
                value={id}
                title={providerLabel(id)}
                description={providerDescription(id)}
                icon={<Icon />}
                {...(off ? { 'aria-disabled': true, 'aria-describedby': 'settings-ai-custom-off', className: 'cursor-not-allowed opacity-50 hover:border-border-strong' } : {})}
                {...(isActive
                  ? {
                      trailing: (
                        <Badge tone="pos">{t('studio:settingsAi.provider.active', 'Active')}</Badge>
                      ),
                    }
                  : off
                    ? { trailing: <SetByOperatorChip /> }
                    : {})}
              />
            </OffByOperatorTip>
          );
        })}
      </RadioGroup>
      {customOff ? <OffByOperatorNote id="settings-ai-custom-off" reason={customReason} /> : null}

      {draft !== null && entry !== null ? (
        <Card>
          <CardHeader className="flex items-center gap-3">
            <IconTile tone="accent" size="md" icon={<PlugZap />} />
            <div className="min-w-0 flex-1">
              <CardHeading className="text-section text-fg">
                {t('studio:settingsAi.configure.heading', 'Configure {provider}', {
                  provider: providerLabel(draft.provider),
                })}
              </CardHeading>
              <p className="text-caption text-fg-subtle">
                {providerDescription(draft.provider)}
              </p>
            </div>
          </CardHeader>
          <CardBody className="flex flex-col gap-4">
            {entry.baseUrl !== 'none' ? (
              <FormField
                label={t('studio:settingsAi.field.baseUrl', 'Base URL')}
                required={entry.baseUrl === 'required'}
                helper={
                  entry.baseUrl === 'optional'
                    ? t('studio:settingsAi.field.baseUrlOptional', 'Leave as-is unless Ollama runs on another host.')
                    : t('studio:settingsAi.field.baseUrlHelper', 'The endpoint root that serves /chat/completions.')
                }
              >
                <Input
                  mono
                  value={draft.baseUrl}
                  readOnly={baseUrlOff}
                  {...(baseUrlOff ? { 'aria-disabled': true, 'aria-describedby': 'settings-ai-address-off' } : {})}
                  onChange={(event) => {
                    if (!baseUrlOff) patch({ baseUrl: event.currentTarget.value });
                  }}
                  placeholder={entry.baseUrlPlaceholder ?? ''}
                  autoComplete="off"
                  spellCheck={false}
                />
              </FormField>
            ) : null}
            {entry.baseUrl !== 'none' && baseUrlOff ? <OffByOperatorNote id="settings-ai-address-off" reason={offByOperatorWords('aiBaseUrl')} /> : null}

            <ModelField
              draft={draft}
              savedForSelected={savedForSelected}
              liveModels={savedForSelected ? modelsQuery.data?.models : undefined}
              liveSource={savedForSelected ? modelsQuery.data?.source : undefined}
              loadingModels={modelsQuery.isFetching}
              onChange={(model) => patch({ model })}
            />

            {entry.key !== 'none' ? (
              <KeyField
                config={config}
                draft={draft}
                hasStoredKey={hasStoredKey}
                optional={entry.key === 'optional'}
                onEnterReplace={() => patch({ replacingKey: true })}
                onChange={(keyDraft) => patch({ keyDraft })}
              />
            ) : (
              <Alert
                tone={remoteModel ? 'warn' : 'info'}
                data-testid={remoteModel ? 'ollama-remote-model' : 'ollama-local-model'}
                title={t('studio:settingsAi.field.noKeyTitle', 'No API key needed')}
                body={
                  remoteModel
                    ? t(
                        'studio:settingsAi.field.noKeyRemoteBody',
                        'This is an Ollama cloud model: Ollama runs it on its own servers, so what the model is given leaves this machine.',
                      )
                    : t('studio:settingsAi.field.noKeyBody', 'Ollama runs locally, so nothing leaves this machine.')
                }
              />
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button
                disabled={!derived.valid || !derived.dirty || saveMutation.isPending}
                loading={saveMutation.isPending}
                onClick={() => draft !== null && saveMutation.mutate(draft)}
              >
                {t('studio:settingsAi.save', 'Save provider')}
              </Button>
              <Button
                variant="secondary"
                disabled={!canTest || testMutation.isPending}
                loading={testMutation.isPending}
                onClick={() => testMutation.mutate()}
              >
                {t('studio:settingsAi.test', 'Test connection')}
              </Button>
              {assistantName === undefined ? null : (
                <Button
                  variant="secondary"
                  data-testid="assistant-model-test"
                  disabled={!canTest || assistantTest.isPending}
                  loading={assistantTest.isPending}
                  onClick={() => assistantTest.mutate()}
                >
                  {t('studio:settingsAi.assistantTest.button', 'Test {name} with this model', { name: assistantName })}
                </Button>
              )}
              {!canTest && draft.provider === config.provider ? (
                <span className="text-caption text-fg-subtle">
                  {t('studio:settingsAi.testHintDirty', 'Save your changes before testing.')}
                </span>
              ) : null}
            </div>

            <TestResult mutation={testMutation} />
            {assistantName === undefined ? null : <AssistantTestResult mutation={assistantTest} name={assistantName} />}
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

// ── Model field ────────────────────────────────────────────────────────────────

function ModelField({
  draft,
  savedForSelected,
  liveModels,
  liveSource,
  loadingModels,
  onChange,
}: {
  draft: DraftState;
  savedForSelected: boolean;
  liveModels: readonly LlmModelInfo[] | undefined;
  liveSource: 'live' | 'static' | undefined;
  loadingModels: boolean;
  onChange: (model: string) => void;
}): ReactNode {
  const entry = providerCatalogEntry(draft.provider);
  const options = savedForSelected && liveModels && liveModels.length > 0 ? liveModels : entry.staticModels;
  const useSelect = !entry.freeTextModel && options.length > 0;

  // Keep the persisted model selectable even if the live list has dropped it.
  const optionIds = new Set(options.map((m) => m.id));
  const extra: LlmModelInfo[] =
    draft.model.trim() !== '' && !optionIds.has(draft.model.trim())
      ? [{ id: draft.model.trim(), label: draft.model.trim() }]
      : [];

  return (
    <FormField
      label={t('studio:settingsAi.field.model', 'Model')}
      required
      helper={
        entry.freeTextModel
          ? t('studio:settingsAi.field.modelFreeText', 'Enter the exact model id your endpoint serves.')
          : useSelect && savedForSelected && liveSource === 'live'
            ? t('studio:settingsAi.field.modelLive', 'Loaded live from the provider.')
            : t('studio:settingsAi.field.modelStatic', 'A known-good list; type a custom id after saving to refresh it.')
      }
      {...(loadingModels ? { tag: <Tag>{t('studio:settingsAi.field.modelLoading', 'Loading…')}</Tag> } : {})}
    >
      {useSelect ? (
        <Select
          mono
          value={draft.model}
          onChange={(event) => onChange(event.currentTarget.value)}
          aria-label={t('studio:settingsAi.field.model', 'Model')}
        >
          <option value="">{t('studio:settingsAi.field.modelPlaceholder', 'Select a model…')}</option>
          {[...extra, ...options].map((model) => (
            <option key={model.id} value={model.id}>
              {model.label}
            </option>
          ))}
        </Select>
      ) : (
        <Input
          mono
          value={draft.model}
          onChange={(event) => onChange(event.currentTarget.value)}
          placeholder={entry.freeTextModel ? 'llama-3.1-70b' : ''}
          autoComplete="off"
          spellCheck={false}
        />
      )}
    </FormField>
  );
}

// ── Key field (write-only) ─────────────────────────────────────────────────────

function KeyField({
  config,
  draft,
  hasStoredKey,
  optional,
  onEnterReplace,
  onChange,
}: {
  config: LlmConfig;
  draft: DraftState;
  hasStoredKey: boolean;
  optional: boolean;
  onEnterReplace: () => void;
  onChange: (keyDraft: string) => void;
}): ReactNode {
  // A key is already stored for this provider and the user has not chosen to
  // replace it: show the masked tail, never a value we could leak.
  if (hasStoredKey && !draft.replacingKey) {
    return (
      <FormField
        label={t('studio:settingsAi.field.key', 'API key')}
        helper={t('studio:settingsAi.field.keyStored', 'Stored encrypted. Replace it to use a different key.')}
      >
        <div className="flex items-center gap-2">
          <MonoText
            data-testid="stored-key-mask"
            className="rounded-md border border-border bg-surface-2 px-2.5 py-1.5 text-body-sm text-fg"
          >
            {t('studio:settingsAi.field.keyMask', 'sk-…{last4}', { last4: config.apiKeyLast4 ?? '' })}
          </MonoText>
          <Button variant="secondary" size="sm" onClick={onEnterReplace}>
            {t('studio:settingsAi.field.keyReplace', 'Replace key')}
          </Button>
        </div>
      </FormField>
    );
  }

  return (
    <FormField
      label={t('studio:settingsAi.field.key', 'API key')}
      required={!optional}
      helper={
        optional
          ? t('studio:settingsAi.field.keyOptional', 'Optional — some endpoints need no key.')
          : t('studio:settingsAi.field.keyWriteOnly', 'Write-only: once saved it is never shown again.')
      }
    >
      <Input
        type="password"
        value={draft.keyDraft}
        onChange={(event) => onChange(event.currentTarget.value)}
        placeholder={providerCatalogEntry(draft.provider).keyPlaceholder ?? ''}
        autoComplete="off"
        spellCheck={false}
      />
    </FormField>
  );
}

// ── Test-connection result ──────────────────────────────────────────────────────

/**
 * What the assistant's own test found. A model can pass the connection test
 * above and fail this one: it answers, but not in the format the assistant
 * reads, or without using a tool it was given.
 */
function AssistantTestResult({
  mutation,
  name,
}: {
  mutation: UseMutationResult<LlmAssistantTestResult, unknown, void>;
  name: string;
}): ReactNode {
  if (mutation.isPending) {
    return (
      <div className="flex items-center gap-2 text-body-sm text-fg-muted" role="status">
        <Spinner size="sm" />
        {t('studio:settingsAi.assistantTest.running', 'Asking the model to use one of {name}’s tools…', { name })}
      </div>
    );
  }
  if (mutation.isError) {
    return <Alert tone="danger" role="alert" title={t('studio:settingsAi.assistantTest.error', 'The test could not be run. Try again.')} />;
  }
  const result = mutation.data;
  if (result === undefined) return null;
  if (result.ok) {
    return (
      <div
        role="status"
        data-testid="assistant-model-test-ok"
        className="flex items-center gap-2 rounded-lg border border-pos/30 bg-pos-soft px-3 py-2 text-body-sm text-fg"
      >
        <CheckCircle2 className="size-4 shrink-0 text-pos" aria-hidden="true" />
        <span>
          {t('studio:settingsAi.assistantTest.ok', 'This model can run {name}. {rounds, plural, one {# round} other {# rounds}}, {latency} ms.', {
            name,
            rounds: result.rounds,
            latency: fmt().number(result.latencyMs),
          })}
        </span>
      </div>
    );
  }
  return <Alert tone="warn" role="alert" data-testid="assistant-model-test-failed" title={assistantTestFailure(result, name)} />;
}

/**
 * Whether an Ollama model runs somewhere other than this machine. Ollama's own
 * list says so (`remote`); for a name not in the list yet (typed, not saved),
 * its cloud models are the ones named `…:cloud` or `…-cloud`.
 */
export function isRemoteOllamaModel(model: string, live: readonly LlmModelInfo[] | undefined): boolean {
  const name = model.trim();
  if (name === '') return false;
  const listed = live?.find((entry) => entry.id === name);
  return listed !== undefined ? listed.remote === true : /[:-]cloud$/i.test(name);
}

/** One literal key a kind, so each sentence is in the catalogue and none is built from parts. */
function assistantTestFailure(result: LlmAssistantTestResult, name: string): string {
  switch (result.failure) {
    case 'no-tool':
      return t(
        'studio:settingsAi.assistantTest.noTool',
        'This model answered without using the tool it was given. {name} would guess instead of reading your data. Choose another model.',
        { name },
      );
    case 'wrong-value':
      return t('studio:settingsAi.assistantTest.wrongValue', 'This model used the tool and then reported something else. Choose another model.');
    case 'provider':
      // The two a person can act on are worded; the provider's own text follows them.
      if (providerFailureOf(result.code) === 'unreachable') {
        return t('studio:settingsAi.assistantTest.unreachable', 'Nothing answers at the model’s address. Check that it is running. ({message})', { message: result.message ?? '' });
      }
      if (providerFailureOf(result.code) === 'no-model') {
        return t('studio:settingsAi.assistantTest.noModel', 'The model is not there: its provider does not have it. Choose another model. ({message})', { message: result.message ?? '' });
      }
      return t('studio:settingsAi.assistantTest.provider', 'The model did not answer: {message}', { message: result.message ?? '' });
    default:
      return t('studio:settingsAi.assistantTest.format', 'This model answers, but not in the way {name} needs. Choose another model.', { name });
  }
}

function TestResult({
  mutation,
}: {
  mutation: UseMutationResult<LlmConfigTestResult, unknown, void>;
}): ReactNode {
  if (mutation.isPending) {
    return (
      <div className="flex items-center gap-2 text-body-sm text-fg-muted" role="status">
        <Spinner size="sm" />
        {t('studio:settingsAi.testing', 'Pinging the provider…')}
      </div>
    );
  }
  if (mutation.isError) {
    return (
      <Alert
        tone="danger"
        role="alert"
        title={t('studio:settingsAi.testError', 'Test failed')}
        body={t('studio:settingsAi.testErrorBody', 'Could not reach the provider. Check the key and base URL.')}
      />
    );
  }
  const result = mutation.data;
  if (result === undefined) return null;

  if (result.ok) {
    const latency = result.latencyMs === null ? '—' : fmt().number(result.latencyMs);
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-lg border border-pos/30 bg-pos-soft px-3 py-2 text-body-sm text-fg"
      >
        <CheckCircle2 className="size-4 shrink-0 text-pos" aria-hidden="true" />
        <span>
          {t('studio:settingsAi.testOk', 'Connected to {model} in {latency} ms', {
            model: result.model ?? t('studio:settingsAi.testUnknownModel', 'the provider'),
            latency,
          })}
        </span>
      </div>
    );
  }

  return (
    <Alert
      tone="danger"
      role="alert"
      title={t('studio:settingsAi.testError', 'Test failed')}
      body={result.error?.message ?? t('studio:settingsAi.testErrorBody', 'Could not reach the provider. Check the key and base URL.')}
    />
  );
}

