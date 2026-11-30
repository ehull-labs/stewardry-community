import { Button, Callout, Intent, Spinner } from '@blueprintjs/core';
import { useEffect, useState } from 'react';
import BodyClassName from 'react-body-classname';
import { Redirect, useLocation } from 'react-router-dom';
import styled from 'styled-components';
import {
  DESKTOP_AUTHORIZE_PATH,
  desktopRedirect,
  forgetDesktopReturn,
  isLoopbackRedirect,
  rememberDesktopReturn,
} from './desktopReturn';
import { StewardryLogo } from '@/components/Stewardry';
import {
  AuthHeading,
  AuthInsiderCard,
} from '@/containers/Authentication/_components';
import {
  buildScopeLabels,
  getScopeLabel,
} from '@/containers/Marketplace/_utils';
import { useCurrentOrganization } from '@/hooks/query';
import { useApiKeyScopes } from '@/hooks/query/marketplace/queries';
import { useIsAuthenticated } from '@/hooks/state';
import useApiRequest from '@/hooks/useRequest';
import '@/style/pages/Authentication/Auth.scss';

/**
 * The desktop app's browser sign-in. The desktop opens this page with
 * the address it is listening on and a PKCE challenge; the person signs in
 * here — with a passkey, or a password and authenticator code — and allows
 * the device. The one-time code then goes to the desktop's own address.
 */
export function DesktopAuthorizePage() {
  const isAuthenticated = useIsAuthenticated();
  const location = useLocation();
  useEffect(() => {
    if (isAuthenticated) forgetDesktopReturn();
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    rememberDesktopReturn(`${DESKTOP_AUTHORIZE_PATH}${location.search}`);
    return <Redirect to={{ pathname: '/auth/login' }} />;
  }
  return (
    <BodyClassName className={'authentication'}>
      <Column>
        <Logo>
          <StewardryLogo size={38} />
        </Logo>
        <DesktopAuthorize search={location.search} />
      </Column>
    </BodyClassName>
  );
}

type Step = 'asking' | 'sending' | 'sent' | 'cancelled';

function DesktopAuthorize({ search }: { search: string }) {
  const params = new URLSearchParams(search);
  const redirectUri = params.get('redirect_uri');
  const challenge = params.get('code_challenge') ?? '';
  const method = params.get('code_challenge_method') ?? '';
  const state = params.get('state') ?? '';
  const device = params.get('device') || 'this computer';
  const scopes = (params.get('scope') ?? '').split(' ').filter(Boolean);

  const apiRequest = useApiRequest();
  const { data: scopeOptions } = useApiKeyScopes();
  const { data: organization } = useCurrentOrganization({});
  const [step, setStep] = useState<Step>('asking');
  const [problem, setProblem] = useState<string | null>(null);

  if (!isLoopbackRedirect(redirectUri) || !challenge || !state) {
    return (
      <AuthInsiderCard>
        <AuthHeading>This link can't sign in the desktop app</AuthHeading>
        <p>
          It wasn't made by the desktop app, or it is incomplete. Start the
          sign-in again from the app.
        </p>
      </AuthInsiderCard>
    );
  }

  const labels = buildScopeLabels(scopeOptions);
  const reads = scopes.filter((scope) => scope.endsWith(':read'));
  const changes = scopes.filter((scope) => !scope.endsWith(':read'));
  const organizationName =
    (organization as any)?.metadata?.name ?? (organization as any)?.name;

  const allow = async () => {
    setStep('sending');
    setProblem(null);
    try {
      const response = await apiRequest.post('desktop/sign-in/authorize', {
        redirect_uri: redirectUri,
        code_challenge: challenge,
        code_challenge_method: method,
        scopes,
        device_name: device,
      });
      setStep('sent');
      window.location.assign(
        desktopRedirect(redirectUri, { code: response.data.code, state }),
      );
    } catch (error: any) {
      const data = error?.response?.data;
      setProblem(
        data?.message ??
          data?.errors?.[0]?.message ??
          'Stewardry could not allow this device. Start again from the app.',
      );
      setStep('asking');
    }
  };

  const cancel = () => {
    setStep('cancelled');
    window.location.assign(
      desktopRedirect(redirectUri, { error: 'access_denied', state }),
    );
  };

  if (step === 'sent' || step === 'cancelled') {
    return (
      <AuthInsiderCard>
        <AuthHeading>
          {step === 'sent' ? 'Signed in' : 'Sign-in cancelled'}
        </AuthHeading>
        <p>You can close this tab and go back to the desktop app.</p>
      </AuthInsiderCard>
    );
  }

  return (
    <AuthInsiderCard>
      <AuthHeading>Allow the desktop app to sign in?</AuthHeading>
      <p>
        <b>{device}</b> is asking to use{' '}
        {organizationName ? <b>{organizationName}</b> : 'your organisation'}{' '}
        with a key of its own. You can revoke it any time in Preferences → API
        Keys.
      </p>
      {problem && (
        <Callout intent={Intent.DANGER} style={{ marginBottom: 12 }}>
          {problem}
        </Callout>
      )}
      {!scopeOptions ? (
        <Spinner size={20} />
      ) : (
        <>
          {reads.length > 0 && (
            <ScopeGroup>
              <ScopeHeading>It can see</ScopeHeading>
              <ul>
                {reads.map((scope) => (
                  <li key={scope}>{getScopeLabel(scope, labels)}</li>
                ))}
              </ul>
            </ScopeGroup>
          )}
          {changes.length > 0 && (
            <ScopeGroup>
              <ScopeHeading>It can change</ScopeHeading>
              <ul>
                {changes.map((scope) => (
                  <li key={scope}>{getScopeLabel(scope, labels)}</li>
                ))}
              </ul>
            </ScopeGroup>
          )}
        </>
      )}
      <Actions>
        <Button onClick={cancel} disabled={step === 'sending'}>
          Cancel
        </Button>
        <Button
          intent={Intent.PRIMARY}
          onClick={allow}
          loading={step === 'sending'}
          data-testId={'desktop-authorize-allow'}
        >
          Allow
        </Button>
      </Actions>
    </AuthInsiderCard>
  );
}

const Column = styled.div`
  width: min(384px, calc(100vw - 32px));
  margin: 0 auto 40px;
  padding-top: clamp(40px, 10vh, 80px);
`;
const Logo = styled.header`
  text-align: center;
  margin-bottom: 40px;
`;
const ScopeGroup = styled.div`
  margin: 12px 0;
  ul {
    margin: 4px 0 0;
    padding-left: 18px;
  }
  li {
    margin: 2px 0;
  }
`;
const ScopeHeading = styled.div`
  font-weight: 600;
`;
const Actions = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
`;
