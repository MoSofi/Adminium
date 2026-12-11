// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Zod schemas for the runtime-translations resource.
 *
 * SYNC NOTE: the client-side mirror lives in `apps/dashboard/src/api/i18n.ts`
 * (type-only copy — the dashboard may not import server runtime code, per the
 * matrix). Change both together.
 */
import { z } from 'zod';
import { NAMESPACES } from '@adminium/i18n';
import { LOCALE_ID_RE } from '@adminium/meta';

import { TRANSLATION_PARTS } from '../../translations/folder.js';

/** Shape only — a locale id may name an admin-created locale. */
export const localeIdParam = z.string().min(2).max(35).regex(LOCALE_ID_RE);

export const namespaceParam = z.enum(NAMESPACES);

/**
 * Key length is bounded by the column (`varchar(120)`), which in turn is
 * bounded by MySQL's composite-unique-index budget — see migration 0011.
 */
export const messageKey = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)*$/);

// --- manifest ----------------------------------------------------------------

export const localeManifestEntry = z.object({
  locale: z.string(),
  tag: z.string(),
  english: z.string(),
  native: z.string(),
  dir: z.enum(['ltr', 'rtl']),
  fontHint: z.enum(['latin', 'arabic', 'cjk']),
  intlTag: z.string(),
  pluralCategories: z.array(z.string()),
  builtin: z.boolean(),
  enabled: z.boolean(),
  sortOrder: z.number(),
  /** How many keys this locale overrides — the editor's "N customised". */
  overrideCount: z.number(),
});
export type LocaleManifestEntry = z.infer<typeof localeManifestEntry>;

export const i18nManifestReply = z.object({
  /** Monotonic stamp; every mutation bumps it. */
  version: z.number(),
  locales: z.array(localeManifestEntry),
});

// --- bundle ------------------------------------------------------------------

/**
 * A core namespace, or — with `?scope=` naming a package — one of the parts a
 * package's words are kept in (`translations/folder.ts`).
 */
export const bundleParams = z.object({ locale: localeIdParam, namespace: z.union([namespaceParam, z.enum(TRANSLATION_PARTS)]) });

/** Whose words: the core when absent, else a package (`addon:forms`), and one install of it (`forms~b`). */
export const bundleQuery = z.object({
  scope: z.string().min(1).max(96).optional(),
  install: z.string().max(120).optional(),
});

export const i18nBundleReply = z.object({
  locale: z.string(),
  namespace: z.string(),
  version: z.number(),
  /**
   * OVERRIDES ONLY, flat dotted keys — never the compiled bundle. The client
   * already has the compiled text; shipping it again would double the payload
   * and reintroduce the "late chunk clobbers an override" race that merging
   * inside the loader exists to prevent.
   */
  overrides: z.record(z.string(), z.string()),
});

// --- key browser -------------------------------------------------------------

export const keyStateFilter = z.enum(['all', 'overridden', 'untranslated', 'stale']);

export const keysQuery = z.object({
  locale: localeIdParam,
  namespace: namespaceParam.optional(),
  /** First key segment (`widgets`, `templates`, …) — the editor's primary axis. */
  group: z.string().max(60).optional(),
  q: z.string().max(200).optional(),
  state: keyStateFilter.default('all'),
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const keyRow = z.object({
  namespace: z.string(),
  key: z.string(),
  /** en-US authored text. */
  source: z.string(),
  /** Compiled translation for this locale (absent for a custom locale). */
  builtin: z.string().nullable(),
  /** The admin override, or null when there is no row. `''` = render nothing. */
  override: z.string().nullable(),
  /** The override was authored against a different en-US text. */
  stale: z.boolean(),
  /** Blanking this key is refused — it feeds an accessible name. */
  a11yCritical: z.boolean(),
  updatedAt: z.number().nullable(),
});
export type KeyRowView = z.infer<typeof keyRow>;

export const keysReply = z.object({
  items: z.array(keyRow),
  total: z.number(),
  /** Group → key count, for the editor's navigation rail. */
  groups: z.array(z.object({ group: z.string(), count: z.number() })),
  version: z.number(),
});

// --- writes ------------------------------------------------------------------

export const upsertKeyBody = z.object({
  locale: localeIdParam,
  namespace: namespaceParam,
  key: messageKey,
  /** `''` is the deliberate-blank state, allowed only off the a11y list. */
  value: z.string().max(4000),
});

export const deleteKeyQuery = z.object({
  locale: localeIdParam,
  namespace: namespaceParam,
  key: messageKey,
});

export const bulkKeysBody = z.object({
  items: z.array(upsertKeyBody).min(1).max(1000),
});

export const writeKeyReply = z.object({
  ok: z.literal(true),
  version: z.number(),
  row: keyRow.nullable(),
});

export const bulkKeysReply = z.object({
  ok: z.literal(true),
  version: z.number(),
  written: z.number(),
  /** Item-wise rejections — a bad row never fails the whole batch silently. */
  rejected: z.array(
    z.object({ namespace: z.string(), key: z.string(), reason: z.string() }),
  ),
});

// --- locale CRUD -------------------------------------------------------------

export const createLocaleBody = z.object({
  locale: localeIdParam,
  english: z.string().min(1).max(80),
  native: z.string().min(1).max(80),
  dir: z.enum(['ltr', 'rtl']),
  fontHint: z.enum(['latin', 'arabic', 'cjk']),
  /** A REAL BCP-47 tag whose Intl behaviour this locale borrows. */
  intlTag: z.string().min(2).max(35),
  enabled: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(999).default(0),
  /** Seed every key from this locale — defaults OFF. */
  copyFrom: localeIdParam.optional(),
});

export const patchLocaleBody = z.object({
  enabled: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  english: z.string().min(1).max(80).optional(),
  native: z.string().min(1).max(80).optional(),
  dir: z.enum(['ltr', 'rtl']).optional(),
  fontHint: z.enum(['latin', 'arabic', 'cjk']).optional(),
  intlTag: z.string().min(2).max(35).optional(),
});

export const localeParams = z.object({ locale: localeIdParam });

export const deleteLocaleQuery = z.object({
  /**
   * Where users who preferred the deleted locale land. `inherit` NULLs their
   * override so they follow the workspace default again — the state they were
   * in before they ever chose.
   */
  reassignTo: z.union([z.literal('inherit'), localeIdParam]).default('inherit'),
});

export const localeMutationReply = z.object({
  ok: z.literal(true),
  version: z.number(),
  locale: localeManifestEntry.nullable(),
});

export const deleteLocaleReply = z.object({
  ok: z.literal(true),
  version: z.number(),
  /** What the delete touched, so the UI can be honest about blast radius. */
  reassignedUsers: z.number(),
  deletedOverrides: z.number(),
  deletedEmailTemplates: z.number(),
  workspaceDefaultReset: z.boolean(),
});

// --- format-error sink -------------------------------------------------------

export const formatFailuresReply = z.object({
  items: z.array(
    z.object({
      key: z.string(),
      lng: z.string(),
      message: z.string(),
      at: z.number(),
      count: z.number(),
    }),
  ),
});

// --- transfer ------------------------------------------------------

const translationPackage = z.object({
  kind: z.enum(['core', 'app', 'add-on', 'skin', 'kit']),
  key: z.string(),
  version: z.string(),
});

export const translationExportReply = z.object({
  formatVersion: z.literal(2),
  /** Whose words: the store's scope, and the package with its version. */
  scope: z.string(),
  package: translationPackage,
  locale: z.string(),
  exportedKeys: z.number(),
  entries: z.record(z.string(), z.record(z.string(), z.string())),
});

/**
 * The uploaded document — validated structurally by `parseImport`. Format 1
 * (before files said whose words they held) still imports, as the core's.
 */
export const translationImportBody = z.object({
  formatVersion: z.union([z.literal(1), z.literal(2)]),
  scope: z.string().max(120).optional(),
  package: translationPackage.optional(),
  locale: z.string().optional(),
  exportedKeys: z.number().optional(),
  entries: z.record(z.string(), z.record(z.string(), z.string())),
});

/** Another language's words into this one: the words it has that this one does not. */
export const copyWordsBody = z.object({
  from: localeIdParam,
  /** Also replace words this language already has an edit for. Off: an edit someone made stays. */
  overwrite: z.boolean().default(false),
});

export const copyWordsReply = z.object({
  ok: z.literal(true),
  version: z.number(),
  written: z.number(),
  /** Words left as they were: the same already, or an edit kept. */
  skipped: z.number(),
  rejected: z.array(z.object({ namespace: z.string(), key: z.string(), reason: z.string() })),
});

/** How complete each language is, over every word that can be edited. */
export const progressReply = z.object({
  /** Words that can be edited: the English catalogue less the fixed words. */
  total: z.number(),
  languages: z.array(
    z.object({
      locale: z.string(),
      /** Words this language says in its own words, shipped or edited. */
      translated: z.number(),
      /** Words edited on this instance. */
      edited: z.number(),
      /** Edits whose English has changed since they were made. */
      englishChanged: z.number(),
    }),
  ),
});

/** Whose words an export holds: the core's when not said. */
export const exportQuery = z.object({
  scope: z.string().min(1).max(96).optional(),
  install: z.string().max(120).optional(),
});

export const importQuery = z.object({
  /**
   * Opt-in for `errors` and sign-in copy. Off by default because an import is
   * an untrusted-content channel: without this it could silently rewrite what
   * users are told when something fails.
   *
   * NOT `z.coerce.boolean()`. That runs `Boolean(value)` on the query STRING,
   * and `Boolean('false') === true` — so an explicit `?includeSensitive=false`
   * would opt IN. On a flag whose whole job is to make overwriting error and
   * sign-in copy a deliberate act, defaulting to "yes" on the word "false" is
   * the worst possible failure direction.
   */
  includeSensitive: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});

export const translationImportReply = z.object({
  ok: z.literal(true),
  version: z.number(),
  written: z.number(),
  rejected: z.array(z.object({ namespace: z.string(), key: z.string(), reason: z.string() })),
  /** How many sensitive entries the file carried, opted in or not. */
  sensitiveCount: z.number(),
});

/** One app's e-mails and texts, listed under it: `GET /i18n/packages/:scope/templates`. */
export const packageTemplatesParams = z.object({ scope: z.string().min(1).max(96) });
export const packageTemplatesQuery = z.object({ install: z.string().max(120).optional() });
export const packageTemplatesReply = z.object({
  templates: z.array(
    z.object({
      kind: z.enum(['email', 'text']),
      key: z.string(),
      locale: z.string(),
      name: z.string(),
      edited: z.boolean(),
      edit: z.object({ method: z.literal('PUT'), path: z.string() }),
    }),
  ),
});

/** A locked word in a language that does not ship it: `GET` and `PUT /i18n/locked`. */
export const lockedQuery = z.object({ scope: z.string().min(1).max(96), locale: z.string().min(2).max(35) });
export const lockedReply = z.object({
  /** The language as this server names it. */
  language: z.object({ tag: z.string(), name: z.string() }),
  /** What the person types before a word is written; null where every word is locked outright. */
  sentence: z.string().nullable(),
  words: z.array(
    z.object({
      key: z.string(),
      part: z.string(),
      english: z.string(),
      /** Locked outright: the language ships the word. */
      shipped: z.boolean(),
      /** The word in this language: as it ships where it is locked, else what a person wrote here (null: nobody yet). */
      value: z.string().nullable(),
      /** The word in one language that ships it, checked: shown beside the English as a second model. */
      checked: z.object({ tag: z.string(), name: z.string(), value: z.string() }).nullable(),
    }),
  ),
});
export const lockedWriteBody = z.object({
  scope: z.string().min(1).max(96),
  locale: z.string().min(2).max(35),
  key: z.string().min(1).max(500),
  value: z.string().min(1).max(4000),
  /** The sentence `GET /i18n/locked` names, typed as it says. */
  sentence: z.string().max(200),
});
export const lockedWriteReply = z.object({ ok: z.literal(true), version: z.number() });
