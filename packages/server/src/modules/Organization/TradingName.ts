/**
 * The name a business prints on its documents and customer emails: its legal
 * name, then "trading as" its trading name when it has one (GLOSSARY.md). A
 * trading name the same as the legal name adds nothing, so it is left off.
 * @param {string | null | undefined} legalName
 * @param {string | null | undefined} tradingName
 * @returns {string}
 */
export const nameTradingAs = (
  legalName: string | null | undefined,
  tradingName: string | null | undefined,
): string => {
  const legal = (legalName ?? '').trim();
  const trading = (tradingName ?? '').trim();

  if (!trading || trading.toLowerCase() === legal.toLowerCase()) return legal;
  if (!legal) return trading;
  return `${legal} trading as ${trading}`;
};
