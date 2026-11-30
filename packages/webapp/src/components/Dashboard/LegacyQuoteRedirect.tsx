import { Redirect, useLocation } from 'react-router-dom';
import { legacyQuotePathFor } from '@/routes/legacyQuoteRoutes';

/**
 * Sends an old `/estimates/…` URL to the `/quotes/…` page it moved to.
 * @returns {JSX.Element | null}
 */
export function LegacyQuoteRedirect() {
  const location = useLocation();
  const to = legacyQuotePathFor(location);

  return to ? <Redirect to={to} /> : null;
}
