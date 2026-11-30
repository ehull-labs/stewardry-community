import { useCallback } from 'react';
import { useAuthActions, useSetGlobalErrors } from './state';
import type { ApiError } from 'openapi-typescript-fetch';
import { forbiddenGlobalErrors } from '@/containers/GlobalErrors/planRefusal';

/**
 * The API answers 401 not only for a dead session but also while the tenant
 * is not built/migrated/seeded yet (EnsureTenantIsInitialized/Seeded guards
 * respond 401 with a TENANT.* typed error during onboarding). Those must not
 * log the user out mid-setup.
 */
export function isTenantNotReadyError(data: unknown): boolean {
  const errors = (data as { errors?: Array<{ type?: string }> })?.errors;
  return (
    Array.isArray(errors) &&
    errors.some(
      (e) => typeof e?.type === 'string' && e.type.startsWith('TENANT.'),
    )
  );
}

/**
 * Returns a stable callback that translates SDK fetcher rejections into
 * global-error Redux state. Mirrors the response interceptor that used to
 * live on the legacy axios instance (see useRequest.tsx), but adapted to
 * openapi-typescript-fetch's ApiError shape (`error.data` instead of
 * `error.response.data`).
 */
export function useApiFetcherOnError() {
  const setGlobalErrors = useSetGlobalErrors();
  const { setLogout } = useAuthActions();

  return useCallback(
    (error: unknown) => {
      const { status, data } = (error as ApiError) ?? {};
      if (typeof status !== 'number') return;

      if (status >= 500) {
        setGlobalErrors({ something_wrong: true });
      }
      if (status === 401 && !isTenantNotReadyError(data)) {
        setGlobalErrors({ session_expired: true });
        setLogout();
      }
      if (status === 403) {
        setGlobalErrors(forbiddenGlobalErrors(data));
      }
      if (status === 429) {
        setGlobalErrors({ too_many_requests: true });
      }
      if (status === 400 && Array.isArray(data?.errors)) {
        const lockedError = data.errors.find(
          (e: { type?: string }) => e.type === 'TRANSACTIONS_DATE_LOCKED',
        );
        if (lockedError) {
          setGlobalErrors({
            transactionsLocked: { ...lockedError.payload },
          });
        }
        if (
          data.errors.find(
            (e: { type?: string }) =>
              e.type === 'ORGANIZATION.SUBSCRIPTION.INACTIVE',
          )
        ) {
          setGlobalErrors({ subscriptionInactive: true });
        }
        if (
          data.errors.find((e: { type?: string }) => e.type === 'USER_INACTIVE')
        ) {
          setGlobalErrors({ userInactive: true });
          setLogout();
        }
      }
    },
    [setGlobalErrors, setLogout],
  );
}
