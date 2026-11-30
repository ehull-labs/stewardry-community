import React from 'react';
import { Redirect } from 'react-router-dom';
import { useCurrentOrganization } from '@/hooks/query';

interface EnsureOrganizationIsReadyProps {
  children: React.ReactNode;
  redirectTo?: string;
}

function EnsureOrganizationIsReady({
  // #ownProps
  children,
  redirectTo = '/setup',
}: EnsureOrganizationIsReadyProps) {
  const { data: organization, isSuccess } = useCurrentOrganization();
  const isOrganizationReady = !!organization?.isReady;

  // No verdict while the query is loading or has failed — redirecting on
  // missing data would dump a signed-in user into the setup wizard whenever
  // the API request fails.
  if (!isSuccess) {
    return null;
  }
  return isOrganizationReady ? (
    <>{children}</>
  ) : (
    <Redirect to={{ pathname: redirectTo }} />
  );
}

export default EnsureOrganizationIsReady;
