import React from 'react';
import { Redirect, useLocation } from 'react-router-dom';
import { useIsAuthenticated } from '@/hooks/state';
import { rememberInstallReturn } from '@/containers/Marketplace/InstallConsent/installReturn';

interface EnsureAuthenticatedProps {
  children: React.ReactNode;
  redirectTo?: string;
}

export function EnsureAuthenticated({
  children,
  redirectTo = '/auth/login',
}: EnsureAuthenticatedProps) {
  const isAuthenticated = useIsAuthenticated();
  const { pathname } = useLocation();

  if (isAuthenticated) return <>{children}</>;

  // Arrived from a marketplace's Install button: come back to approve it once
  // signed in, or signed up and set up. Only install paths are remembered.
  rememberInstallReturn(pathname);
  return <Redirect to={{ pathname: redirectTo }} />;
}
