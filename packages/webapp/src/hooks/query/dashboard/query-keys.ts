// Query key constants
export const DASHBOARD_SUMMARY = 'DASHBOARD_SUMMARY';

// Query key factory
export const dashboardKeys = {
  summary: () => [DASHBOARD_SUMMARY] as const,
};
