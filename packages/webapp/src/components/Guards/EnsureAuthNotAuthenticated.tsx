import React from 'react';
import { Redirect } from 'react-router-dom';
import { peekInviteReturn } from '@/containers/Authentication/inviteReturn';
import { peekDesktopReturn } from '@/containers/DesktopSignIn/desktopReturn';
import { peekInstallReturn } from '@/containers/Marketplace/InstallConsent/installReturn';
import { useIsAuthenticated } from '@/hooks/state';

interface EnsureAuthNotAuthenticatedProps {
  children: React.ReactNode;
  redirectTo?: string;
}

export function EnsureAuthNotAuthenticated({
  children,
  redirectTo = '/',
}: EnsureAuthNotAuthenticatedProps) {
  const isAuthenticated = useIsAuthenticated();

  if (!isAuthenticated) return <>{children}</>;
  // Signed in for the desktop app, an invite or an app install: back to the
  // page that asked.
  const returnTo =
    peekDesktopReturn() ?? peekInviteReturn() ?? peekInstallReturn();
  return returnTo ? (
    <Redirect to={returnTo} />
  ) : (
    <Redirect to={{ pathname: redirectTo }} />
  );
}
