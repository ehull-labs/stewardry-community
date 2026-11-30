import React from 'react';

interface DashboardPageContentProps {
  children: React.ReactNode;
  mobileFlow?: boolean;
}

export function DashboardPageContent({
  children,
  mobileFlow = false,
}: DashboardPageContentProps) {
  const className = mobileFlow
    ? 'dashboard__page-content dashboard__page-content--mobile-flow'
    : 'dashboard__page-content';

  return <div className={className}>{children}</div>;
}
