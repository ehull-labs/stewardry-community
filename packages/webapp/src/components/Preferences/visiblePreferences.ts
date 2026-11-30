/** The menu as this installation offers it: billing only where there is one. */
export const visiblePreferences = <T extends { needsBilling?: boolean }>(
  items: T[],
  billingAvailable: boolean,
): T[] => items.filter((item) => !item.needsBilling || billingAvailable);
