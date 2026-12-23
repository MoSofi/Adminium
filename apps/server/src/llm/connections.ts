// SPDX-License-Identifier: MIT
/**
 * The models this instance can call, and the one place that resolves them.
 *
 * A connection is a provider with what it needs to be reached. There are two
 * kinds: the one saved in Settings → AI (the database: one provider, its key
 * encrypted), and the ones the environment names (`ADMINIUM_AI_*`: one per
 * provider). Everything that calls a model asks here, so three rules hold
 * everywhere instead of in whichever path remembered them:
 *
 *   - the address is checked before it is dialled, whichever path asks;
 *   - with network features off, only a local model is called;
 *   - a key is read where the call is made and returned to nobody.
 *
 * The page assistant and the enrichment runs use the database's connection
 * when one is saved, and fall back to the environment's selected model when
 * none is. The Designer names the connection it wants.
 */
import {
  canBuild,
  compatiblePictures,
  geminiPictures,
  openAiPictures,
  PictureError,
  readsImages as readsImagesProbe,
  createProviderClient,
  createProviderRunner,
  DEFAULT_MAX_OUTPUT_TOKENS,
  ProviderError,
  setOutboundFetch,
  type CanBuild,
  type LlmKeyCrypto,
  type PictureMaker,
  type PictureMakerKind,
  type ModelInfo,
  type ProviderClient,
  type ProviderConfig,
  type ProviderId,
  type ProviderRunner,
} from '@adminium/llm';
import type { SettingsRepo } from '@adminium/meta';
import { createHash } from 'node:crypto';

import { guardOutboundUrl } from '../connections/dsn.js';
import { ValidationFailedError } from '../errors.js';
import { savedConnectionRefusal, TYPED_ADDRESS_OFF } from '../trial/ai.js';
import { ORDINARY_POLICY, type TrialPolicy } from '../trial/policy.js';
import { OffByOperatorError } from '../trial/refuse.js';
import type { AiEnv, AiEnvName, AiEnvValues } from './ai-env.js';
import type { OperatorAiMeter } from './operator-ai.js';
import { checkedFetch, resolveAndCheck, type ResolveCheckOptions } from './outbound.js';

/** The providers the environment can name. */
export const ENV_PROVIDERS = ['anthropic', 'openai', 'openai-compatible', 'ollama'] as const;

/** An Ollama with no address of its own, under `ADMINIUM_NETWORK_POLICY=strict`: it would be this machine's. */
export const STRICT_LOCAL_OFF = 'This server reaches no model on its own machine or network for you. Give the address of a model on the internet, or use your own key to Anthropic, OpenAI or Google.';
export type EnvProvider = (typeof ENV_PROVIDERS)[number];

export type ConnectionId = 'database' | `env:${EnvProvider}`;

export interface AiConnection {
  id: ConnectionId;
  provider: ProviderId;
  source: 'database' | 'environment';
  baseUrl: string | null;
  hasKey: boolean;
  /** The model this connection uses when none is named, or null. */
  model: string | null;
}

export interface ResolvedClient {
  client: ProviderClient;
  provider: ProviderId;
  model: string;
  baseUrl: string | null;
  maxOutputTokens: number;
}

export interface ResolvedRunner {
  runner: ProviderRunner;
  provider: ProviderId;
  model: string;
  connectionId: ConnectionId;
}

/** Where a picture can be made: a connection that has a picture route, or Gemini's picture-only key. */
export type PictureMakerId = 'database' | 'env:openai' | 'env:openai-compatible' | 'env:ollama' | 'google';

export interface PictureMakerInfo {
  id: PictureMakerId;
  kind: PictureMakerKind;
  /** The service's name as the person reads it: never an address. */
  label: string;
  /** Ollama: made on a machine of the person's, at no charge (a `:cloud` model is not). */
  local: boolean;
}

/**
 * A short fingerprint of what a maker would be called with: its kind, its address and its key. Kept with the
 * choice so a key swapped behind the same connection is noticed. Never sent to a page.
 */
export const pictureKeyHash = (kind: string, baseUrl: string | undefined, apiKey: string | undefined): string =>
  createHash('sha256').update(`${kind}\u0000${baseUrl ?? ''}\u0000${apiKey ?? ''}`).digest('hex').slice(0, 24);

/** The providers of a chat connection that also make pictures. Never `anthropic` (it makes none) and never `adminium-managed` (Adminium would pay). */
const MAKES_PICTURES: readonly string[] = ['openai', 'openai-compatible', 'ollama'];
const PICTURE_LABEL: Readonly<Record<string, string>> = { openai: 'OpenAI', 'openai-compatible': 'Your own server', ollama: 'Ollama', google: 'Google Gemini' };

/** Why no model may be called. */
export type ConnectionRefusal = 'no-provider' | 'network-disabled';

/** What a person typed into the "Add a model" form. A field left out means the saved one. */
export interface ConnectionDraft {
  provider: EnvProvider;
  apiKey?: string | undefined;
  baseUrl?: string | undefined;
  model?: string | undefined;
}

export interface ConnectionTest {
  ok: boolean;
  models: ModelInfo[];
  /** Whether the named model can be built with; null when no model was named or the test did not get that far (a model that could not be asked fails the test). */
  canBuild: Exclude<CanBuild, { reason: 'error' }> | null;
  error: { code: string; message: string } | null;
}

export interface AiConnections {
  list(): Promise<AiConnection[]>;
  find(id: string): Promise<AiConnection | null>;
  /** The connection and model the page assistant and enrichment use, or null. */
  default(): Promise<{ connection: AiConnection; model: string | null } | null>;
  /** The environment's selected model as written (`<provider>/<model>`), or null. */
  selected(): string | null;
  shadowed(): AiEnvName[];
  refusal(connection: AiConnection | null): ConnectionRefusal | null;
  /**
   * A `complete()` client. `provider` picks the connection for a run that recorded which provider it was made for.
   * `purpose: 'build'` (the Designer, the schema assistant): the operator gateway's build key when one is set
   * ({@link AiConnectionsDeps.buildApiKey}).
   */
  client(id: ConnectionId, model?: string | null, opts?: CallPurpose): Promise<ResolvedClient>;
  clientForProvider(provider: ProviderId, model?: string | null, opts?: CallPurpose): Promise<ResolvedClient>;
  runner(id: ConnectionId, model: string, opts?: CallPurpose): Promise<ResolvedRunner>;
  models(id: ConnectionId): Promise<{ models: ModelInfo[]; source: 'live' | 'static' }>;
  /** Try what the form holds, without saving it. */
  test(draft: ConnectionDraft, opts?: { signal?: AbortSignal }): Promise<ConnectionTest>;
  /** Save what the form holds to the project's `.env` and select its model. */
  save(draft: ConnectionDraft & { model: string }): Promise<AiConnection>;
  /** The last `canBuild` verdict for a model, or null when it was never tested in this process. */
  verdict(id: ConnectionId, model: string): CanBuild | null;
  /** Whether a model can be built with: the verdict this process already has, else a round trip, kept. */
  canBuildWith(id: ConnectionId, model: string): Promise<CanBuild>;
  /** Whether a model reads pictures: asked once and kept; null when it could not be asked. */
  readsImages(id: ConnectionId, model: string): Promise<boolean | null>;
  /** The services that can make pictures now, network rule applied. Nothing is called. */
  pictureMakers(): Promise<PictureMakerInfo[]>;
  /** A picture maker, its address checked as every call's is; the key goes into it and nowhere else. Throws `PictureError('config')` when it may not be used. */
  pictureMaker(id: PictureMakerId, model?: string | null): Promise<{ maker: PictureMaker; info: PictureMakerInfo; keyHash: string }>;
  /**
   * Keep (or with `null` take away) an OpenAI or Google key for pictures, where keys can be given here (the desktop's
   * key store, or the project's `.env`), WITHOUT choosing a chat model: a key given for pictures moves nobody's chat.
   */
  savePictureKey(provider: 'openai' | 'google', key: string | null): void;
  readonly envWritable: boolean;
  /** Where a host keeps model keys instead of the project's `.env` (the desktop app), or `null`. */
  keptBy(): 'key-store' | 'plain' | null;
  /** With a host: names the project's `.env` sets that are not used. */
  ignoredEnv(): string[];
  /**
   * Whether calls on this connection (or picture maker) are the operator's: an environment connection whose key or
   * address the server's own environment sets. Those are counted against `ADMINIUM_AI_OPERATOR_BUDGET_TOKENS`, and a
   * Designer turn on one is held to `ADMINIUM_AI_OPERATOR_SCOPE`.
   */
  isOperator(id: string): boolean;
}

/**
 * What a call is for. `build`: a Designer run or the schema assistant (`POST /llm/runs` and its runs), which the
 * operator meters apart (`ADMINIUM_AI_BUILD_API_KEY`). Anything else: `other`, the default.
 */
export interface CallPurpose {
  purpose?: 'build' | 'other' | undefined;
}

export interface AiConnectionsDeps {
  settings: SettingsRepo;
  keyCrypto: LlmKeyCrypto;
  aiEnv: AiEnv;
  networkFeatures: boolean;
  /** `NODE_ENV === 'production'`: the database connection may not point at loopback there. */
  production: boolean;
  /** Refuse private addresses too: a server on the internet running the Designer for others. */
  blockPrivate?: boolean;
  /**
   * `ADMINIUM_NETWORK_POLICY=strict` (implied by trial mode and the hosted profile): an address the person gave, saved
   * or typed into a test, reaches nothing on this server's own network, loopback or private, Ollama's neither. The
   * environment's addresses are the operator's own and stay as they are.
   */
  strictNetwork?: boolean;
  createClient?: (config: ProviderConfig) => ProviderClient;
  createRunner?: (config: ProviderConfig) => ProviderRunner;
  /** A test's own picture makers (a fake): given what the real one would be built with. */
  createPictureMaker?: (kind: PictureMakerKind, opts: { apiKey?: string | undefined; baseUrl?: string | undefined }) => PictureMaker;
  resolve?: ResolveCheckOptions['resolve'];
  /**
   * Trial mode (`trial/policy.ts`): the saved connection may not be a provider
   * reached at an address of the person's own, nor carry one, and a test may
   * not try a typed address. The environment's connections are the
   * operator's, and stay. Default: an ordinary server's.
   */
  policy?: Pick<TrialPolicy, 'allows'> | undefined;
  /**
   * The operator's AI, counted (`llm/operator-ai.ts`): every client, runner and picture maker of a connection the
   * operator set is handed out through it. Absent: nothing is counted.
   */
  operatorAi?: OperatorAiMeter | undefined;
  /**
   * `ADMINIUM_AI_BUILD_API_KEY`: the operator gateway's key for builds. A `build` call on the environment's
   * OpenAI-compatible connection (`ADMINIUM_AI_COMPATIBLE_BASE_URL`, same address and model) sends it in place of
   * `ADMINIUM_AI_COMPATIBLE_API_KEY`, and is counted on the same meter. The operator's own environment only: never
   * read from a project's `.env` or a host's key store.
   */
  buildApiKey?: string | undefined;
}

const KEY_NAME: Record<EnvProvider, AiEnvName | null> = {
  anthropic: 'ADMINIUM_AI_ANTHROPIC_API_KEY',
  openai: 'ADMINIUM_AI_OPENAI_API_KEY',
  'openai-compatible': 'ADMINIUM_AI_COMPATIBLE_API_KEY',
  ollama: null,
};
const URL_NAME: Record<EnvProvider, AiEnvName | null> = {
  anthropic: null,
  openai: null,
  'openai-compatible': 'ADMINIUM_AI_COMPATIBLE_BASE_URL',
  ollama: 'ADMINIUM_AI_OLLAMA_BASE_URL',
};

const isEnvProvider = (value: string): value is EnvProvider => (ENV_PROVIDERS as readonly string[]).includes(value);

/** `<provider>/<model>`, split. A model name may itself have slashes in it. */
export function parseSelected(value: string | undefined): { provider: EnvProvider; model: string } | null {
  if (value === undefined) return null;
  const at = value.indexOf('/');
  if (at <= 0) return null;
  const provider = value.slice(0, at);
  const model = value.slice(at + 1).trim();
  return isEnvProvider(provider) && model.length > 0 ? { provider, model } : null;
}

/**
 * A refusal about money: no credit left, or a model that needs a paid plan (an Ollama `:cloud` model on a free
 * account). Providers say it with different statuses (402, 403, 429, even 400), so it is read from the words.
 */
const BILLING = /\b(402|payment|billing|balance|credits?|subscription|upgrade|insufficient|quota)\b/i;

/** A failed test's error, with a refusal about money named `billing`: said as a key or an address, it misleads. */
function testError(code: string, message: string): { code: string; message: string } {
  return { code: code !== 'network' && code !== 'timeout' && BILLING.test(message) ? 'billing' : code, message };
}

/** Whether the environment names this provider at all. */
function envHas(values: AiEnvValues, provider: EnvProvider): boolean {
  if (provider === 'anthropic') return values.ADMINIUM_AI_ANTHROPIC_API_KEY !== undefined;
  if (provider === 'openai') return values.ADMINIUM_AI_OPENAI_API_KEY !== undefined;
  if (provider === 'openai-compatible') return values.ADMINIUM_AI_COMPATIBLE_BASE_URL !== undefined;
  return values.ADMINIUM_AI_OLLAMA_BASE_URL !== undefined;
}

/** The names that make an environment connection: its key and its address. */
function namesOf(provider: EnvProvider): AiEnvName[] {
  return [KEY_NAME[provider], URL_NAME[provider]].filter((name): name is AiEnvName => name !== null);
}

function decrypt(stored: string | null, keyCrypto: LlmKeyCrypto): string | null {
  if (stored === null || stored.length === 0) return null;
  return stored.startsWith('enc:') ? keyCrypto.decrypt(stored) : stored;
}

/** How long a model check's refusal is kept before the model is asked again. */
export const REFUSAL_KEPT_MS = 10 * 60_000;

/** What a model check was asked under: the address, key and model, hashed. Never the key itself. */
function configPrint(config: ProviderConfig): string {
  return createHash('sha256').update(`${config.provider}\u0000${config.baseUrl ?? ''}\u0000${config.apiKey ?? ''}\u0000${config.model}`).digest('hex');
}

export function createAiConnections(deps: AiConnectionsDeps): AiConnections {
  // Every request a provider makes to a name that was checked here goes to the address that was checked.
  setOutboundFetch(checkedFetch);
  const { settings, aiEnv } = deps;
  const makeClient = deps.createClient ?? createProviderClient;
  const makeRunner = deps.createRunner ?? createProviderRunner;
  const policy = deps.policy ?? ORDINARY_POLICY;
  const meter = deps.operatorAi;
  /** A connection whose key or address the operator's own environment sets. */
  const isOperator = (id: string): boolean => {
    const operator = aiEnv.fromOperator();
    if (id === 'google') return operator.includes('ADMINIUM_AI_GOOGLE_API_KEY');
    if (!id.startsWith('env:')) return false;
    const provider = id.slice(4);
    return isEnvProvider(provider) && namesOf(provider).some((name) => operator.includes(name));
  };
  /** What a connection's calls go through: counted when they are the operator's. */
  const metered = {
    client: (id: string, client: ProviderClient): ProviderClient => (meter !== undefined && isOperator(id) ? meter.client(client) : client),
    runner: (id: string, runner: ProviderRunner): ProviderRunner => (meter !== undefined && isOperator(id) ? meter.runner(runner) : runner),
    maker: (id: string, maker: PictureMaker): PictureMaker => (meter !== undefined && isOperator(id) ? meter.maker(maker) : maker),
  };
  /** A draft names an address of its own, where the operator allows none. */
  const typedAddressRefused = (draft: ConnectionDraft): boolean =>
    draft.baseUrl !== undefined && draft.baseUrl !== '' && !policy.allows('aiBaseUrl').allowed;
  /**
   * Model checks kept, by connection and model. A pass is kept for the process; a refusal for
   * {@link REFUSAL_KEPT_MS} only, and only while the connection is the one that refused: `of`
   * fingerprints its address, key and model, so a fixed model or a new key is asked again at once.
   */
  const verdicts = new Map<string, { verdict: CanBuild; at: number; of: string }>();
  const keptVerdict = (key: string, of?: string): CanBuild | null => {
    const kept = verdicts.get(key);
    if (kept === undefined) return null;
    if (kept.verdict.canBuild) return kept.verdict;
    if (Date.now() - kept.at >= REFUSAL_KEPT_MS || (of !== undefined && kept.of !== of)) {
      verdicts.delete(key);
      return null;
    }
    return kept.verdict;
  };
  const pictures = new Map<string, boolean>();
  /** When a model could not be asked whether it reads pictures, or its server refused the picture, and what that said. */
  const unasked = new Map<string, { at: number; verdict: boolean | null }>();

  function envConnection(values: AiEnvValues, provider: EnvProvider): AiConnection {
    const urlName = URL_NAME[provider];
    const keyName = KEY_NAME[provider];
    const selected = parseSelected(values.ADMINIUM_AI_MODEL);
    return {
      id: `env:${provider}`,
      provider,
      source: 'environment',
      baseUrl: urlName === null ? null : (values[urlName] ?? null),
      hasKey: keyName !== null && values[keyName] !== undefined,
      model: selected?.provider === provider ? selected.model : null,
    };
  }

  async function databaseConnection(): Promise<AiConnection | null> {
    const provider = await settings.get('llm.provider');
    if (provider === null) return null;
    const [model, baseUrl, storedKey] = await Promise.all([settings.get('llm.model'), settings.get('llm.baseUrl'), settings.get('llm.apiKey')]);
    const key = decrypt(storedKey, deps.keyCrypto);
    return { id: 'database', provider, source: 'database', baseUrl, hasKey: key !== null && key.length > 0, model };
  }

  async function list(): Promise<AiConnection[]> {
    const values = aiEnv.read();
    const database = await databaseConnection();
    return [...(database === null ? [] : [database]), ...ENV_PROVIDERS.filter((provider) => envHas(values, provider)).map((provider) => envConnection(values, provider))];
  }

  function refusal(connection: AiConnection | null): ConnectionRefusal | null {
    if (connection === null) return 'no-provider';
    if (!policy.allows('ai').allowed) return 'network-disabled';
    // Ollama is the local one: an instance with no outbound network can still use it.
    if (!deps.networkFeatures && connection.provider !== 'ollama') return 'network-disabled';
    return null;
  }

  /**
   * The check every call goes through: the address by name, then by what the
   * name resolves to, then whether this instance may reach a cloud at all.
   */
  async function guard(provider: ProviderId, baseUrl: string | null, source: AiConnection['source'], typed: boolean = source === 'database'): Promise<void> {
    if (!policy.allows('ai').allowed) throw new ProviderError({ provider, code: 'config', message: 'AI is switched off on this installation.' });
    if (!deps.networkFeatures && provider !== 'ollama') {
      throw new ProviderError({
        provider,
        code: 'config',
        message: `${provider}: outside network use is switched off on this server (ADMINIUM_NETWORK_FEATURES), so only a local model can be called`,
      });
    }
    // The saved connection is the person's: the operator's word on it first (an environment one is the operator's own).
    if (source === 'database') {
      const refused = savedConnectionRefusal(policy, provider, baseUrl);
      if (refused !== null) throw refused;
    }
    const strict = deps.strictNetwork === true && typed;
    // An Ollama with no address is this machine's.
    if (strict && baseUrl === null && provider === 'ollama') throw new ProviderError({ provider, code: 'config', message: STRICT_LOCAL_OFF });
    if (baseUrl === null) return;
    // The operator named an environment address themselves; the database's can come from a form or an import.
    const blockLoopback = strict || (source === 'database' && provider !== 'ollama' && deps.production);
    guardOutboundUrl(baseUrl, { blockLoopback, ...(strict ? { blockPrivate: true } : {}) });
    await resolveAndCheck(baseUrl, {
      blockPrivate: strict || (deps.blockPrivate === true && provider !== 'ollama'),
      ...(deps.resolve === undefined ? {} : { resolve: deps.resolve }),
    });
  }

  /** What a provider is built with. The one place a key is read. */
  async function configFor(id: ConnectionId, model: string | null | undefined, purpose: CallPurpose['purpose'] = 'other'): Promise<{ config: ProviderConfig; connection: AiConnection; maxOutputTokens: number }> {
    if (id === 'database') {
      const connection = await databaseConnection();
      if (connection === null) throw new ProviderNotConfiguredError();
      const [storedKey, maxOut] = await Promise.all([settings.get('llm.apiKey'), settings.get('llm.maxOutputTokens')]);
      const apiKey = decrypt(storedKey, deps.keyCrypto);
      const maxOutputTokens = maxOut ?? DEFAULT_MAX_OUTPUT_TOKENS;
      await guard(connection.provider, connection.baseUrl, 'database');
      return {
        connection,
        maxOutputTokens,
        config: {
          provider: connection.provider,
          model: model ?? connection.model ?? '',
          maxOutputTokens,
          ...(apiKey === null ? {} : { apiKey }),
          ...(connection.baseUrl === null ? {} : { baseUrl: connection.baseUrl }),
        },
      };
    }
    const provider = id.slice(4) as EnvProvider;
    const values = aiEnv.read();
    if (!isEnvProvider(provider) || !envHas(values, provider)) throw new ProviderNotConfiguredError(`No model connection "${id}" is set in the environment.`);
    const connection = envConnection(values, provider);
    const keyName = KEY_NAME[provider];
    // A build on the operator's gateway goes with the build key: the same address and model, metered apart by the gateway.
    const buildKey = purpose === 'build' && provider === 'openai-compatible' && isOperator(id) ? deps.buildApiKey : undefined;
    const apiKey = buildKey ?? (keyName === null ? undefined : values[keyName]);
    await guard(provider, connection.baseUrl, 'environment');
    return {
      connection,
      maxOutputTokens: DEFAULT_MAX_OUTPUT_TOKENS,
      config: {
        provider,
        model: model ?? connection.model ?? '',
        maxOutputTokens: DEFAULT_MAX_OUTPUT_TOKENS,
        ...(apiKey === undefined ? {} : { apiKey }),
        ...(connection.baseUrl === null ? {} : { baseUrl: connection.baseUrl }),
      },
    };
  }

  async function client(id: ConnectionId, model?: string | null, opts: CallPurpose = {}): Promise<ResolvedClient> {
    const { config, connection, maxOutputTokens } = await configFor(id, model, opts.purpose);
    return { client: metered.client(id, makeClient(config)), provider: connection.provider, model: config.model ?? '', baseUrl: connection.baseUrl, maxOutputTokens };
  }

  /** The draft as a provider configuration, with what was left out taken from what is saved. */
  function draftConfig(draft: ConnectionDraft): { config: ProviderConfig; baseUrl: string | null; typed: boolean } {
    const values = aiEnv.read();
    const keyName = KEY_NAME[draft.provider];
    const urlName = URL_NAME[draft.provider];
    const typedKey = draft.apiKey !== undefined && draft.apiKey !== '';
    const saved = urlName === null ? undefined : values[urlName];
    // An address is taken only from a provider that has one: Anthropic and OpenAI are called where they live.
    const baseUrl = urlName === null ? undefined : draft.baseUrl !== undefined && draft.baseUrl !== '' ? draft.baseUrl : saved;
    // A saved key goes only to the address it was saved for: a new address is tested with a key typed for it.
    const sameAddress = baseUrl === saved;
    const apiKey = typedKey ? draft.apiKey : keyName === null || !sameAddress ? undefined : values[keyName];
    return {
      baseUrl: baseUrl ?? null,
      // Not the environment's own address: one the person typed, or none (an Ollama's is then this machine's).
      typed: saved === undefined || baseUrl !== saved,
      config: {
        provider: draft.provider,
        model: draft.model ?? '',
        ...(apiKey === undefined ? {} : { apiKey }),
        ...(baseUrl === undefined ? {} : { baseUrl }),
      },
    };
  }

  return {
    list,
    async find(id) {
      return (await list()).find((connection) => connection.id === id) ?? null;
    },
    async default() {
      const database = await databaseConnection();
      // A saved connection the operator refuses (one saved before the lock, or carried in) gives way to the operator's.
      const refused = database !== null && savedConnectionRefusal(policy, database.provider, database.baseUrl) !== null;
      if (database !== null && !refused) return { connection: database, model: database.model };
      const values = aiEnv.read();
      const selected = parseSelected(values.ADMINIUM_AI_MODEL);
      if (selected === null || !envHas(values, selected.provider)) return null;
      return { connection: envConnection(values, selected.provider), model: selected.model };
    },
    selected: () => aiEnv.read().ADMINIUM_AI_MODEL ?? null,
    shadowed: () => aiEnv.shadowed(),
    refusal,
    client,
    async clientForProvider(provider, model, opts = {}) {
      const database = await databaseConnection();
      if (database?.provider === provider) return client('database', model, opts);
      if (isEnvProvider(provider) && envHas(aiEnv.read(), provider)) return client(`env:${provider}`, model, opts);
      // Nothing matches: the database's own error says what is missing.
      return client('database', model, opts);
    },
    async runner(id, model, opts = {}) {
      const { config, connection } = await configFor(id, model, opts.purpose);
      return { runner: metered.runner(id, makeRunner(config)), provider: connection.provider, model, connectionId: connection.id };
    },
    async models(id) {
      const resolved = await client(id);
      try {
        return { models: await resolved.client.listModels(), source: 'live' };
      } catch (error) {
        if (error instanceof ProviderError) return { models: [], source: 'static' };
        throw error;
      }
    },
    async test(draft, opts = {}) {
      if (typedAddressRefused(draft)) return { ok: false, models: [], canBuild: null, error: { code: 'config', message: TYPED_ADDRESS_OFF } };
      const { config, baseUrl, typed: typedAddress } = draftConfig(draft);
      try {
        await guard(draft.provider, baseUrl, 'environment', typedAddress);
        const models = await makeClient(config).listModels();
        if (draft.model === undefined || draft.model === '') return { ok: true, models, canBuild: null, error: null };
        // A draft with no key typed is tried with the saved one: the operator's, when the operator set it.
        const typed = draft.apiKey !== undefined && draft.apiKey !== '';
        const tried = typed ? makeRunner(config) : metered.runner(`env:${draft.provider}`, makeRunner(config));
        const verdict = await canBuild(tried, draft.model, opts.signal === undefined ? {} : { signal: opts.signal });
        // The model could not be asked (a refused key shows here: the list above falls back to a built-in one): the test failed.
        if (!verdict.canBuild && verdict.reason === 'error') return { ok: false, models: [], canBuild: null, error: testError(verdict.code, verdict.message) };
        verdicts.set(`env:${draft.provider}\u0000${draft.model}`, { verdict, at: Date.now(), of: configPrint(config) });
        return { ok: true, models, canBuild: verdict, error: null };
      } catch (error) {
        if (error instanceof ProviderError) return { ok: false, models: [], canBuild: null, error: testError(error.code, error.message) };
        if (error instanceof ValidationFailedError) return { ok: false, models: [], canBuild: null, error: { code: 'config', message: error.message } };
        throw error;
      }
    },
    async save(draft) {
      if (typedAddressRefused(draft)) {
        const answer = policy.allows('aiBaseUrl');
        throw new OffByOperatorError('aiBaseUrl', answer.reason ?? 'trial-mode', TYPED_ADDRESS_OFF);
      }
      const keyName = KEY_NAME[draft.provider];
      const urlName = URL_NAME[draft.provider];
      const touched = [keyName, urlName, 'ADMINIUM_AI_MODEL' as const].filter((name): name is AiEnvName => name !== null);
      if (!aiEnv.writable) {
        throw new ValidationFailedError('This server has no project folder to keep a model in. Set the ADMINIUM_AI_* variables in its environment.', {
          reason: 'ENV_NOT_WRITABLE',
        });
      }
      // A value the operator set in the real environment wins over the file: writing it here would change nothing, silently.
      const outside = aiEnv.fromOperator().filter((name) => touched.includes(name));
      if (outside.length > 0) {
        throw new ValidationFailedError(
          `${outside.join(', ')} is set in this server's own environment, which wins over the project's .env. Change it there.`,
          { reason: 'ENV_SHADOWED', names: outside },
        );
      }
      const { baseUrl, typed: typedAddress } = draftConfig(draft);
      await guard(draft.provider, baseUrl, 'environment', typedAddress);
      const values: Partial<Record<AiEnvName, string | null>> = { ADMINIUM_AI_MODEL: `${draft.provider}/${draft.model}` };
      if (keyName !== null && draft.apiKey !== undefined && draft.apiKey !== '') values[keyName] = draft.apiKey;
      if (urlName !== null && draft.baseUrl !== undefined && draft.baseUrl !== '') values[urlName] = draft.baseUrl;
      aiEnv.write(values);
      const now = aiEnv.read();
      if (!envHas(now, draft.provider)) {
        throw new ValidationFailedError('That connection needs its key or its address before it can be saved.', { reason: 'CONNECTION_INCOMPLETE' });
      }
      return envConnection(now, draft.provider);
    },
    verdict: (id, model) => keptVerdict(`${id}\u0000${model}`),
    async canBuildWith(id, model) {
      // Asked as a build: on the operator's gateway it goes with the build key, as the Designer's runs do.
      const { config } = await configFor(id, model, 'build');
      const key = `${id}\u0000${model}`;
      const of = configPrint(config);
      const known = keptVerdict(key, of);
      if (known !== null) return known;
      const verdict = await canBuild(metered.runner(id, makeRunner(config)), model);
      // An error is not kept: the next try may reach the server.
      if (verdict.canBuild || verdict.reason !== 'error') verdicts.set(key, { verdict, at: Date.now(), of });
      return verdict;
    },
    async readsImages(id, model) {
      const key = `${id}\u0000${model}`;
      const known = pictures.get(key);
      if (known !== undefined) return known;
      // A model that could not be asked is not asked again at every step of a turn: once in five minutes.
      const failed = unasked.get(key);
      if (failed !== undefined && Date.now() - failed.at < 5 * 60_000) return failed.verdict;
      // Asked for the Designer: a build, on the build key where there is one.
      const { config, connection } = await configFor(id, model, 'build');
      // Every Claude model the catalogue lists reads pictures.
      if (connection.provider === 'anthropic') {
        pictures.set(key, true);
        return true;
      }
      // A server whose list says (OpenRouter) is believed: asking costs a request, and a model can misname a colour.
      const listed = (await client(id).then((resolved) => resolved.client.listModels()).catch(() => null))?.find((m) => m.id === model)?.images;
      if (listed !== undefined) {
        pictures.set(key, listed);
        unasked.delete(key);
        return listed;
      }
      const probe = await readsImagesProbe(metered.runner(id, makeRunner(config)), model);
      // A refusal is a no for now, but not kept: a passing fault on the server looks the same.
      if (probe === null || probe.from === 'refusal') {
        const verdict = probe === null ? null : probe.reads;
        unasked.set(key, { at: Date.now(), verdict });
        return verdict;
      }
      pictures.set(key, probe.reads);
      unasked.delete(key);
      return probe.reads;
    },
    async pictureMakers() {
      const out: PictureMakerInfo[] = [];
      for (const connection of await list()) {
        if (!MAKES_PICTURES.includes(connection.provider) || refusal(connection) !== null) continue;
        const id = connection.id as PictureMakerId;
        const kind: PictureMakerKind = connection.provider === 'openai' ? 'openai' : 'openai-compatible';
        out.push({ id, kind, label: PICTURE_LABEL[connection.provider] ?? connection.provider, local: connection.provider === 'ollama' });
      }
      // Gemini's key is a cloud's: never with network features off.
      if (deps.networkFeatures && aiEnv.read().ADMINIUM_AI_GOOGLE_API_KEY !== undefined) out.push({ id: 'google', kind: 'google', label: PICTURE_LABEL['google'] as string, local: false });
      return out;
    },
    async pictureMaker(id, model) {
      const build = deps.createPictureMaker ?? ((kind: PictureMakerKind, opts: { apiKey?: string | undefined; baseUrl?: string | undefined }): PictureMaker =>
        kind === 'openai' ? openAiPictures({ apiKey: opts.apiKey ?? '', baseUrl: opts.baseUrl }) : kind === 'google' ? geminiPictures({ apiKey: opts.apiKey ?? '' }) : compatiblePictures({ baseUrl: opts.baseUrl ?? '', apiKey: opts.apiKey }));
      if (id === 'google') {
        if (!deps.networkFeatures) throw new PictureError('config', 'outside network use is switched off on this server, so Gemini cannot be called');
        const apiKey = aiEnv.read().ADMINIUM_AI_GOOGLE_API_KEY;
        if (apiKey === undefined) throw new PictureError('config', 'no Gemini key is set (ADMINIUM_AI_GOOGLE_API_KEY)');
        return { maker: metered.maker(id, build('google', { apiKey })), info: { id, kind: 'google', label: PICTURE_LABEL['google'] as string, local: false }, keyHash: pictureKeyHash('google', undefined, apiKey) };
      }
      let resolved: Awaited<ReturnType<typeof configFor>>;
      try {
        // The same door as every call: the address by name and by what it resolves to, the network rule, the loopback rule.
        resolved = await configFor(id, model);
      } catch (error) {
        if (error instanceof PictureError) throw error;
        throw new PictureError('config', error instanceof ProviderNotConfiguredError ? 'that picture service is not set up here' : 'that picture service may not be called from this server');
      }
      const { connection, config } = resolved;
      if (!MAKES_PICTURES.includes(connection.provider)) throw new PictureError('config', 'that connection makes no pictures');
      const kind: PictureMakerKind = connection.provider === 'openai' ? 'openai' : 'openai-compatible';
      // Ollama's picture route copies OpenAI's, under /v1.
      const baseUrl = connection.provider === 'ollama' ? `${(config.baseUrl ?? 'http://localhost:11434').replace(/\/+$/, '')}/v1` : config.baseUrl;
      const local = connection.provider === 'ollama' && !(model ?? '').endsWith(':cloud');
      return {
        maker: metered.maker(id, build(kind, { apiKey: config.apiKey, baseUrl })),
        info: { id, kind, label: PICTURE_LABEL[connection.provider] ?? connection.provider, local },
        keyHash: pictureKeyHash(connection.provider, baseUrl ?? undefined, config.apiKey),
      };
    },
    savePictureKey(provider, key) {
      const name: AiEnvName = provider === 'openai' ? 'ADMINIUM_AI_OPENAI_API_KEY' : 'ADMINIUM_AI_GOOGLE_API_KEY';
      if (!aiEnv.writable && aiEnv.keptBy() === null) {
        throw new ValidationFailedError(`This server keeps its keys in its environment: set ${name} there.`, { reason: 'ENV_NOT_WRITABLE' });
      }
      if (aiEnv.fromOperator().includes(name)) {
        throw new ValidationFailedError(`${name} is set in this server's own environment, which wins over the project's .env. Change it there.`, { reason: 'ENV_SHADOWED', names: [name] });
      }
      // The chat reads the same OpenAI key: a key "for pictures only" must never swap or remove the one it runs on.
      if (provider === 'openai' && aiEnv.read()[name] !== undefined) {
        throw new ValidationFailedError('An OpenAI key is already set here, and the chat may use it. It makes pictures too: choose OpenAI above. Change the key in the AI settings.', { reason: 'KEY_IN_USE', names: [name] });
      }
      aiEnv.write({ [name]: key });
    },
    get envWritable() {
      return aiEnv.writable;
    },
    keptBy: () => aiEnv.keptBy(),
    ignoredEnv: () => aiEnv.ignored(),
    isOperator,
  };
}

/** No provider is configured: nothing can be tested, listed or called. */
export class ProviderNotConfiguredError extends Error {
  override readonly name = 'ProviderNotConfiguredError';
  constructor(message = 'No LLM provider is configured.') {
    super(message);
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    /** The models this instance can call. Absent in a harness that composes no AI layer. */
    aiConnections: AiConnections;
  }
}
