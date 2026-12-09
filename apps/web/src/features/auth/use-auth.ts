'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type ForgotPasswordRequest,
  forgotPasswordResponseSchema,
  type LoginRequest,
  type PublicUser,
  type RegisterRequest,
  type ResetPasswordRequest,
  userResponseSchema,
} from '@whipl/shared';

import { ApiError, apiRequest, resetCsrfToken } from '../../lib/api-client';
import { queryKeys } from '../../lib/query-client';

/** The signed-in user, or null for a visitor. */
export function useSession() {
  return useQuery({
    queryKey: queryKeys.me.session(),
    queryFn: async ({ signal }): Promise<PublicUser | null> => {
      try {
        return (await apiRequest('/auth/me', { schema: userResponseSchema, signal })).user;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 60_000,
  });
}

/**
 * After login, register or logout the API rotates the session id, and the CSRF token is bound
 * to it (API_SPECIFICATION.md §4.2): drop the cached token and every per-user query.
 */
function useSessionChanged() {
  const queryClient = useQueryClient();
  return (user: PublicUser | null) => {
    resetCsrfToken();
    queryClient.removeQueries({ queryKey: queryKeys.me.all });
    queryClient.removeQueries({ queryKey: queryKeys.admin.all });
    queryClient.setQueryData(queryKeys.me.session(), user);
  };
}

// Forms show their own errors next to the fields, so these mutations skip the global toast.

export function useLogin() {
  const sessionChanged = useSessionChanged();
  return useMutation({
    mutationFn: (body: LoginRequest) =>
      apiRequest('/auth/login', { method: 'POST', body, schema: userResponseSchema }),
    onSuccess: ({ user }) => {
      sessionChanged(user);
    },
    meta: { toast: false },
  });
}

export function useRegister() {
  const sessionChanged = useSessionChanged();
  return useMutation({
    mutationFn: (body: RegisterRequest) =>
      apiRequest('/auth/register', { method: 'POST', body, schema: userResponseSchema }),
    onSuccess: ({ user }) => {
      sessionChanged(user);
    },
    meta: { toast: false },
  });
}

export function useLogout() {
  const sessionChanged = useSessionChanged();
  return useMutation({
    mutationFn: () => apiRequest('/auth/logout', { method: 'POST' }),
    // Signed out on this device either way: an expired session is already gone on the server.
    onSettled: () => {
      sessionChanged(null);
    },
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (body: ForgotPasswordRequest) =>
      apiRequest('/auth/password/forgot', {
        method: 'POST',
        body,
        schema: forgotPasswordResponseSchema,
      }),
    meta: { toast: false },
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (body: ResetPasswordRequest) =>
      apiRequest('/auth/password/reset', { method: 'POST', body }),
    meta: { toast: false },
  });
}
