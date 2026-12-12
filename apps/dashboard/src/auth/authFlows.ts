// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The auth flows past the sign-in form, against `/api/v1/auth/*`: the step-up code (`/otp`) and the password
 * reset (`/forgot`, `/reset`). Apart from `authApi.ts` because the sign-in form is in the first paint and these
 * screens are not.
 */
import { api } from '../app/api.js';
import type { SessionUser } from '../app/bootstrap.js';
import { CHALLENGE_KEY } from './authApi.js';

export async function verify2fa(challengeToken: string, code: string): Promise<SessionUser> {
  const { data } = await api.post<{ data: { user: SessionUser } }>('/api/v1/auth/2fa/verify', {
    challengeToken,
    code,
  });
  return data.user;
}

export async function forgotPassword(email: string): Promise<void> {
  await api.post('/api/v1/auth/password/forgot', { email });
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  await api.post('/api/v1/auth/password/reset', { token, newPassword });
}

export function readChallenge(): {
  challengeToken: string;
  returnTo: string | null;
  next: string | null;
} | null {
  try {
    const raw = sessionStorage.getItem(CHALLENGE_KEY);
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as { challengeToken?: unknown; returnTo?: unknown; next?: unknown };
    if (typeof parsed.challengeToken !== 'string') return null;
    return {
      challengeToken: parsed.challengeToken,
      returnTo: typeof parsed.returnTo === 'string' ? parsed.returnTo : null,
      // Re-guarded on read: sessionStorage is same-origin-writable, and the
      // document navigation below it must stay path-only whatever is stored.
      next:
        typeof parsed.next === 'string' && parsed.next.startsWith('/') && !parsed.next.startsWith('//')
          ? parsed.next
          : null,
    };
  } catch {
    return null;
  }
}

export function clearChallenge(): void {
  try {
    sessionStorage.removeItem(CHALLENGE_KEY);
  } catch {
    // ignore
  }
}
