import styled from 'styled-components';

/**
 * The product wordmark, in the Stewardry identity: Noto Serif bold, petrol
 * blue, cream in dark mode. Set as type rather than the design file's SVG
 * <text> so no font has to travel inside an image and the browser hyphenates,
 * scales and themes it like any other text.
 */
export const StewardryWordmark = styled.span<{ $muted?: boolean }>`
  display: inline-block;
  font-family: 'Noto Serif', Georgia, 'Times New Roman', serif;
  font-weight: 700;
  font-size: 34px;
  line-height: 1.1;
  letter-spacing: 0;
  color: var(--color-primary);

  .bp4-dark & {
    color: ${(p) => (p.$muted ? 'rgba(253, 252, 249, 0.72)' : '#fdfcf9')};
  }
`;
