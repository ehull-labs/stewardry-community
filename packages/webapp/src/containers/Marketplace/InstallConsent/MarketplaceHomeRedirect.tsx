import React from 'react';
import { Redirect } from 'react-router-dom';

/**
 * `/marketplace` used to be the in-app directory. Browsing now happens on an
 * outside marketplace, so the old address lands on the installed apps.
 */
export function MarketplaceHomeRedirect() {
  return <Redirect to="/marketplace/installed" />;
}
