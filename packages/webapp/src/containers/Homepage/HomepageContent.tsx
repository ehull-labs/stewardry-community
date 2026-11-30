// @ts-nocheck
import React from 'react';
import { AccountsPayableSection } from './AccountsPayableSection';
import { AccountsReceivableSection } from './AccountsReceivableSection';
import { HomeDashboard } from './Dashboard/HomeDashboard';
import { FinancialAccountingSection } from './FinancialAccountingSection';
import { ProductsServicesSection } from './ProductsServicesSection';
import { AbilitySubject, ReportsAction } from '@/constants/abilityOption';
import { useAbilityContext } from '@/hooks';
import '@/style/pages/HomePage/HomePage.scss';

export function HomepageContent() {
  const ability = useAbilityContext();

  // The dashboard shows profit and loss figures, so it needs the same
  // permission as that report. Everyone else keeps the shortcut boxes.
  if (ability.can(ReportsAction.READ_PROFIT_LOSS, AbilitySubject.Report)) {
    return <HomeDashboard />;
  }
  return (
    <div className="financial-reports homepage-shortcuts">
      <AccountsReceivableSection />
      <AccountsPayableSection />
      <FinancialAccountingSection />
      <ProductsServicesSection />
    </div>
  );
}
