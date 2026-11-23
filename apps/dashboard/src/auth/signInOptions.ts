// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Whether anybody on this server signs in with a name instead of an address.
 * Asked before anybody is signed in. When it cannot be asked, the form stays
 * the plain email form it has always been.
 */
import { useQuery } from '@tanstack/react-query';

import { api } from '../app/api.js';

export function useSignInNames(): boolean {
  const options = useQuery({
    queryKey: ['auth', 'sign-in-options'],
    queryFn: () => api.get<{ names: boolean }>('/api/v1/auth/sign-in-options'),
    staleTime: 60_000,
    retry: false,
  });
  return options.data?.names === true;
}
