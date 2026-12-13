// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The key the Resend account's secrets are sealed under: its API key, its
 * webhook's signing secret and Gmail's forwarding code. Its own salt, so no
 * other secret opens with it.
 */
import { deriveKey } from '../../config/secrets.js';

export const RESEND_KEY_SALT = 'adminium:resend-key:v1';

export function resendKey(masterSecret: string): Buffer {
  return deriveKey(masterSecret, RESEND_KEY_SALT);
}
