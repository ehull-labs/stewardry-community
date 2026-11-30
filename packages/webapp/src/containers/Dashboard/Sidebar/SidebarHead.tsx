// @ts-nocheck
import {
  Button,
  InputGroup,
  Popover,
  Menu,
  MenuItem,
  MenuDivider,
  Position,
} from '@blueprintjs/core';
import styled, { x } from '@xstyled/emotion';
import { useMemo, useState } from 'react';
import intl from 'react-intl-universal';
import { Icon, FormattedMessage as T } from '@/components';
import { StewardryMark } from '@/components/Stewardry';
import { DRAWERS } from '@/constants/drawers';
import { withDrawerActions } from '@/containers/Drawer/withDrawerActions';
import { useWorkspaces } from '@/ee/workspaces/hooks/query';
import { useSwitchOrganization } from '@/ee/workspaces/hooks/useSwitchOrganization';
import {
  useAuthenticatedAccount,
  useCurrentOrganizationMetadata,
} from '@/hooks/query';
import { useAuthOrganizationId, useAuthActions } from '@/hooks/state';
import { compose, firstLettersArgs } from '@/utils';

// Popover modifiers.
const POPOVER_MODIFIERS = {
  offset: { offset: '28, 8' },
};

/*
 * Layout only, deliberately.
 *
 * This menu used to paint its own text white and its own hovers as faint white
 * washes, which was invisibly correct for as long as the app could only ever
 * be dark. Now that light theme actually renders, every one of those rules
 * produced white text on Blueprint's white popover — the menu looked empty
 * while rendering perfectly. Blueprint already themes menu text, hovers and
 * dividers for both modes, so the fix is to stop overriding it: what is left
 * here is the geometry that Blueprint has no opinion about.
 */

// Minimum number of workspaces required to show the search input.
const WORKSPACES_SEARCH_MIN_COUNT = 4;

const DashboardOrganizationMenu = styled(Menu)`
  padding: 10px;
  min-width: 280px;
  max-height: 500px;
  display: flex;
  flex-direction: column;
  overflow: hidden;

  .org-workspace-item {
    padding: 8px 10px;

    &.bp4-disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }

  .bp4-menu-divider {
    margin: 8px 0;
  }

  .bp4-menu-item {
    border-radius: 4px;
    line-height: 20px;
  }
`;

const DashboardSearchInput = styled(InputGroup)`
  width: 100%;
`;

/**
 * Sidebar head.
 */
function SidebarHeadJSX({
  // #withDrawerActions
  openDrawer,
}) {
  const metadata = useCurrentOrganizationMetadata();
  const { data: user } = useAuthenticatedAccount();
  const { data: workspaces } = useWorkspaces();
  const currentOrganizationId = useAuthOrganizationId();
  const switchOrganization = useSwitchOrganization();
  const { setLogout } = useAuthActions();
  const [searchQuery, setSearchQuery] = useState('');

  const filteredWorkspaces = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return workspaces || [];

    return (workspaces || []).filter((workspace) =>
      (workspace.metadata?.name || workspace.organizationId)
        .toLowerCase()
        .includes(query),
    );
  }, [workspaces, searchQuery]);

  const handleSwitchWorkspace = (organizationId) => {
    if (organizationId === currentOrganizationId) {
      return;
    }
    switchOrganization(organizationId);
  };

  const handleLogout = () => {
    setLogout();
  };

  return (
    <div className="sidebar__head">
      <div className="sidebar__head-organization">
        <Popover
          modifiers={POPOVER_MODIFIERS}
          boundary={'window'}
          content={
            <DashboardOrganizationMenu>
              <x.div
                display="flex"
                alignItems="center"
                gap={3}
                py={'8px'}
                px={'10px'}
                backgroundColor="var(--color-stewardry-parchment)"
                borderRadius={4}
              >
                {metadata?.logoUri ? (
                  <x.img
                    src={metadata?.logoUri}
                    alt={metadata?.name}
                    h={'60px'}
                    w={'60px'}
                    borderRadius={10}
                    objectFit="cover"
                  />
                ) : (
                  <x.div
                    h={'60px'}
                    w={'60px'}
                    lineHeight="60px"
                    borderRadius={10}
                    backgroundColor="var(--color-stewardry-petrol-deep)"
                    textAlign="center"
                    fontWeight={400}
                    fontSize={16}
                    color="#fff"
                  >
                    {firstLettersArgs(...(metadata?.name || '').split(' '))}
                  </x.div>
                )}
                <x.div fontWeight={600} color="var(--color-stewardry-ink)">
                  {metadata?.name}
                </x.div>
              </x.div>
              <MenuDivider />

              <MenuItem
                icon={<Icon icon={'list'} size={16} />}
                text={<T id={'workspaces.view_all_workspaces'} />}
                onClick={() => openDrawer(DRAWERS.ORGANIZATIONS_LIST)}
              />
              <MenuDivider />

              {(workspaces?.length ?? 0) > WORKSPACES_SEARCH_MIN_COUNT && (
                <x.div mb={'10px'} px={'2px'} flexShrink={0}>
                  <DashboardSearchInput
                    leftIcon="search"
                    placeholder={intl.get(
                      'workspaces.search_workspaces_short',
                      { fallback: 'Search...' },
                    )}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </x.div>
              )}

              <x.div flex="1" minHeight={0} overflowY="auto">
                {filteredWorkspaces?.map((workspace) => {
                  const name =
                    workspace.metadata?.name || workspace.organizationId;
                  const initials = firstLettersArgs(...(name || '').split(' '));
                  const isActive =
                    workspace.organizationId === currentOrganizationId;
                  const isDisabled =
                    !workspace.isReady || workspace.isBuildRunning;

                  return (
                    <MenuItem
                      key={workspace.organizationId}
                      className={`org-workspace-item ${isActive ? 'is-active' : ''}`}
                      disabled={isDisabled}
                      onClick={() =>
                        handleSwitchWorkspace(workspace.organizationId)
                      }
                      text={
                        <x.div
                          display="flex"
                          alignItems="center"
                          gap={3}
                          w="100%"
                        >
                          {workspace.metadata?.logoUri ? (
                            <x.img
                              src={workspace.metadata.logoUri}
                              alt={name}
                              w={'28px'}
                              h={'28px'}
                              borderRadius={'10px'}
                              objectFit="cover"
                              flexShrink={0}
                            />
                          ) : (
                            <x.div
                              w={'28px'}
                              h={'28px'}
                              borderRadius={'10px'}
                              backgroundColor="var(--color-stewardry-petrol-deep)"
                              display="flex"
                              alignItems="center"
                              justifyContent="center"
                              fontSize={12}
                              color="#fff"
                              flexShrink={0}
                            >
                              {initials}
                            </x.div>
                          )}
                          <x.span
                            flex={1}
                            overflow="hidden"
                            textOverflow="ellipsis"
                            whiteSpace="nowrap"
                            fontWeight={isActive ? 500 : undefined}
                          >
                            {name}
                          </x.span>
                          {isActive && (
                            <Icon
                              icon={'tick'}
                              iconSize={14}
                              color="var(--color-primary)"
                              style={{ flexShrink: 0 }}
                            />
                          )}
                        </x.div>
                      }
                    />
                  );
                })}

                {searchQuery && filteredWorkspaces.length === 0 && (
                  <x.div
                    py={'12px'}
                    px={'10px'}
                    fontSize={13}
                    color="var(--color-stewardry-muted)"
                  >
                    {intl.get('workspaces.no_workspaces_found', {
                      fallback: 'No workspaces found.',
                    })}
                  </x.div>
                )}
              </x.div>

              <MenuDivider />
              <MenuItem
                icon={<Icon icon={'plus'} size={16} />}
                text={<T id={'workspaces.create_workspace'} />}
                onClick={() => openDrawer(DRAWERS.CREATE_WORKSPACE)}
              />
              <MenuDivider />
              <MenuItem
                icon={<Icon icon={'log-out'} size={16} />}
                text={<T id={'logout'} />}
                onClick={handleLogout}
              />
            </DashboardOrganizationMenu>
          }
          position={Position.BOTTOM}
          minimal={true}
        >
          <Button
            className="title"
            data-testId={'sidebar-organization-name'}
            rightIcon={<Icon icon={'caret-down-16'} size={16} />}
          >
            {metadata?.name}
          </Button>
        </Popover>
        <span className="subtitle">
          {user.firstName} {user.lastName}
        </span>
      </div>

      <div className="sidebar__head-logo">
        <StewardryMark size={28} />
      </div>
    </div>
  );
}

export const SidebarHead = compose(withDrawerActions)(SidebarHeadJSX);
