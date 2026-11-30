import {
  getTaxCategory,
  SHORT_LAYOUT_BOXES,
  suggestedLayout,
  TAX_CATEGORY_BOXES,
} from './TaxCategories';

describe('short layout', () => {
  it('puts every SA103F box in exactly one short box of the same kind', () => {
    for (const box of TAX_CATEGORY_BOXES) {
      const shortBoxes = SHORT_LAYOUT_BOXES.filter((s) =>
        (s.boxes as readonly string[]).includes(box),
      );
      expect(shortBoxes).toHaveLength(1);
      expect(shortBoxes[0].kind).toBe(getTaxCategory(box).kind);
    }
  });
});

describe('suggestedLayout', () => {
  it.each([
    [0, 'short'],
    [-500, 'short'],
    [89_999.99, 'short'],
    [90_000, 'full'],
    [250_000, 'full'],
  ])('suggests for a turnover of %s the %s layout', (turnover, layout) => {
    expect(suggestedLayout(turnover)).toBe(layout);
  });
});
