import React from 'react';
import { Redirect } from 'react-router-dom';
import { useCurrentOrganization } from '@/hooks/query';
import { useIsOrganizationSetupCompleted } from '@/hooks/state';
import { peekInstallReturn } from '@/containers/Marketplace/InstallConsent/installReturn';

interface EnsureOrganizationIsNotReadyProps {
  children: React.ReactNode;
}

/**
 * Ensures organization is not ready.
 */
function EnsureOrganizationIsNotReady({
  children,
}: EnsureOrganizationIsNotReadyProps) {
  const { data: organization } = useCurrentOrganization();
  const isOrganizationReady = !!organization?.isReady;
  const isOrganizationSetupCompleted = useIsOrganizationSetupCompleted();

  return isOrganizationReady && !isOrganizationSetupCompleted ? (
    // A new company set up on the way to installing an app goes on to approve it.
    <Redirect to={{ pathname: peekInstallReturn() ?? '/' }} />
  ) : (
    <>{children}</>
  );
}

export default EnsureOrganizationIsNotReady;
