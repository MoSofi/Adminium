// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The upload routes' refusal of a template: a package whose key starts
 * `template-` is remixed into an app of its own in the Designer, from the
 * templates list, and never arrives as an uploaded app or add-on. Refused
 * before any other rule, so the person is told what the file is rather than
 * which of an add-on's rules it breaks.
 */
import { ValidationFailedError } from '../errors.js';
import { isTemplateKey, templateKeyMessage } from './keys.js';

/** Throws when an uploaded package's manifest (parsed, or its bytes) names a template key; anything else passes untouched. */
export function refuseTemplateUpload(manifest: unknown): void {
  let document = manifest;
  if (Buffer.isBuffer(manifest)) {
    try {
      document = JSON.parse(manifest.toString('utf8')) as unknown;
    } catch {
      // Not JSON: the route's own reader says so.
      return;
    }
  }
  const key = typeof document === 'object' && document !== null ? (document as { key?: unknown }).key : undefined;
  if (typeof key === 'string' && isTemplateKey(key)) {
    throw new ValidationFailedError(templateKeyMessage(key), { reason: 'TEMPLATE_KEY', key });
  }
}
