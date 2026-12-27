// SPDX-License-Identifier: MIT
/**
 * Server-side translator wiring.
 *
 * `@adminium/i18n/server` builds the instance; this module is what reaches
 * the meta store for the override rows and resolves a recipient's locale.
 *
 * This is what renders a recipient's mail in THEIR language: `email/render.ts`
 * resolves its strings through this module, falling back to `en_US` when the
 * recipient's locale has no template row. The transport that consumes it lives
 * in `email/config.ts`; delivery is queued by `email/send.ts`.
 */
import { NAMESPACES, type Namespace, type OverrideMap } from '@adminium/i18n';
import { createServerI18n, type I18nInstance } from '@adminium/i18n/server';
import { translationsRepo, userPrefsRepo, type MetaDb } from '@adminium/meta';

/** Every override row for one locale, in the shape the override layer wants. */
export async function loadOverrideMap(meta: MetaDb, locale: string): Promise<OverrideMap> {
  const translations = translationsRepo(meta);
  const map: Record<string, Partial<Record<Namespace, Record<string, string>>>> = {};

  // en-US too: it is the fallback text, so an override on it must be present
  // or a key this locale does not translate renders the compiled English
  // instead of the operator's wording.
  for (const id of new Set([locale, 'en_US'])) {
    const rows = await translations.listLocale(id);
    if (rows.length === 0) continue;
    const tag = id.replaceAll('_', '-');
    for (const row of rows) {
      if (!(NAMESPACES as readonly string[]).includes(row.namespace)) continue;
      const byNs = (map[tag] ??= {});
      const ns = row.namespace as Namespace;
      (byNs[ns] ??= {})[row.key] = row.value;
    }
  }
  return map;
}

/**
 * The locale a message to `userId` should render in: their own preference,
 * else the workspace default, else `en_US`.
 */
export async function recipientLocale(meta: MetaDb, userId: string | null): Promise<string> {
  const resolved = await userPrefsRepo(meta).resolve(userId);
  return resolved.locale;
}

/** Translator for one recipient, overrides included. */
export async function translatorFor(meta: MetaDb, userId: string | null): Promise<I18nInstance> {
  return translatorIn(meta, await recipientLocale(meta, userId));
}

/** Translator for one language, overrides included. */
export async function translatorIn(meta: MetaDb, locale: string): Promise<I18nInstance> {
  return createServerI18n({ locale, overrides: await loadOverrideMap(meta, locale) });
}
