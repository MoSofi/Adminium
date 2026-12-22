// SPDX-License-Identifier: MIT
/**
 * Whether this server has a streaming video service, from the operator's
 * environment: `ADMINIUM_VIDEO_URL`, `ADMINIUM_VIDEO_API_KEY` and
 * `ADMINIUM_VIDEO_WEBHOOK_SECRET`, all three, or none is used. One set and
 * not the others is said once at boot, and the seam stays off: a key with
 * no address, or an address with no webhook secret, is never half used.
 */
import type { Env } from '../config/env.js';
import { adminiumVideoProvider, type VideoProvider } from './provider.js';

type VideoEnv = Partial<Pick<Env, 'ADMINIUM_VIDEO_URL' | 'ADMINIUM_VIDEO_API_KEY' | 'ADMINIUM_VIDEO_WEBHOOK_SECRET'>>;

export type VideoConfig = { on: true; url: string; apiKey: string; webhookSecret: string } | { on: false; missing: string[] };

const NAMES = ['ADMINIUM_VIDEO_URL', 'ADMINIUM_VIDEO_API_KEY', 'ADMINIUM_VIDEO_WEBHOOK_SECRET'] as const;

export function videoConfigOf(env: VideoEnv): VideoConfig {
  const url = env.ADMINIUM_VIDEO_URL?.trim() ?? '';
  const apiKey = env.ADMINIUM_VIDEO_API_KEY?.trim() ?? '';
  const webhookSecret = env.ADMINIUM_VIDEO_WEBHOOK_SECRET?.trim() ?? '';
  const values = [url, apiKey, webhookSecret];
  if (values.every((one) => one !== '')) return { on: true, url, apiKey, webhookSecret };
  return { on: false, missing: values.some((one) => one !== '') ? NAMES.filter((_, i) => values[i] === '') : [] };
}

/** The provider for this environment, or null; `warn` hears a half-set environment once. */
export function videoProviderFrom(env: VideoEnv, opts: { warn: (message: string) => void; fetchImpl?: typeof fetch }): VideoProvider | null {
  const config = videoConfigOf(env);
  if (!config.on) {
    if (config.missing.length > 0) opts.warn(`The video service is off: ${config.missing.join(', ')} ${config.missing.length === 1 ? 'is' : 'are'} not set.`);
    return null;
  }
  return adminiumVideoProvider({ baseUrl: config.url, apiKey: config.apiKey, webhookSecret: config.webhookSecret, ...(opts.fetchImpl === undefined ? {} : { fetchImpl: opts.fetchImpl }) });
}
