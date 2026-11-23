// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the sign-in screens offer on this server, asked before anybody is signed
 * in: a name instead of an address, and a code off a printed slip. When it
 * cannot be asked, they stay the plain email screens they have always been.
 */
import { useQuery } from '@tanstack/react-query';

import { api } from '../app/api.js';

export interface SignInOptions {
  names: boolean;
  codes: boolean;
}

export function useSignInOptions(): SignInOptions {
  const options = useQuery({
    queryKey: ['auth', 'sign-in-options'],
    queryFn: () => api.get<SignInOptions>('/api/v1/auth/sign-in-options'),
    staleTime: 60_000,
    retry: false,
  });
  return { names: options.data?.names === true, codes: options.data?.codes === true };
}

export function useSignInNames(): boolean {
  return useSignInOptions().names;
}
