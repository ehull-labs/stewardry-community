import { isEmpty } from 'lodash';
import type { ReactNode } from 'react';
import { useAbilityContext } from '@/hooks';
import { useCurrentOrganizationMetadata } from '@/hooks/query';

export interface FinancialReport {
  ability: string;
  subject: string;
  /** Whether the report applies to the organisation's business type; all do when absent. */
  isAvailable?: (businessType: string | null | undefined) => boolean;
  [key: string]: unknown;
}

export interface FinancialSection {
  sectionTitle: ReactNode;
  reports: FinancialReport[];
}

export function useFilterFinancialReports(
  financialSection: FinancialSection[],
) {
  const ability = useAbilityContext();
  const businessType = useCurrentOrganizationMetadata()?.businessType;

  const section = financialSection
    .map((section) => {
      const reports = section.reports.filter((report) => {
        return (
          ability.can(report.ability, report.subject) &&
          (!report.isAvailable || report.isAvailable(businessType))
        );
      });

      return {
        sectionTitle: section.sectionTitle,
        reports,
      };
    })
    .filter(({ reports }) => !isEmpty(reports));

  return section;
}
