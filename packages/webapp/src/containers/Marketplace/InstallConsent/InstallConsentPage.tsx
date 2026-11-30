import { Button, Checkbox, Intent, Spinner } from '@blueprintjs/core';
import React, { useEffect, useMemo, useState } from 'react';
import intl from 'react-intl-universal';
import { useHistory, useParams } from 'react-router-dom';
import styled from 'styled-components';
import { AppAvatar } from '../_components';
import {
  buildScopeLabels,
  findAppInstallation,
  getRequestedScopes,
  getScopeLabel,
} from '../_utils';
import { useOpenInstalledApp } from '../useOpenInstalledApp';
import { InstallAppApiKeyView } from './InstallAppApiKeyView';
import { forgetInstallReturn } from './installReturn';
import { getScopeLevel } from './scopeLevel';
import type { AppInstallation } from '@/hooks/query/marketplace';
import { AppToaster, DashboardPageContent } from '@/components';
import {
  useApiKeyScopes,
  useInstallMarketplaceApp,
  useMarketplaceApp,
  useMarketplaceInstallations,
} from '@/hooks/query/marketplace';
import { useCurrentOrganizationName } from '@/hooks/query/organization/queries';

const INSTALLED_APPS_PATH = '/marketplace/installed';

interface Installed {
  installation: AppInstallation | null;
  grantedScopes: string[];
  /** Shown once, when the app couldn't be handed its key directly. */
  apiKey: string | null;
}

/**
 * Where a marketplace's Install button lands: the person sees the app and
 * what it asks for, unticks anything they don't want it to have, and approves.
 * The grant happens here, inside the organisation, never on the marketplace.
 * @returns {JSX.Element}
 */
export function InstallConsentPage() {
  const { slug } = useParams<{ slug: string }>();
  const history = useHistory();
  const organizationName = useCurrentOrganizationName();

  const {
    data: app,
    isLoading: isAppLoading,
    isError: isAppError,
  } = useMarketplaceApp(slug, { retry: false });
  const { data: scopeOptions } = useApiKeyScopes();
  const { data: installations, isLoading: isInstallationsLoading } =
    useMarketplaceInstallations();
  const { mutateAsync: installApp, isPending } = useInstallMarketplaceApp();
  const { openInstalledApp, isOpening } = useOpenInstalledApp();

  const [unticked, setUnticked] = useState<string[]>([]);
  const [installed, setInstalled] = useState<Installed | null>(null);

  // Reaching the page is the end of the sign-in detour that led here.
  useEffect(() => forgetInstallReturn(), []);

  const requestedScopes = getRequestedScopes(app);
  const scopeLabels = useMemo(
    () => buildScopeLabels(app?.scopes, scopeOptions),
    [app, scopeOptions],
  );
  const selectedScopes = requestedScopes.filter(
    (scope) => !unticked.includes(scope),
  );
  const existing = findAppInstallation(installations, app);
  const appName = app?.name ?? intl.get('marketplace.this_app');
  const backToInstalled = () => history.push(INSTALLED_APPS_PATH);

  const handleToggle = (scope: string) =>
    setUnticked((current) =>
      current.includes(scope)
        ? current.filter((s) => s !== scope)
        : [...current, scope],
    );

  const handleApprove = () => {
    installApp({ slug, scopes: selectedScopes })
      .then((response) => {
        const delivered = Boolean(
          (response as { keyDelivered?: boolean })?.keyDelivered,
        );
        setInstalled({
          installation: response?.installation ?? null,
          grantedScopes: selectedScopes,
          apiKey: delivered ? null : response?.apiKey?.key || null,
        });
      })
      .catch(() => {
        AppToaster.show({
          message: intl.get('something_went_wrong'),
          intent: Intent.DANGER,
        });
      });
  };

  let body: React.ReactNode;

  if (isAppLoading || isInstallationsLoading) {
    body = (
      <Card>
        <Spinner size={30} />
      </Card>
    );
  } else if (isAppError || !app) {
    body = (
      <Card data-testId={'install-consent-not-found'}>
        <Heading>{intl.get('marketplace.consent.not_found.title')}</Heading>
        <Muted>{intl.get('marketplace.consent.not_found.description')}</Muted>
        <Actions>
          <Button onClick={backToInstalled}>
            {intl.get('marketplace.consent.back_to_installed')}
          </Button>
        </Actions>
      </Card>
    );
  } else if (installed?.apiKey) {
    body = (
      <Card>
        <InstallAppApiKeyView
          appName={appName}
          apiKey={installed.apiKey}
          onDone={() => setInstalled({ ...installed, apiKey: null })}
        />
      </Card>
    );
  } else if (installed) {
    const summary = installed.grantedScopes
      .map((scope) => getScopeLabel(scope, scopeLabels).toLowerCase())
      .join(', ');
    body = (
      <Card role="status" data-testId={'install-consent-done'}>
        <Heading>
          {intl.get('marketplace.consent.installed.title', { app: appName })}
        </Heading>
        <Muted>
          {intl.get('marketplace.consent.installed.description', { summary })}
        </Muted>
        <Actions>
          {app.launchUrl && installed.installation && (
            <Button
              large
              intent={Intent.PRIMARY}
              loading={isOpening}
              onClick={() => openInstalledApp(installed.installation!.id)}
            >
              {intl.get('marketplace.consent.open', { app: appName })}
            </Button>
          )}
          <Button large onClick={backToInstalled}>
            {intl.get('marketplace.consent.back_to_installed')}
          </Button>
        </Actions>
      </Card>
    );
  } else if (existing) {
    body = (
      <Card data-testId={'install-consent-already-installed'}>
        <AppHeader app={app} title={app.name} />
        <Muted>
          {intl.get('marketplace.consent.already_installed', { app: appName })}
        </Muted>
        <Actions>
          {app.launchUrl && (
            <Button
              large
              intent={Intent.PRIMARY}
              loading={isOpening}
              onClick={() => openInstalledApp(existing.id)}
            >
              {intl.get('marketplace.consent.open', { app: appName })}
            </Button>
          )}
          <Button large onClick={backToInstalled}>
            {intl.get('marketplace.consent.back_to_installed')}
          </Button>
        </Actions>
      </Card>
    );
  } else if (app.onSale === false) {
    body = (
      <Card data-testId={'install-consent-off-sale'}>
        <AppHeader app={app} title={app.name} />
        <Muted>
          {intl.get('marketplace.consent.off_sale', { app: appName })}
        </Muted>
        <Actions>
          <Button large onClick={backToInstalled}>
            {intl.get('marketplace.consent.back_to_installed')}
          </Button>
        </Actions>
      </Card>
    );
  } else {
    body = (
      <Card>
        <AppHeader
          app={app}
          title={intl.get('marketplace.consent.title', {
            app: appName,
            organization:
              organizationName || intl.get('marketplace.consent.your_company'),
          })}
        />

        <Scopes>
          <legend>
            {intl.get('marketplace.consent.will_be_able_to', { app: appName })}
          </legend>
          <Muted>{intl.get('marketplace.consent.untick_hint')}</Muted>
          {requestedScopes.map((scope) => (
            <ScopeRow key={scope}>
              <Checkbox
                checked={selectedScopes.includes(scope)}
                onChange={() => handleToggle(scope)}
                labelElement={<span>{getScopeLabel(scope, scopeLabels)}</span>}
                data-testId={`install-consent-scope-${scope}`}
              />
              <Muted as="span">{getScopeLevel(scope)}</Muted>
            </ScopeRow>
          ))}
        </Scopes>

        {(app.priceSummary || app.requiresEntitlement) && (
          <PriceNote>
            {app.priceSummary ? (
              <>
                <strong>{app.priceSummary}</strong>{' '}
                {intl.get('marketplace.consent.added_to_bill')}
              </>
            ) : (
              intl.get('marketplace.consent.billed_if_paid')
            )}
          </PriceNote>
        )}

        <Actions>
          <Button
            large
            intent={Intent.PRIMARY}
            loading={isPending}
            disabled={selectedScopes.length === 0}
            onClick={handleApprove}
            data-testId={'install-consent-approve'}
          >
            {intl.get('marketplace.consent.approve')}
          </Button>
          <Button large onClick={backToInstalled} disabled={isPending}>
            {intl.get('cancel')}
          </Button>
        </Actions>
        <Muted>
          {selectedScopes.length === 0
            ? intl.get('marketplace.install.no_selection_hint')
            : intl.get('marketplace.consent.own_key', { app: appName })}
        </Muted>
      </Card>
    );
  }

  return (
    <DashboardPageContent>
      <Main>{body}</Main>
    </DashboardPageContent>
  );
}

function AppHeader({
  app,
  title,
}: {
  app: { name: string; iconUrl?: string; publisherName?: string };
  title: string;
}) {
  return (
    <HeaderRow>
      <AppAvatar name={app.name} iconUrl={app.iconUrl} size={56} />
      <div>
        <Heading>{title}</Heading>
        {!!app.publisherName && (
          <Muted>
            {intl.get('marketplace.by_publisher', {
              publisher: app.publisherName,
            })}
          </Muted>
        )}
      </div>
    </HeaderRow>
  );
}

const Main = styled.main`
  max-width: 640px;
  margin: 0 auto;
  padding: 48px 16px 72px;
`;

const Card = styled.section`
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 32px;
  border: 1px solid var(--color-border, #ddd8cb);
  border-radius: 12px;
  background: var(--color-card-background, #fff);

  @media (max-width: 480px) {
    padding: 20px;
  }
`;

const HeaderRow = styled.div`
  display: flex;
  gap: 16px;
  align-items: center;
`;

const Heading = styled.h1`
  margin: 0;
  font-size: 28px;
  line-height: 1.15;
  font-weight: 400;
`;

const Muted = styled.p`
  margin: 0;
  font-size: 14px;
  color: var(--color-muted-text, #6b675c);
`;

const Scopes = styled.fieldset`
  margin: 0;
  padding: 0;
  border: 0;

  legend {
    padding: 0;
    margin-bottom: 4px;
    font-weight: 600;
  }

  > p {
    margin-bottom: 12px;
  }
`;

const ScopeRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 48px;
  border-top: 1px solid var(--color-border, #ddd8cb);

  .bp4-checkbox {
    margin: 0;
    flex-grow: 1;
  }
`;

const PriceNote = styled.p`
  margin: 0;
  padding: 16px;
  border-radius: 12px;
  background: var(--color-subtle-background, #f7f5ef);
  font-size: 15px;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
`;
