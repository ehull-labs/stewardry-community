import { useLocation } from 'react-router-dom';
import { Authentication } from './Authentication';
import { isInviteAcceptPath } from './inviteReturn';
import { EnsureAuthNotAuthenticated } from '@/components/Guards/EnsureAuthNotAuthenticated';

export function AuthenticationPage() {
  const { pathname } = useLocation();

  // An invite can reach someone who is signed in: the page decides for itself.
  if (isInviteAcceptPath(pathname)) {
    return <Authentication />;
  }
  return (
    <EnsureAuthNotAuthenticated>
      <Authentication />
    </EnsureAuthNotAuthenticated>
  );
}
