import {
  Intent,
  Button,
  Popover,
  Menu,
  MenuItem,
  Position,
  Tag,
} from '@blueprintjs/core';
import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import { FormattedMessage as T, Icon } from '@/components';
import { FormatDate, FormatDateCell } from '@/components/Utils/FormatDate';
import {
  buildScopeLabels,
  getScopeLabel,
} from '@/containers/Marketplace/_utils';
import { useApiKeyScopes } from '@/hooks/query/marketplace';
import { safeCallback } from '@/utils';

export interface ApiKey {
  id: number;
  name?: string;
  token?: string;

  /**
   * The permissions granted to the key. `null` is the unscoped key that no
   * scope narrows, which is a materially different thing from `[]` — a list
   * that grants nothing — so the two are never collapsed into one falsy case.
   */
  scopes?: string[] | null;
  appInstallationId?: number | null;
  lastUsedAt?: string | null;
  expiresAt?: string | null;
  revoked?: boolean;

  /** Derived server-side from `expiresAt`, so it cannot drift from the check
   * the authorization service actually applies. */
  expired?: boolean;
  createdAt?: string;
}

export interface ActionsMenuPayload {
  onRevoke?: (apiKey: ApiKey) => void;
  onRotate?: (apiKey: ApiKey) => void;
  onViewUsage?: (apiKey: ApiKey) => void;
}

interface ActionsMenuProps {
  row: { original: ApiKey };
  payload: ActionsMenuPayload;
}

/**
 * API Keys table actions menu.
 */
export function ActionsMenu({
  row: { original },
  payload: { onRevoke, onRotate, onViewUsage },
}: ActionsMenuProps) {
  // A revoked or expired key has nothing left to rotate or revoke; the row is
  // kept for the audit trail, not for acting on.
  const isDead = !!original.revoked || !!original.expired;

  return (
    <Menu>
      <MenuItem
        icon={<Icon icon="list" iconSize={16} />}
        text={intl.get('api_key.view_usage')}
        onClick={safeCallback(onViewUsage, original)}
      />
      <MenuItem
        icon={<Icon icon="redo" iconSize={16} />}
        text={intl.get('api_key.rotate')}
        onClick={safeCallback(onRotate, original)}
        disabled={isDead}
      />
      <MenuItem
        icon={<Icon icon="trash-16" iconSize={16} />}
        text={intl.get('api_key.revoke')}
        onClick={safeCallback(onRevoke, original)}
        intent={Intent.DANGER}
        disabled={isDead}
      />
    </Menu>
  );
}

/**
 * Token accessor.
 * Displays the token value in a Tag component.
 */
function TokenAccessor(apiKey: ApiKey) {
  return <Tag minimal={true}>{apiKey.token || ''}</Tag>;
}

/**
 * Name cell, carrying the lifecycle state of the key.
 *
 * Revoked and expired keys are listed rather than filtered out — a key that
 * was revoked is exactly what someone auditing an incident wants to see — so
 * the row has to say which it is rather than looking live.
 */
function NameCell({ row: { original } }: { row: { original: ApiKey } }) {
  const name = original.name || intl.get('api_key.unnamed');

  if (original.revoked) {
    return (
      <DeadKeyName>
        <s>{name}</s>
        <Tag minimal={true}>{intl.get('api_key.revoked')}</Tag>
      </DeadKeyName>
    );
  }
  if (original.expired) {
    return (
      <DeadKeyName>
        <s>{name}</s>
        <Tag minimal={true} intent={Intent.WARNING}>
          {intl.get('api_key.expired')}
        </Tag>
      </DeadKeyName>
    );
  }
  return <span>{name}</span>;
}

const DeadKeyName = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  opacity: 0.7;
`;

/**
 * Permissions cell.
 *
 * Reads the granted scopes rather than asserting full access for every key.
 * The unscoped key is the one worth flagging, so it is the only one drawn in
 * a danger intent: it is bounded by nothing but its owner's role.
 */
function PermissionsCell({ row: { original } }: { row: { original: ApiKey } }) {
  const { data: scopeOptions } = useApiKeyScopes();
  const { scopes } = original;

  if (scopes === null || scopes === undefined) {
    return (
      <Tag intent={Intent.DANGER} minimal={true}>
        <T id={'api_key.full_access'} />
      </Tag>
    );
  }
  if (scopes.length === 0) {
    return (
      <Tag minimal={true}>
        <T id={'api_key.no_access'} />
      </Tag>
    );
  }
  const labels = buildScopeLabels(scopeOptions);
  const writes = scopes.filter((scope) => scope.endsWith(':write'));

  return (
    <Popover
      position={Position.BOTTOM_LEFT}
      content={
        <Menu>
          {scopes.map((scope) => (
            <MenuItem
              key={scope}
              text={getScopeLabel(scope, labels)}
              label={scope}
              shouldDismissPopover={false}
            />
          ))}
        </Menu>
      }
    >
      <Tag
        minimal={true}
        interactive={true}
        intent={writes.length > 0 ? Intent.WARNING : Intent.NONE}
        rightIcon={<Icon icon="caret-down" iconSize={12} />}
      >
        {writes.length > 0
          ? intl.get('api_key.scoped_read_write', { count: scopes.length })
          : intl.get('api_key.scoped_read_only', { count: scopes.length })}
      </Tag>
    </Popover>
  );
}

/**
 * Last Used cell.
 *
 * The server stamps `lastUsedAt` on every authenticated request, so "Never"
 * is now a real null rather than a placeholder. `FormatDateCell` is not used
 * directly because `moment(null)` formats as "Invalid date".
 */
function LastUsedCell({ row: { original } }: { row: { original: ApiKey } }) {
  if (!original.lastUsedAt) {
    return <span>{intl.get('api_key.never')}</span>;
  }
  return <FormatDate value={original.lastUsedAt} />;
}

interface ActionsCellProps {
  payload: ActionsMenuPayload;
  row: { original: ApiKey };
}

/**
 * Actions cell.
 */
function ActionsCell(props: ActionsCellProps) {
  return (
    <Popover
      content={<ActionsMenu {...props} />}
      position={Position.RIGHT_BOTTOM}
    >
      <Button icon={<Icon icon="more-h-16" iconSize={16} />} />
    </Popover>
  );
}

/**
 * Retrieve API Keys table columns.
 */
export function useApiKeysTableColumns() {
  return React.useMemo(
    () => [
      {
        id: 'name',
        Header: intl.get('api_key.name'),
        Cell: NameCell,
        width: 230,
        className: 'name',
      },
      {
        id: 'token',
        Header: intl.get('api_key.token'),
        accessor: TokenAccessor,
        width: 100,
        className: 'token',
      },
      {
        id: 'permissions',
        Header: intl.get('api_key.permissions'),
        Cell: PermissionsCell,
        width: 170,
        className: 'permissions',
      },
      {
        id: 'last_used',
        Header: intl.get('api_key.last_used'),
        Cell: LastUsedCell,
        width: 150,
        className: 'last_used',
      },
      {
        id: 'created_at',
        Header: intl.get('api_key.generated_at'),
        accessor: 'createdAt',
        Cell: FormatDateCell,
        width: 150,
        className: 'created_at',
      },
      {
        id: 'actions',
        Header: '',
        Cell: ActionsCell,
        className: 'actions',
        width: 50,
        disableResizing: true,
      },
    ],
    [],
  );
}
