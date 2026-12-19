// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Whether Adminium Studio is on for this server, where, and with which key.
 *
 * Studio runs its presets on adminium.app, never on the install: the install only
 * forwards what a preset asks for and keeps what comes back. The operator
 * says where (`ADMINIUM_STUDIO_URL`); unset, Studio is off and its routes
 * answer 404 `STUDIO_OFF`.
 *
 * The key is `ADMINIUM_STUDIO_KEY` when set (an account's Studio key, for a
 * server adminium.app does not host). Otherwise the install's AI gateway
 * token (`ADMINIUM_AI_COMPATIBLE_API_KEY`), and only while the gateway's
 * address has Studio's origin: a server pointed at its own OpenAI-compatible
 * model keeps that model's key, which is never sent to Studio. Both come from
 * the operator's environment alone, never from a project's `.env` read later.
 */
import type { Env } from '../config/env.js';

export interface StudioConfig {
  /** The API's base, without a trailing `/` (`https://adminium.app/studio/v1`). */
  url: string;
  /** Sent as `Authorization: Bearer …`, and nowhere else: never logged, never in an answer. */
  key: string;
}

type StudioEnv = Pick<Env, 'ADMINIUM_STUDIO_URL' | 'ADMINIUM_STUDIO_KEY' | 'ADMINIUM_AI_COMPATIBLE_API_KEY' | 'ADMINIUM_AI_COMPATIBLE_BASE_URL'>;

const originOf = (address: string | undefined): string | null => {
  if (address === undefined) return null;
  try {
    return new URL(address).origin;
  } catch {
    return null;
  }
};

/** Studio's address and key, or null when Studio is off (no address, or no key that may go there). */
export function studioConfig(env: Partial<StudioEnv>): StudioConfig | null {
  const url = env.ADMINIUM_STUDIO_URL?.trim();
  if (url === undefined || url === '') return null;
  const own = env.ADMINIUM_STUDIO_KEY?.trim();
  let key = own === undefined || own === '' ? null : own;
  if (key === null) {
    const gateway = env.ADMINIUM_AI_COMPATIBLE_API_KEY?.trim();
    const sameOrigin = originOf(env.ADMINIUM_AI_COMPATIBLE_BASE_URL) !== null && originOf(env.ADMINIUM_AI_COMPATIBLE_BASE_URL) === originOf(url);
    if (gateway !== undefined && gateway !== '' && sameOrigin) key = gateway;
  }
  if (key === null) return null;
  return { url: url.replace(/\/+$/, ''), key };
}
