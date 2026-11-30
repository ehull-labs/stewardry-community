// @ts-nocheck
import { Button, Intent, Tag } from '@blueprintjs/core';
import { useFormikContext } from 'formik';
import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import { AppToaster } from '@/components';
import {
  useCompanyProfile,
  useVerifyCompanyProfile,
} from '@/hooks/query/organization';

/**
 * Checks a company number against the Companies House register, and says what
 * came back and when.
 *
 * The provenance line is the point of this, not the button. A verified value
 * and a typed one look identical in a form field, so the difference has to be
 * stated: what the register confirmed, how long ago, and which fields someone
 * has since changed. Without that a person cannot tell whether they are
 * looking at a fact or at their own earlier guess.
 */
export function CompanyProfileVerification() {
  const { values } = useFormikContext<{
    location?: string;
    companyNumber?: string;
  }>();
  const { data: profile } = useCompanyProfile();
  const { mutateAsync: verify, isPending } = useVerifyCompanyProfile();

  const companyNumber = (values?.companyNumber || '').trim();

  const handleVerify = () => {
    verify({ companyNumber })
      .then(() => {
        AppToaster.show({
          message: intl.get('organization.company_number.verified'),
          intent: Intent.SUCCESS,
        });
      })
      .catch((error) => {
        /*
         * The server distinguishes "no such company", "not configured" and
         * "rate limited", and each needs a different response from the person
         * reading it. Passing its message through beats a generic failure.
         */
        const message =
          error?.response?.data?.message ||
          intl.get('organization.company_number.verify_failed');

        AppToaster.show({ message, intent: Intent.DANGER });
      });
  };

  if (values?.location !== 'GB') return null;

  return (
    <Root>
      <Button
        small
        outlined
        loading={isPending}
        disabled={!companyNumber || isPending}
        onClick={handleVerify}
      >
        {intl.get('organization.company_number.verify')}
      </Button>

      <Provenance profile={profile} />
    </Root>
  );
}

/**
 * What the register said, and when it was asked.
 */
function Provenance({ profile }) {
  if (!profile?.provenance) {
    return <Muted>{intl.get('organization.company_number.unverified')}</Muted>;
  }
  const { fetchedAt, overriddenFields } = profile.provenance;
  const when = fetchedAt ? new Date(fetchedAt).toLocaleDateString() : null;

  return (
    <>
      <Tag minimal intent={Intent.SUCCESS}>
        {profile.effective?.companyStatus
          ? `${intl.get('organization.company_number.verified_tag')} · ${profile.effective.companyStatus}`
          : intl.get('organization.company_number.verified_tag')}
      </Tag>

      {when && (
        <Muted>
          {intl.get('organization.company_number.checked_on', { date: when })}
        </Muted>
      )}

      {overriddenFields?.length > 0 && (
        /*
         * Named, not counted. "2 fields edited" tells a person there is
         * something to look at without telling them where to look.
         */
        <Tag minimal intent={Intent.WARNING}>
          {intl.get('organization.company_number.overridden', {
            fields: overriddenFields.join(', '),
          })}
        </Tag>
      )}
    </>
  );
}

const Root = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
`;

const Muted = styled.span`
  color: var(--color-stewardry-muted);
  font-size: 12px;
`;
