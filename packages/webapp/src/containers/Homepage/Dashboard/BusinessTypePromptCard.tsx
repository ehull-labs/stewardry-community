import { Button, HTMLSelect, Intent } from '@blueprintjs/core';
import clsx from 'classnames';
import React, { useState } from 'react';
import intl from 'react-intl-universal';
import { asksForBusinessType } from './businessTypePrompt';
import styles from './HomeDashboard.module.scss';
import { AppToaster } from '@/components';
import {
  BUSINESS_TYPES,
  BusinessType,
} from '@/components/Organization/businessType';
import { AbilitySubject, PreferencesAbility } from '@/constants/abilityOption';
import { useAbilityContext } from '@/hooks';
import {
  useCurrentOrganizationMetadata,
  useUpdateOrganization,
} from '@/hooks/query';

/**
 * Asks an existing GB organisation that has no business type what it is. It
 * stays until answered and never blocks the rest of the dashboard. Answering
 * sends only the business type: the books stay exactly as they are (ADR 0005).
 */
export function BusinessTypePromptCard() {
  const metadata = useCurrentOrganizationMetadata();
  const ability = useAbilityContext();
  const { mutateAsync: updateOrganization, isPending } =
    useUpdateOrganization();
  const [businessType, setBusinessType] = useState<BusinessType | ''>('');

  const canChangeDetails = ability.can(
    PreferencesAbility.Mutate,
    AbilitySubject.Preferences,
  );
  if (!asksForBusinessType(metadata, canChangeDetails)) {
    return null;
  }

  const handleSave = () => {
    if (!businessType) return;

    updateOrganization({ businessType })
      .then(() => {
        AppToaster.show({
          message: intl.get('home_dashboard.business_type.saved'),
          intent: Intent.SUCCESS,
        });
      })
      .catch(() => {
        AppToaster.show({
          message: intl.get('something_went_wrong'),
          intent: Intent.DANGER,
        });
      });
  };

  return (
    <section className={styles.grid}>
      <article
        className={clsx(styles.card, styles.span12)}
        data-testid="business-type-prompt"
      >
        <div className={styles.cardHead}>
          <div>
            <h2>{intl.get('home_dashboard.business_type.title')}</h2>
            <p>{intl.get('home_dashboard.business_type.subtitle')}</p>
          </div>
        </div>
        <div>
          <HTMLSelect
            aria-label={intl.get('organization.business_type')}
            value={businessType}
            onChange={(event) =>
              setBusinessType(event.currentTarget.value as BusinessType)
            }
          >
            <option value="">
              {intl.get('organization.business_type.placeholder')}
            </option>
            {BUSINESS_TYPES.map((type) => (
              <option key={type} value={type}>
                {intl.get(`organization.business_type.${type}`)}
              </option>
            ))}
          </HTMLSelect>{' '}
          <Button
            intent={Intent.PRIMARY}
            disabled={!businessType}
            loading={isPending}
            onClick={handleSave}
          >
            {intl.get('home_dashboard.business_type.save')}
          </Button>
        </div>
      </article>
    </section>
  );
}
