import { Classes, Icon, Tag, Intent } from '@blueprintjs/core';
import clsx from 'classnames';
import React from 'react';
import styled from 'styled-components';
import { getScopeLabel } from './_utils';
import { FormattedMessage as T } from '@/components';

interface AppAvatarProps {
  name: string;
  iconUrl?: string;
  size?: number;
  className?: string;
}

/**
 * App icon with a lettered fallback for apps that ship no artwork.
 * @returns {JSX.Element}
 */
export function AppAvatar({
  name,
  iconUrl,
  size = 44,
  className,
}: AppAvatarProps) {
  return (
    <AppAvatarRoot className={className} $size={size}>
      {iconUrl ? (
        <img src={iconUrl} alt={name} />
      ) : (
        <span>{(name || '?').charAt(0).toUpperCase()}</span>
      )}
    </AppAvatarRoot>
  );
}

interface AppPermissionsListProps {
  scopes: string[];
  labels: Record<string, string>;
}

/**
 * Plain-language list of what an app will be able to do.
 * @returns {JSX.Element}
 */
export function AppPermissionsList({
  scopes,
  labels,
}: AppPermissionsListProps) {
  if (!scopes.length) {
    return (
      <p className={clsx(Classes.TEXT_MUTED)}>
        <T id={'marketplace.no_permissions'} />
      </p>
    );
  }
  return (
    <PermissionsListRoot>
      {scopes.map((scope) => (
        <li key={scope}>
          <Icon icon={'tick'} intent={Intent.SUCCESS} iconSize={14} />
          <span>{getScopeLabel(scope, labels)}</span>
        </li>
      ))}
    </PermissionsListRoot>
  );
}

/**
 * Badge shown on apps the organization has already connected.
 * @returns {JSX.Element}
 */
export function InstalledTag() {
  return (
    <Tag round={false} minimal={true} intent={Intent.SUCCESS}>
      <T id={'marketplace.installed'} />
    </Tag>
  );
}

const AppAvatarRoot = styled.div<{ $size: number }>`
  flex: 0 0 auto;
  width: ${(props) => props.$size}px;
  height: ${(props) => props.$size}px;
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--color-card-background, #f6f7f9);
  border: 1px solid var(--color-card-border, #dfe3e6);

  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  span {
    font-size: ${(props) => Math.round(props.$size * 0.45)}px;
    font-weight: 600;
    color: var(--color-primary);
  }
`;

const PermissionsListRoot = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;

  li {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 6px 0;
    font-size: 14px;

    .bp4-icon {
      margin-top: 2px;
    }
  }
`;

export const MarketplacePageHeading = styled.h1`
  font-size: 20px;
  font-weight: 600;
  margin: 0 0 4px;
  color: var(--color-primary);
`;

export const MarketplacePageSubheading = styled.p`
  color: var(--color-stewardry-muted);
  margin: 0;
  font-size: 14px;
`;

export const MarketplaceSectionTitle = styled.h2`
  font-size: 15px;
  font-weight: 600;
  margin: 0 0 10px;
`;
