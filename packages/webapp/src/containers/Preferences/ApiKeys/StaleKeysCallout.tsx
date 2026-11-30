import { Callout, Intent } from '@blueprintjs/core';
import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import type { ApiKey } from './components';

/**
 * How long a live key may go unused before it is worth asking about. Ninety
 * days is a quarter: long enough that a genuinely seasonal integration (a VAT
 * return, a year-end export) is not nagged about every time it goes quiet.
 */
const STALE_AFTER_DAYS = 90;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Selects the live keys that have gone unused.
 *
 * Revoked and expired keys are excluded: they are listed for the audit trail
 * and are already harmless, so nagging about them would train people to
 * dismiss the callout.
 * @param {ApiKey[]} apiKeys - Every key on the organization.
 * @returns {ApiKey[]} The keys worth asking about.
 */
export function selectStaleKeys(apiKeys: ApiKey[]): ApiKey[] {
  const staleBefore = Date.now() - STALE_AFTER_DAYS * DAY_MS;

  return apiKeys.filter((apiKey) => {
    if (apiKey.revoked || apiKey.expired) {
      return false;
    }
    // A key that has never authenticated anything is only worth mentioning
    // once it has had a fair chance to: one created this morning has not.
    const reference = apiKey.lastUsedAt ?? apiKey.createdAt;

    return !!reference && new Date(reference).getTime() < staleBefore;
  });
}

interface StaleKeysCalloutProps {
  apiKeys: ApiKey[];
}

/**
 * Points out live keys nobody is using.
 *
 * An unused credential is the one nobody notices has leaked, and it is also
 * the cheapest to revoke — nothing depends on it. The list stays a prompt
 * rather than an action: what looks abandoned may be a year-end job.
 */
export function StaleKeysCallout({
  apiKeys,
}: StaleKeysCalloutProps): React.ReactElement | null {
  const stale = React.useMemo(() => selectStaleKeys(apiKeys), [apiKeys]);

  if (stale.length === 0) {
    return null;
  }
  return (
    <CalloutWrap>
      <Callout intent={Intent.WARNING} icon={null}>
        {intl.get('api_key.stale_keys', {
          count: stale.length,
          days: STALE_AFTER_DAYS,
        })}
        <StaleList>
          {stale.map((apiKey) => (
            <li key={apiKey.id}>
              {apiKey.name || intl.get('api_key.unnamed')}
              {' — '}
              {apiKey.lastUsedAt
                ? intl.get('api_key.stale_last_used', {
                    date: new Date(apiKey.lastUsedAt).toLocaleDateString(),
                  })
                : intl.get('api_key.stale_never_used')}
            </li>
          ))}
        </StaleList>
      </Callout>
    </CalloutWrap>
  );
}

const CalloutWrap = styled.div`
  margin: 0 0 16px;
`;

const StaleList = styled.ul`
  margin: 8px 0 0;
  padding-left: 18px;
`;
