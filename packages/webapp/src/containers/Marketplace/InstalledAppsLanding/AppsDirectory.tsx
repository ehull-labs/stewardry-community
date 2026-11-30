import {
  Button,
  Callout,
  Classes,
  Icon,
  InputGroup,
  Intent,
  Spinner,
} from '@blueprintjs/core';
import clsx from 'classnames';
import React from 'react';
import intl from 'react-intl-universal';
import { useHistory } from 'react-router-dom';
import styled from 'styled-components';
import { AppAvatar, AppPermissionsList, InstalledTag } from '../_components';
import { buildScopeLabels } from '../_utils';
import { entryPointFor } from '../appEntryPoints';
import { useOpenInstalledApp } from '../useOpenInstalledApp';
import {
  AppDirectoryEntry,
  buildAppDirectory,
  filterAppDirectory,
} from './appDirectory';
import { AppToaster, EmptyStatus } from '@/components';
import { FormatDate } from '@/components/Utils/FormatDate';
import { AbilitySubject, PreferencesAbility } from '@/constants/abilityOption';
import {
  withAlertActions,
  WithAlertActionsProps,
} from '@/containers/Alert/withAlertActions';
import {
  useApproveInstallationScopes,
  useMarketplaceApps,
  useMarketplaceInstallations,
} from '@/hooks/query/marketplace';
import { useAbilityContext } from '@/hooks/utils';
import { compose } from '@/utils';

const canOpen = (app: Parameters<typeof entryPointFor>[0]) =>
  Boolean(entryPointFor(app));

/**
 * The Apps page: every app the organization has or can add, as a searchable
 * list, with the chosen app's details and its one next step alongside.
 * @returns {JSX.Element}
 */
function AppsDirectoryInner({
  openAlert,
}: Pick<WithAlertActionsProps, 'openAlert'>) {
  const apps = useMarketplaceApps({ pageSize: 100 });
  const installations = useMarketplaceInstallations();
  const [search, setSearch] = React.useState('');
  const [selectedId, setSelectedId] = React.useState<number | null>(null);

  const directory = React.useMemo(
    () => buildAppDirectory(apps.data?.data, installations.data, canOpen),
    [apps.data, installations.data],
  );
  const shown = React.useMemo(
    () => filterAppDirectory(directory, search),
    [directory, search],
  );
  const selected =
    shown.find((e) => e.app.id === selectedId) ?? shown[0] ?? null;

  if (apps.isLoading || installations.isLoading) {
    return (
      <Centered>
        <Spinner size={32} />
      </Centered>
    );
  }
  // A failed request is not the same as having no apps.
  if (apps.isError || installations.isError) {
    return (
      <EmptyStatus
        title={intl.get('marketplace.installed_apps.error.title')}
        description={
          <p>{intl.get('marketplace.installed_apps.error.description')}</p>
        }
        action={
          <Button
            intent={Intent.PRIMARY}
            large={true}
            onClick={() => {
              apps.refetch();
              installations.refetch();
            }}
            data-testId={'installed-apps-retry'}
          >
            {intl.get('marketplace.installed_apps.retry')}
          </Button>
        }
      />
    );
  }
  if (directory.length === 0) {
    return (
      <EmptyStatus
        title={intl.get('marketplace.directory.empty')}
        description={null}
        action={null}
      />
    );
  }

  return (
    <Split>
      <aside>
        <InputGroup
          leftIcon={'search'}
          placeholder={intl.get('marketplace.directory.search')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          data-testId={'apps-directory-search'}
        />
        {shown.length === 0 ? (
          <p className={clsx(Classes.TEXT_MUTED, 'no-match')}>
            {intl.get('marketplace.directory.no_match')}
          </p>
        ) : (
          <ul role="listbox">
            {shown.map((entry) => (
              <li key={entry.app.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={entry === selected}
                  className={entry === selected ? 'active' : undefined}
                  onClick={() => setSelectedId(entry.app.id)}
                  data-testId={`apps-directory-item-${entry.app.slug}`}
                >
                  <AppAvatar
                    name={entry.app.name}
                    iconUrl={entry.app.iconUrl}
                    size={28}
                  />
                  <span className="name">{entry.app.name}</span>
                  {(entry.installation?.pendingScopes?.length ?? 0) > 0 && (
                    <Icon
                      icon={'warning-sign'}
                      intent={Intent.WARNING}
                      size={14}
                      title={intl.get(
                        'marketplace.directory.wants_more.marker',
                      )}
                    />
                  )}
                  {entry.installation && (
                    <Icon
                      icon={'tick-circle'}
                      intent={Intent.SUCCESS}
                      size={14}
                      title={intl.get('marketplace.installed')}
                    />
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      {selected && (
        <AppDetail
          entry={selected}
          onRemove={() =>
            openAlert('marketplace-app-uninstall', {
              installationId: selected.installation?.id,
              appName: selected.app.name,
            })
          }
        />
      )}
    </Split>
  );
}

export const AppsDirectory = compose(withAlertActions)(AppsDirectoryInner);

/**
 * One app: what it is, what it costs, what it can reach, and what to do next.
 * @returns {JSX.Element}
 */
function AppDetail({
  entry,
  onRemove,
}: {
  entry: AppDirectoryEntry;
  onRemove: () => void;
}) {
  const { app, installation } = entry;
  const price =
    app.priceSummary ||
    intl.get(
      app.requiresEntitlement
        ? 'marketplace.directory.paid'
        : 'marketplace.directory.free',
    );
  const scopes = installation
    ? (installation.scopesGranted ?? [])
    : (app.scopesRequested ?? []);
  const labels = buildScopeLabels(app.scopes, installation?.scopes);

  return (
    <Detail data-testId={`apps-directory-detail-${app.slug}`}>
      <DetailHead>
        <AppAvatar name={app.name} iconUrl={app.iconUrl} size={64} />
        <div className="title">
          <h2>{app.name}</h2>
          <div className={Classes.TEXT_MUTED}>
            {intl.get('marketplace.directory.by', {
              publisher: app.publisherName,
            })}{' '}
            · {price}
          </div>
          {installation && <InstalledTag />}
        </div>
        <div className="actions">
          <PrimaryAction entry={entry} />
          {installation && (
            <Button
              minimal={true}
              intent={Intent.DANGER}
              text={intl.get('marketplace.installed_apps.remove_app')}
              onClick={onRemove}
              data-testId={`installed-app-remove-${installation.id}`}
            />
          )}
        </div>
      </DetailHead>

      {installation && (installation.pendingScopes?.length ?? 0) > 0 && (
        <WantsMoreAccess appName={app.name} installation={installation} />
      )}

      {(app.description || app.shortDescription) && (
        <p className="description">{app.description || app.shortDescription}</p>
      )}

      {installation && (
        <Facts>
          <div>
            <span className={Classes.TEXT_MUTED}>
              {intl.get('marketplace.installed_apps.column.connected_on')}
            </span>
            {installation.installedAtFormatted ? (
              <span>{installation.installedAtFormatted}</span>
            ) : (
              <FormatDate value={installation.installedAt} />
            )}
          </div>
          <div>
            <span className={Classes.TEXT_MUTED}>
              {intl.get('marketplace.installed_apps.column.version')}
            </span>
            {installation.build?.version ? (
              <span>
                v{installation.build.version}
                {installation.build.commit && (
                  <span className={Classes.TEXT_MUTED}>
                    {' '}
                    · {installation.build.commit}
                  </span>
                )}
              </span>
            ) : (
              <span className={Classes.TEXT_MUTED}>
                {intl.get('marketplace.installed_apps.version_unreported')}
              </span>
            )}
          </div>
        </Facts>
      )}

      <h4>
        {intl.get(
          installation
            ? 'marketplace.directory.access_granted'
            : 'marketplace.directory.access_requested',
        )}
      </h4>
      <AppPermissionsList scopes={scopes} labels={labels} />
    </Detail>
  );
}

/**
 * The app's listing now asks for more than it was given. It keeps its old
 * access until someone who may manage the organisation's apps approves.
 * @returns {JSX.Element}
 */
function WantsMoreAccess({
  appName,
  installation,
}: {
  appName: string;
  installation: NonNullable<AppDirectoryEntry['installation']>;
}) {
  const ability = useAbilityContext();
  const approve = useApproveInstallationScopes({
    onSuccess: () =>
      AppToaster.show({
        message: intl.get('marketplace.directory.wants_more.approved', {
          app: appName,
        }),
        intent: Intent.SUCCESS,
      }),
    onError: () =>
      AppToaster.show({
        message: intl.get('marketplace.directory.wants_more.failed'),
        intent: Intent.DANGER,
      }),
  });
  const pending = installation.pendingScopes ?? [];
  const mayApprove = ability.can(
    PreferencesAbility.Mutate,
    AbilitySubject.Preferences,
  );

  return (
    <Callout
      intent={Intent.WARNING}
      title={intl.get('marketplace.directory.wants_more.title', {
        app: appName,
      })}
      data-testId={`installed-app-wants-more-${installation.id}`}
    >
      <p>{intl.get('marketplace.directory.wants_more.description')}</p>
      <ul>
        {pending.map((scope) => (
          <li key={scope.scope}>{scope.label || scope.scope}</li>
        ))}
      </ul>
      {mayApprove && (
        <Button
          intent={Intent.PRIMARY}
          text={intl.get('marketplace.directory.wants_more.approve')}
          loading={approve.isPending}
          onClick={() => approve.mutate(installation.id)}
          data-testId={`installed-app-approve-scopes-${installation.id}`}
        />
      )}
    </Callout>
  );
}

/**
 * The one next step: Open, Install, or nothing.
 * @returns {JSX.Element | null}
 */
function PrimaryAction({ entry }: { entry: AppDirectoryEntry }) {
  const history = useHistory();
  const { openInstalledApp, isOpening } = useOpenInstalledApp();

  switch (entry.action) {
    case 'open':
      return (
        <Button
          large={true}
          intent={Intent.PRIMARY}
          rightIcon={'arrow-right'}
          text={intl.get('marketplace.installed_apps.open_app')}
          loading={isOpening}
          onClick={() => openInstalledApp(entry.installation!.id)}
          data-testId={`installed-app-open-${entry.installation!.id}`}
        />
      );
    case 'install':
      return (
        <Button
          large={true}
          intent={Intent.PRIMARY}
          icon={'plus'}
          text={intl.get('marketplace.directory.install')}
          onClick={() => history.push(`/marketplace/install/${entry.app.slug}`)}
          data-testId={`apps-directory-install-${entry.app.slug}`}
        />
      );
    case 'unavailable':
      return (
        <Button
          large={true}
          disabled={true}
          text={intl.get('marketplace.directory.unavailable')}
        />
      );
    default:
      return null;
  }
}

const Centered = styled.div`
  display: flex;
  justify-content: center;
  padding: 64px 0;
`;

const Split = styled.div`
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  min-height: calc(100vh - 140px);

  aside {
    border-right: 1px solid var(--color-divider, rgba(16, 22, 26, 0.12));
    padding: 16px;

    ul {
      list-style: none;
      margin: 12px 0 0;
      padding: 0;
    }
    button {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 8px;
      border: 0;
      border-radius: 4px;
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    button:hover {
      background: rgba(125, 140, 160, 0.12);
    }
    button.active {
      background: rgba(45, 114, 210, 0.14);
      font-weight: 600;
    }
    .name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .no-match {
      margin: 16px 8px;
    }
  }

  @media (max-width: 767px) {
    grid-template-columns: 1fr;
    aside {
      border-right: 0;
      border-bottom: 1px solid var(--color-divider, rgba(16, 22, 26, 0.12));
    }
  }
`;

const Detail = styled.section`
  padding: 24px 32px;
  max-width: 820px;
  min-width: 0;

  .description {
    white-space: pre-line;
    line-height: 1.55;
  }
  h4 {
    margin: 24px 0 8px;
  }

  @media (max-width: 639px) {
    padding: 16px;
  }
`;

const DetailHead = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: flex-start;
  margin-bottom: 16px;

  .title {
    flex: 1;
    min-width: 180px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    align-items: flex-start;
  }
  h2 {
    margin: 0;
  }
  .actions {
    display: flex;
    gap: 8px;
    align-items: center;
  }
`;

const Facts = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 32px;
  margin: 8px 0;

  div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
`;
