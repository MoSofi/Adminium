// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A template's key, and the refusal every door that is not the templates list
 * says of one. Its own module, with nothing heavy in it, so the app and
 * add-on doors can ask without loading the templates list's reader.
 */
import { TEMPLATE_KEY_PREFIX } from '@adminium/manifest';

/**
 * Whether a key belongs to the templates list: anything that starts
 * `template-`. Such a key is resolved from that list only, and refused
 * everywhere an app or an add-on is listed, downloaded or uploaded.
 */
export function isTemplateKey(key: string): boolean {
  return key.startsWith(TEMPLATE_KEY_PREFIX);
}

/** The words every door that refuses a template key says. */
export function templateKeyMessage(key: string): string {
  return `"${key}" is a template. A template is remixed into an app of its own in Adminium Designer; it is never installed or uploaded.`;
}
