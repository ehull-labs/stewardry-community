import styled from 'styled-components';

/**
 * The Stewardry mark: a steward's crest struck inside a coin.
 *
 * Petrol blue ink with a single copper rule. Inline SVG rather than an <img>
 * so the ink can follow the theme — in dark mode the petrol strokes turn
 * cream, exactly as the supplied dark variant does, while the copper stays
 * copper in both. One component, no second file to fall out of step.
 */
interface StewardryMarkProps {
  size?: number;
  className?: string;
}

export function StewardryMark({ size = 32, className }: StewardryMarkProps) {
  return (
    <MarkSvg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="Stewardry"
      className={className}
    >
      <circle cx="50" cy="50" r="45" fill="none" strokeWidth="3.5" />
      <circle cx="50" cy="50" r="38.5" fill="none" strokeWidth="1" />
      <g
        fill="none"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M36 60 C34.8 46 34.8 33 36.4 28 C42 25 58 25 63.6 28 C65.2 33 65.2 46 64 60" />
        <path d="M24 62.5 C33 61.3 41 60.8 50 60.8 C59 60.8 67 61.3 76 62.5" />
        <path d="M35.4 50 L64.6 50" stroke="var(--color-stewardry-copper)" />
      </g>
    </MarkSvg>
  );
}

const MarkSvg = styled.svg`
  /* Petrol in the light theme, cream in the dark one. The copper rule sets its
     own stroke and is untouched by either. */
  stroke: var(--color-primary);
  flex-shrink: 0;

  .bp4-dark & {
    stroke: var(--color-stewardry-paper);
  }
`;
