import { Intent } from '@blueprintjs/core';
import intl from 'react-intl-universal';
import { useHistory } from 'react-router-dom';
import { AuthHeading, AuthInsiderCard, AuthSubmitButton } from './_components';
import { useInviteAcceptContext } from './InviteAcceptProvider';
import { forgetInviteReturn, rememberInviteReturn } from './inviteReturn';
import type { ApiError } from 'openapi-typescript-fetch';
import { AppToaster } from '@/components';
import { useAuthInviteAcceptExisting } from '@/hooks/query';
import { useIsAuthenticated } from '@/hooks/state';

/**
 * For someone who already has an account: they join as themselves, so there is
 * no password to choose, only a sign-in if they aren't signed in yet.
 */
export function InviteJoinExisting() {
  const history = useHistory();
  const isAuthenticated = useIsAuthenticated();
  const { token, inviteMeta } = useInviteAcceptContext();
  const { mutateAsync: joinMutate, isPending } = useAuthInviteAcceptExisting({
    retry: false,
  });
  const email = inviteMeta?.email ?? '';
  const organizationName = inviteMeta?.organizationName ?? '';

  const handleSignIn = () => {
    rememberInviteReturn(`/auth/invite/${token}/accept`);
    history.push('/auth/login');
  };

  const handleJoin = () => {
    joinMutate(token)
      .then(() => {
        forgetInviteReturn();
        AppToaster.show({
          message: intl.get('invite_existing.joined', {
            organization: organizationName,
          }),
          intent: Intent.SUCCESS,
        });
        history.push('/');
      })
      .catch((response: ApiError) => {
        const errors =
          (response.data?.errors as Array<{ type?: string }> | undefined) ?? [];

        AppToaster.show({
          message: errors.find((e) => e.type === 'INVITE_NOT_FOR_THIS_ACCOUNT')
            ? intl.get('invite_existing.wrong_account', { email })
            : intl.get('invite_existing.failed'),
          intent: Intent.DANGER,
        });
      });
  };

  return (
    <AuthInsiderCard>
      <AuthHeading>
        {intl.get('invite_existing.join', { organization: organizationName })}
      </AuthHeading>
      <p>{intl.get('invite_existing.has_account', { email })}</p>
      {isAuthenticated ? (
        <AuthSubmitButton
          fill
          large
          intent={Intent.PRIMARY}
          loading={isPending}
          onClick={handleJoin}
        >
          {intl.get('invite_existing.join', { organization: organizationName })}
        </AuthSubmitButton>
      ) : (
        <AuthSubmitButton
          fill
          large
          intent={Intent.PRIMARY}
          onClick={handleSignIn}
        >
          {intl.get('invite_existing.sign_in')}
        </AuthSubmitButton>
      )}
    </AuthInsiderCard>
  );
}
