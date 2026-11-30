import { Callout, Checkbox, Classes, Intent, Tag } from '@blueprintjs/core';
import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import type { ApiScopeOption } from '@/hooks/query/marketplace';

/**
 * A scope as the catalogue serves it. `tier` and `implies` are server-owned so
 * the risk ranking cannot drift from the scope table, and are optional here
 * only to tolerate a server that predates them.
 */
type ScopeDescriptor = ApiScopeOption & {
  tier?: string | null;
  implies?: string[];
};

/**
 * Heaviest first, matching `SCOPE_TIER_ORDER` on the server. Never
 * alphabetical: the point of the grouping is that the dangerous permissions
 * are read first, not that they are easy to look up.
 */
const TIER_ORDER = ['financial', 'egress', 'mutating', 'read'] as const;

const TIER_INTENT: Record<string, Intent> = {
  financial: Intent.DANGER,
  egress: Intent.WARNING,
  mutating: Intent.WARNING,
  read: Intent.NONE,
};

interface ScopePickerProps {
  scopes: ScopeDescriptor[];
  selected: string[];
  onChange: (scopes: string[]) => void;
  disabled?: boolean;
}

/**
 * Groups the catalogue by tier, preserving catalogue order within a tier.
 * @param {ScopeDescriptor[]} scopes - The scope catalogue.
 * @returns {Array<[string, ScopeDescriptor[]]>} Tier and its scopes, heaviest first.
 */
function groupByTier(
  scopes: ScopeDescriptor[],
): Array<[string, ScopeDescriptor[]]> {
  return TIER_ORDER.map((tier) => [
    tier as string,
    scopes.filter((scope) => (scope.tier || 'read') === tier),
  ]).filter(
    ([, members]) => (members as ScopeDescriptor[]).length > 0,
  ) as Array<[string, ScopeDescriptor[]]>;
}

/**
 * Picker for the permissions granted to an API key, grouped by the risk tier
 * the server ranks them with.
 *
 * Selecting a `*:write` scope selects the `*:read` it implies, because the
 * scope gate treats write as satisfying read at request time. Showing them as
 * two independent choices would mean the key ends up holding a permission the
 * user did not knowingly tick.
 */
export function ScopePicker({
  scopes,
  selected,
  onChange,
  disabled,
}: ScopePickerProps): React.ReactElement {
  const byTier = React.useMemo(() => groupByTier(scopes), [scopes]);
  const selectedSet = React.useMemo(() => new Set(selected), [selected]);

  const handleToggle = (scope: ScopeDescriptor) => {
    const implied = scope.implies ?? [];

    if (selectedSet.has(scope.scope)) {
      // Dropping a write leaves the read it implied: the user ticked one thing
      // and should not silently lose another they may have wanted on its own.
      onChange(selected.filter((granted) => granted !== scope.scope));
      return;
    }
    const added = [scope.scope, ...implied].filter(
      (value) => !selectedSet.has(value),
    );
    onChange([...selected, ...added]);
  };

  return (
    <ScopePickerRoot>
      {byTier.map(([tier, members]) => (
        <TierSection key={tier}>
          <TierHeading>
            <Tag minimal={true} intent={TIER_INTENT[tier] ?? Intent.NONE}>
              {intl.get(`api_key.scope_tier.${tier}`)}
            </Tag>
          </TierHeading>

          {members.map((scope) => (
            <Checkbox
              key={scope.scope}
              checked={selectedSet.has(scope.scope)}
              disabled={disabled}
              onChange={() => handleToggle(scope)}
              data-testId={`api-key-scope-${scope.scope}`}
              labelElement={
                <ScopeLabel>
                  <span>{scope.label}</span>
                  <ScopeKey className={Classes.TEXT_MUTED}>
                    {scope.scope}
                  </ScopeKey>
                </ScopeLabel>
              }
            />
          ))}
        </TierSection>
      ))}

      {selected.length === 0 && (
        <Callout intent={Intent.WARNING} icon={null}>
          {intl.get('api_key.no_scopes_selected')}
        </Callout>
      )}
    </ScopePickerRoot>
  );
}

const ScopePickerRoot = styled.div`
  max-height: 320px;
  overflow-y: auto;
  padding-right: 6px;
`;

const TierSection = styled.div`
  margin-bottom: 14px;
`;

const TierHeading = styled.div`
  margin-bottom: 6px;
`;

const ScopeLabel = styled.span`
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
`;

const ScopeKey = styled.code`
  font-size: 11px;
`;
