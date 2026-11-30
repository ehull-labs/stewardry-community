import styled from 'styled-components';
import { StewardryMark } from './StewardryMark';
import { StewardryWordmark } from './StewardryWordmark';

/**
 * The full lockup: coin mark beside the Noto Serif wordmark, spaced as the
 * design board sets them.
 */
interface StewardryLogoProps {
  /** Height of the mark in px; the wordmark scales from it. */
  size?: number;
  muted?: boolean;
  className?: string;
}

export function StewardryLogo({
  size = 40,
  muted,
  className,
}: StewardryLogoProps) {
  return (
    <Lockup className={className}>
      <StewardryMark size={size} />
      <StewardryWordmark $muted={muted} style={{ fontSize: size * 0.82 }}>
        Stewardry
      </StewardryWordmark>
    </Lockup>
  );
}

const Lockup = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.38em;
  white-space: nowrap;
`;
