// SPDX-License-Identifier: MIT
/**
 * The hash that says whether an app's template is still as the app shipped it
 * (`contentHash` on its row). Its own file, importing no template code: both
 * the installer and the built-in templates' module read it.
 */
import { createHash } from 'node:crypto';

import type { EmailTemplate } from '@adminium/meta';

import { canonicalJson } from '../apps/canonical-json.js';

/**
 * What a row says beyond its text, where it says more than a plain template:
 * a campaign, a purpose, its own brand, the files it carries (by their ids,
 * which are made from the files' bytes). Left out at the defaults, so a row
 * an earlier release hashed hashes the same now.
 */
function envelopeOf(row: Partial<Pick<EmailTemplate, 'kind' | 'category' | 'brand' | 'attachments'>>): Record<string, unknown> {
  return {
    ...(row.kind === undefined || row.kind === 'template' ? {} : { kind: row.kind }),
    ...(row.category === undefined || row.category === 'transactional' ? {} : { category: row.category }),
    ...(row.brand === undefined || row.brand === null ? {} : { brand: row.brand }),
    ...(row.attachments === undefined || row.attachments.length === 0 ? {} : { attachments: row.attachments.map((attachment) => attachment.id) }),
  };
}

/** A template's text as the store keeps it, hashed the same however the JSON was ordered. */
export function contentHashOf(row: Pick<EmailTemplate, 'name' | 'subject' | 'preheader' | 'footer' | 'blocks'> & Partial<Pick<EmailTemplate, 'kind' | 'category' | 'brand' | 'attachments'>>): string {
  return createHash('sha256')
    .update(canonicalJson({ name: row.name, subject: row.subject, preheader: row.preheader, footer: row.footer, blocks: row.blocks, ...envelopeOf(row) }))
    .digest('hex');
}
