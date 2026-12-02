// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT EVERY COPY OF A MAIL CARRIES, WHOEVER EDITED IT (`mustCarry`).
 *
 * An update leaves a template its operator edited alone (`manifest-outbox.ts`),
 * which is right for wording and wrong for the lines the law asks an order's
 * confirmation to carry: the terms the order was placed under, the
 * withdrawal information, the model form. So a template may name blocks
 * (`emailTemplates[].mustCarry`, by id) that every copy carries: a copy that
 * leaves one out, or keeps its id but no longer reads what the app's own
 * block reads, is sent with the app's block added at the end, in the copy's
 * language (else US English). The operator's own words stay as they are; the
 * stored template is not changed.
 */
import { placeholderNames, type Manifest } from '@adminium/manifest';

import { installTemplateKey } from '../installs/resolve.js';

type AppManifest = Extract<Manifest, { kind: 'app' }>;
type ShippedTemplate = NonNullable<AppManifest['emailTemplates']>[number];

/** The app's own template a stored key is, by its key as an install of it stores it. */
export function shippedTemplateOf(manifest: { emailTemplates?: unknown } | null, storedKey: string, install: { key: string; slug: string }): ShippedTemplate | null {
  const templates = Array.isArray(manifest?.emailTemplates) ? (manifest.emailTemplates as ShippedTemplate[]) : [];
  return templates.find((template) => template.key === storedKey || installTemplateKey(template.key, install) === storedKey) ?? null;
}

type Block = Record<string, unknown>;

/** What a block prints: the placeholders of its words. The value it is merely shown with does not count. */
function reads(block: unknown): Set<string> {
  const data = typeof block === 'object' && block !== null ? (block as Block)['data'] : undefined;
  return new Set(placeholderNames([data]));
}

/** The stored template, with each must-carry block it lacks added from the app's own, in its language. */
export function withMustCarry<T extends { blocks: readonly unknown[]; locale?: string | undefined }>(stored: T, shipped: ShippedTemplate | null, locale: string): T {
  const ids = shipped?.mustCarry ?? [];
  if (shipped === null || ids.length === 0) return stored;
  const tag = (stored.locale ?? locale).replace(/_/g, '-');
  const content = shipped.locales[tag] ?? shipped.locales['en-US'];
  if (content === undefined) return stored;
  const have = stored.blocks.filter((block): block is Block => typeof block === 'object' && block !== null);
  const added: Block[] = [];
  for (const block of content.blocks) {
    if (block.id === undefined || !ids.includes(block.id)) continue;
    const mine = have.find((one) => one['id'] === block.id);
    const owed = reads(block);
    if (mine !== undefined && [...owed].every((name) => reads(mine).has(name))) continue;
    // Its own id, unless the copy holds a block of that id already (its text changed): then a second one beside it.
    added.push({ ...block, id: mine === undefined ? block.id : `${block.id}-carried` });
  }
  return added.length === 0 ? stored : { ...stored, blocks: [...stored.blocks, ...added] };
}
