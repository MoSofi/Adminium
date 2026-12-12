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

import { adminiumWordsFile, EXPORT_KINDS, EXPORT_ORIGINS, FLAG_KINDS } from '../../translations/adminium-words.js';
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

// --- every package's words: Studio › Translations ------------------------------

/** A package's words: `workspace` (the core), `kit:legal`, `app:<key>`, `addon:<key>`, `skin:<key>`. */
export const packageScopeParams = z.object({ scope: z.string().min(1).max(96) });

/** A server language, as a package's words are filed (`de-DE`) and as the store keeps it (`de_DE`). */
export const packageLanguage = z.object({
  tag: z.string(),
  locale: z.string(),
  /** Its name in itself. */
  name: z.string(),
  dir: z.enum(['ltr', 'rtl']),
  /** The plural categories its words are written with, in CLDR order. */
  plurals: z.array(z.string()),
});

/** How complete a package is in one language, for every install. */
export const languageCounts = z.object({
  tag: z.string(),
  /** Words the package has now. */
  total: z.number(),
  /** Words said in this language, shipped or edited; AI drafts included. */
  written: z.number(),
  untranslated: z.number(),
  /** Edits whose English changed since they were written. */
  englishChanged: z.number(),
  /** A model's words nobody approved yet. */
  aiDraft: z.number(),
  /** Words nobody may change here; written or not, never untranslated. */
  locked: z.number(),
  /** `written` as a whole percent, rounded down. */
  percent: z.number(),
  /** `aiDraft` as a whole percent, rounded down: the hatched part of the bar. */
  aiPercent: z.number(),
});

/** One install of a package: its grant key (`shop`, `shop~b`) and the business it runs for. */
export const packageInstall = z.object({
  install: z.string(),
  /** The database it runs on, by its name; null for one kept once per server. */
  name: z.string().nullable(),
  connectionId: z.string().nullable(),
});

export const packageSummary = z.object({
  /** Null for a site: its words live in the site. */
  scope: z.string().nullable(),
  kind: z.enum(['core', 'kit', 'app', 'addon', 'skin', 'site']),
  key: z.string(),
  name: z.string(),
  version: z.string().nullable(),
  publisher: z.string().nullable(),
  /**
   * `ok` its words can be edited; `no-folder` an app or add-on without a
   * `translations/` folder; `broken-folder` one whose folder does not read;
   * `site` a site; `uninstalled` its last install went, and its words are
   * kept until `keptUntil`.
   */
  status: z.enum(['ok', 'no-folder', 'broken-folder', 'site', 'uninstalled']),
  /** Why a folder does not read. */
  problem: z.string().nullable(),
  /** Words in its English; null where it cannot be read. */
  words: z.number().nullable(),
  installs: z.array(packageInstall),
  /** The languages it ships, its English first. */
  shippedLanguages: z.array(z.string()),
  keptUntil: z.number().nullable(),
  /** A skin: the app it skins. */
  skinOf: z.string().nullable(),
  /** A site: its languages (its first first) and how many pages it has. */
  site: z.object({ languages: z.array(z.string()), pages: z.number() }).nullable(),
});

export const packagesReply = z.object({
  languages: z.array(packageLanguage),
  groups: z.array(
    z.object({
      kind: z.enum(['core', 'app', 'addon', 'skin', 'site']),
      packages: z.array(packageSummary.extend({ languages: z.array(languageCounts) })),
    }),
  ),
});

export const packageReply = z.object({
  package: packageSummary,
  /** The scope's version: a word read for it is cached under this. */
  version: z.number(),
  parts: z.array(z.object({ part: z.string(), words: z.number() })),
  languages: z.array(
    languageCounts.extend({
      locale: z.string(),
      name: z.string(),
      dir: z.enum(['ltr', 'rtl']),
      /** The bytes of its edits in this language, every install's, and what they may reach. */
      room: z.object({ used: z.number(), budget: z.number() }),
    }),
  ),
  /** Every install first (`install: ''`), then each install with how many words are its own. */
  installs: z.array(packageInstall.extend({ edits: z.number() })),
  /** Edits whose English changed under them: the words, and the edits (one word may be edited in several languages). */
  englishChanged: z.object({ words: z.number(), edits: z.number() }),
  /** An app's e-mails and texts, kept and edited as templates (`/i18n/packages/:scope/templates`). */
  templates: z.object({ emails: z.number(), texts: z.number(), edited: z.number() }).nullable(),
});

export const packageWordState = z.enum(['untranslated', 'changed', 'ai', 'locked', 'unused', 'edited', 'shipped']);

export const packageWordsQuery = z.object({
  locale: z.string().min(2).max(35),
  /** Whose view: one install's grant key; every install when absent. */
  install: z.string().max(120).default(''),
  part: z.string().min(1).max(64).optional(),
  /** Searched in the key, the English, the shipped word and the edit. */
  q: z.string().max(200).optional(),
  state: z.union([z.literal('all'), packageWordState]).default('all'),
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const person = z.object({ id: z.string(), name: z.string().nullable() }).nullable();

export const packageWord = z.object({
  part: z.string(),
  key: z.string(),
  english: z.string(),
  /** A manifest label: its key is its English. */
  keyedByEnglish: z.boolean(),
  /** As the package ships it in this language; null where it ships none. */
  shipped: z.string().nullable(),
  /** The edit that wins for the install asked about: its own, else every install's. */
  edit: z
    .object({
      value: z.string(),
      origin: z.string(),
      /** The install it was written for (`''` every install). */
      install: z.string(),
      /** The install's own, not every install's. */
      own: z.boolean(),
      by: person,
      at: z.number(),
      runId: z.string().nullable(),
      approvedBy: person,
      approvedAt: z.number().nullable(),
      /** The English it was written against. */
      sourceText: z.string().nullable(),
    })
    .nullable(),
  /** The state a row shows first, and every state it is in. */
  state: packageWordState,
  states: z.array(packageWordState),
  /** The language's plural categories, when the word is a plural. */
  plural: z.array(z.string()).nullable(),
  /** A screen reader announces it: never empty. */
  accessibleName: z.boolean(),
  /** Locked: outright where it ships, or written once in a new language (`/i18n/locked`). */
  lock: z.object({ kind: z.enum(['fixed', 'package', 'legal']), shipped: z.boolean() }).nullable(),
  unusedSince: z.number().nullable(),
  /** When the nightly sweep deletes an unused word. */
  deleteAt: z.number().nullable(),
});
export type PackageWordView = z.infer<typeof packageWord>;

const stateCountsShape = z.object({
  all: z.number(),
  untranslated: z.number(),
  changed: z.number(),
  ai: z.number(),
  locked: z.number(),
  unused: z.number(),
  edited: z.number(),
  shipped: z.number(),
});

export const packageWordsReply = z.object({
  scope: z.string(),
  install: z.string(),
  locale: z.string(),
  tag: z.string(),
  dir: z.enum(['ltr', 'rtl']),
  version: z.number(),
  /** How the package writes a plural: `pipe` (`"one|other"`, one form per category), `icu`, or `plain`. */
  plural: z.enum(['pipe', 'icu', 'plain']),
  parts: z.array(z.string()),
  /** Per state, over the words the part and the search leave; zeros kept. */
  counts: stateCountsShape,
  /** Words the filters leave, before paging. */
  total: z.number(),
  /** The search found more than it lists: narrow it. */
  capped: z.boolean(),
  items: z.array(packageWord),
  /** The fill runs whose drafts are here and not approved yet, newest first. */
  runs: z.array(z.object({ runId: z.string(), drafts: z.number(), startedAt: z.number().nullable() })),
});

export const packageWordBody = z.object({
  install: z.string().max(120).default(''),
  locale: z.string().min(2).max(35),
  part: z.string().min(1).max(64),
  key: z.string().min(1).max(1000),
  /** A plural's forms joined the way the package writes them (`pipe`: `"one|few|many|other"`). */
  value: z.string().max(4000),
});

export const packageWordRef = z.object({
  install: z.string().max(120).default(''),
  locale: z.string().min(2).max(35),
  part: z.string().min(1).max(64),
  key: z.string().min(1).max(1000),
});

export const packageWordReply = z.object({ ok: z.literal(true), version: z.number(), row: packageWord.nullable() });

export const approveBody = z
  .object({
    scope: z.string().min(1).max(96),
    install: z.string().max(120).default(''),
    locale: z.string().min(2).max(35),
    keys: z.array(z.object({ part: z.string().min(1).max(64), key: z.string().min(1).max(1000) })).min(1).max(1000).optional(),
    runId: z.string().min(1).max(64).optional(),
    all: z.literal(true).optional(),
  })
  .refine((body) => [body.keys, body.runId, body.all].filter((one) => one !== undefined).length === 1, { message: 'Name the drafts by one of keys, runId or all.' });

export const approveReply = z.object({ ok: z.literal(true), version: z.number(), approved: z.number() });

export const copyToEveryInstallBody = z.object({
  install: z.string().min(1).max(120),
  locale: z.string().min(2).max(35).optional(),
  /** One word alone, in `locale`: the install's own edit of it. */
  word: z.object({ part: z.string().min(1).max(64), key: z.string().min(1).max(1000) }).optional(),
});

export const copyToEveryInstallQuery = z.object({
  /** Say what a copy would do, and write nothing. */
  preview: z.enum(['1', 'true', '0', 'false']).optional().transform((value) => value === '1' || value === 'true'),
});

export const copyToEveryInstallReply = z.object({
  ok: z.literal(true),
  preview: z.boolean(),
  version: z.number(),
  /** Words copied (or that would be). */
  copied: z.number(),
  /** Every-install words they replaced (or would). */
  replaced: z.number(),
  languages: z.array(z.object({ locale: z.string(), tag: z.string(), words: z.number(), replaces: z.number() })),
});

// --- Export for Adminium -------------------------------------------------------

export const exportForAdminiumQuery = z.object({
  /** List the words a file may hold, each with its tick, and make no file. */
  preview: z.enum(['1', 'true', '0', 'false']).optional().transform((value) => value === '1' || value === 'true'),
});

export const exportForAdminiumBody = z.object({
  /** The core (`workspace`), an app (`app:<key>`) or an add-on (`addon:<key>`). */
  scope: z.string().min(1).max(96),
  locale: z.string().min(2).max(35),
  /** The ticked words, for the file; left out for a preview. */
  keys: z.array(z.object({ part: z.string().min(1).max(64), key: z.string().min(1).max(1000) })).max(50_000).optional(),
  /** "I speak <language> fluently". */
  fluent: z.boolean().default(false),
});

const exportFlag = z.object({
  kind: z.enum(FLAG_KINDS),
  /** The fragment, `text.slice(start, end)` in UTF-16 code units. */
  start: z.number(),
  end: z.number(),
  text: z.string(),
  /** The name it matched, when the server knows it: the business's, a user's. */
  source: z.string().nullable(),
});

const exportCandidate = z.object({
  part: z.string(),
  key: z.string(),
  english: z.string(),
  text: z.string(),
  origin: z.enum(EXPORT_ORIGINS),
  /** An AI word a person approved. */
  approved: z.boolean(),
  by: person,
  at: z.number(),
  flags: z.array(exportFlag),
  /** Ticked at first: a person's word and an approved AI word with no flag. */
  ticked: z.boolean(),
  /** Why it is unticked at first. */
  why: z.enum(['flagged', 'imported', 'ai-draft']).nullable(),
});

const exportPreview = z.object({
  preview: z.literal(true),
  package: z.object({ kind: z.enum(EXPORT_KINDS), key: z.string(), name: z.string(), version: z.string() }),
  language: z.object({ tag: z.string(), locale: z.string(), name: z.string(), dir: z.enum(['ltr', 'rtl']) }),
  fileName: z.string(),
  counts: z.object({ differ: z.number(), ticked: z.number(), flagged: z.number(), imported: z.number(), aiDrafts: z.number() }),
  items: z.array(exportCandidate),
  /** What a file never holds, counted by kind. */
  never: z.object({
    locked: z.number(),
    renames: z.number(),
    templates: z.number(),
    ownInstall: z.object({ words: z.number(), installs: z.array(z.object({ install: z.string(), name: z.string().nullable(), words: z.number() })) }),
    instance: z.number(),
    sites: z.number(),
  }),
});

const exportFile = z.object({
  preview: z.literal(false),
  /** `<package key>-<version>.<tag>.adminium-words.json`. */
  fileName: z.string(),
  words: z.number(),
  file: adminiumWordsFile,
});

export const exportForAdminiumReply = z.discriminatedUnion('preview', [exportPreview, exportFile]);

// --- Fill with AI ---------------------------------------------------------------

const fillTerms = z.object({
  /** Kept as they are, untranslated: a brand, a product's name. */
  keep: z.array(z.string().min(1).max(80)).max(50).default([]),
  /** Always translated one way. */
  map: z.array(z.object({ from: z.string().min(1).max(80), to: z.string().min(1).max(80) })).max(50).default([]),
});

export const fillBody = z.object({
  scope: z.string().min(1).max(96),
  install: z.string().max(120).default(''),
  locale: z.string().min(2).max(35),
  /** The parts to fill; all of them when left out. */
  parts: z.array(z.string().min(1).max(64)).max(16).optional(),
  terms: fillTerms.optional(),
  /** Needs `llm.run`, as do `model` and a cap past the person's limit. */
  connectionId: z.string().min(1).max(64).optional(),
  model: z.string().min(1).max(200).optional(),
  capTokens: z.number().int().min(1_000).max(50_000_000).optional(),
});

const aboutPriceView = z.object({
  usd: z.number(),
  model: z.string(),
  name: z.string(),
  inPerMillion: z.number(),
  outPerMillion: z.number(),
  /** The day the list price was read: "list price on <date>". */
  listPriceOn: z.string(),
});

export const fillEstimateReply = z.object({
  scope: z.string(),
  install: z.string(),
  locale: z.string(),
  tag: z.string(),
  language: z.string(),
  connection: z.object({ id: z.string(), provider: z.string(), model: z.string().nullable(), operator: z.boolean() }).nullable(),
  /** Why no AI can be called here, or null: `no-provider` (none set up), `network-disabled` (no calls out). */
  noConnection: z.string().nullable(),
  mayChoose: z.boolean(),
  /** The per-run limit of a person who may not choose; null for one who may. */
  limit: z.number().nullable(),
  parts: z.array(z.object({ part: z.string(), words: z.number() })),
  leftAlone: z.object({ locked: z.number(), drafts: z.number(), people: z.number(), shipped: z.number() }),
  terms: z.object({ keep: z.array(z.string()), map: z.array(z.object({ from: z.string(), to: z.string() })) }),
  words: z.number(),
  batches: z.number(),
  tokensIn: z.number(),
  /** What the answers are expected to take. */
  tokensOut: z.number(),
  /** The room the model is given to think, at most, across the batches; billed as output as far as it is used. */
  thinking: z.number(),
  /** Only for a model with a list price here (`translations/fill/prices.ts`); any other model shows tokens only. */
  price: aboutPriceView.nullable(),
  cap: z.object({ tokens: z.number(), suggested: z.number(), overspend: z.number(), overLimit: z.boolean() }),
  checks: z.object({
    room: z.object({ ok: z.boolean(), usedBytes: z.number(), budgetBytes: z.number(), expectedBytes: z.number() }),
    allowance: z.object({ ok: z.boolean(), operator: z.boolean(), left: z.number().nullable() }),
    drafts: z.object({ shown: z.boolean() }),
  }),
});

const runWord = z.object({ part: z.string(), key: z.string() });

export const fillRunView = z.object({
  id: z.string(),
  scope: z.string(),
  install: z.string(),
  locale: z.string(),
  tag: z.string(),
  status: z.enum(['queued', 'running', 'paused', 'done', 'cancelled', 'failed', 'undone']),
  /** Why a paused run stopped by itself: its cap, the operator's allowance, the package's room; null when a person paused it. */
  stopped: z.enum(['cap', 'allowance', 'room']).nullable(),
  connectionId: z.string().nullable(),
  model: z.string().nullable(),
  capTokens: z.number(),
  reservedTokens: z.number(),
  spentIn: z.number(),
  spentOut: z.number(),
  price: aboutPriceView.nullable(),
  parts: z.array(z.string()),
  terms: z.object({ keep: z.array(z.string()), map: z.array(z.object({ from: z.string(), to: z.string() })) }),
  total: z.number(),
  written: z.number(),
  left: z.number(),
  skipped: z.number(),
  batches: z.number(),
  /** Its drafts nobody approved yet. */
  drafts: z.number(),
  needYou: z.array(
    runWord.extend({
      english: z.string(),
      text: z.string(),
      problems: z.array(z.string()),
      suggestion: z.object({ text: z.string(), problems: z.array(z.string()), at: z.number() }).nullable(),
      /** Somebody wrote the word since. */
      resolved: z.boolean(),
    }),
  ),
  failed: z.array(runWord.extend({ why: z.string() })),
  waitUntil: z.number().nullable(),
  error: z.string().nullable(),
  undone: z.object({ at: z.number(), removed: z.number(), approvedKept: z.number(), personKept: z.number() }).nullable(),
  startedBy: z.object({ id: z.string(), name: z.string().nullable() }).nullable(),
  createdAt: z.number(),
  updatedAt: z.number(),
  finishedAt: z.number().nullable(),
});

export const fillRunParams = z.object({ id: z.string().min(1).max(64) });
export const fillRunsQuery = z.object({ scope: z.string().min(1).max(96), install: z.string().max(120).default(''), locale: z.string().min(2).max(35) });
export const fillRunsReply = z.object({ items: z.array(fillRunView) });
export const fillResumeBody = z.object({ capTokens: z.number().int().min(1_000).max(50_000_000).optional() }).default({});
export const fillUndoReply = fillRunView.extend({ stoppedFirst: z.boolean() });
export const fillSuggestBody = runWord.extend({
  part: z.string().min(1).max(64),
  key: z.string().min(1).max(1000),
  /** The text turned down; the run's own when left out. */
  rejected: z.string().max(4000).optional(),
  reason: z.string().max(500).optional(),
});
export const fillSuggestReply = z.object({ part: z.string(), key: z.string(), english: z.string(), text: z.string(), problems: z.array(z.string()) });
export const fillRetryBody = z.object({ keys: z.array(runWord.extend({ part: z.string().min(1).max(64), key: z.string().min(1).max(1000) })).min(1).max(1000).optional() }).default({});

export const aiStateReply = z.object({
  connection: z.object({ id: z.string(), provider: z.string(), model: z.string().nullable() }).nullable(),
  /** Why no AI can be called here, or null: the screens' "no AI connection" banner. */
  noConnection: z.string().nullable(),
  /** May fill with AI (`translations.ai`), and may choose the connection and model (`llm.run`). */
  mayFill: z.boolean(),
  mayChoose: z.boolean(),
  limit: z.number().nullable(),
  languages: z.array(z.object({ locale: z.string(), tag: z.string(), showDrafts: z.boolean(), hiddenDrafts: z.number() })),
});

export const aiDraftsBody = z.object({ locale: z.string().min(2).max(35), show: z.boolean() });
export const aiDraftsReply = z.object({ ok: z.literal(true), locale: z.string(), show: z.boolean(), hiddenDrafts: z.number(), version: z.number() });

export const aiLimitsReply = z.object({
  /** What a role with no limit of its own may spend in one run. */
  default: z.number(),
  roles: z.array(z.object({ id: z.string(), name: z.string(), slug: z.string(), tokens: z.number().nullable(), fills: z.boolean(), chooses: z.boolean() })),
});
export const aiLimitParams = z.object({ roleId: z.string().min(1).max(40) });
export const aiLimitBody = z.object({ tokens: z.number().int().min(1_000).max(50_000_000).nullable() });
