// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Changing the app's logo: the upload and the removal, used by Studio's settings alone. Apart from `branding.ts`,
 * whose query the first paint reads (the brand mark).
 */
import { api, csrfHeaders } from './api.js';
import type { BrandingData } from './branding.js';

/**
 * Raw-bytes upload (the route takes the image as the body, not multipart, so
 * the content type IS the declaration — the server re-sniffs it anyway).
 * Not routed through `api` because that client is JSON-only.
 */
export async function uploadBrandingLogo(file: File): Promise<BrandingData> {
  const name = file.name === '' ? 'logo' : file.name;
  const response = await fetch(`/api/v1/branding/logo?filename=${encodeURIComponent(name)}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      accept: 'application/json',
      'content-type': file.type === '' ? 'application/octet-stream' : file.type,
      // Hand-rolled fetch ⇒ hand-rolled CSRF header. Without it
      // every logo upload 403s.
      ...csrfHeaders(),
    },
    body: file,
  });
  const body = (await response.json().catch(() => null)) as
    | { data?: BrandingData; error?: { message?: unknown } }
    | null;
  if (!response.ok) {
    const message =
      typeof body?.error?.message === 'string'
        ? body.error.message
        : `Upload failed with status ${String(response.status)}.`;
    throw new Error(message);
  }
  if (body?.data === undefined) throw new Error('The server returned no branding.');
  return body.data;
}

export async function deleteBrandingLogo(): Promise<BrandingData> {
  return (await api.delete<{ data: BrandingData }>('/api/v1/branding/logo')).data;
}
