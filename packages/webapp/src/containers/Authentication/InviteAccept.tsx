import { Redirect, useParams } from 'react-router-dom';
import { InviteAcceptForm } from './InviteAcceptForm';
import {
  InviteAcceptProvider,
  useInviteAcceptContext,
} from './InviteAcceptProvider';
import { InviteJoinExisting } from './InviteJoinExisting';
import { AuthInsider } from '@/containers/Authentication/AuthInsider';
import { useIsAuthenticated } from '@/hooks/state';

/**
 * Authentication invite page.
 */
export function Invite() {
  const { token } = useParams<{ token: string }>();

  return (
    <AuthInsider>
      <InviteAcceptProvider token={token}>
        <InviteAcceptStep />
      </InviteAcceptProvider>
    </AuthInsider>
  );
}

/**
 * Someone with an account joins as themselves; anyone else sets one up.
 */
function InviteAcceptStep() {
  const { inviteMeta } = useInviteAcceptContext();
  const isAuthenticated = useIsAuthenticated();

  if (inviteMeta?.existingAccount) {
    return <InviteJoinExisting />;
  }
  return isAuthenticated ? <Redirect to={'/'} /> : <InviteAcceptForm />;
}
