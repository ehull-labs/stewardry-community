import { Card, Icon, type IconName } from '@blueprintjs/core';
import React from 'react';
import styled from 'styled-components';

/**
 * The page reads as a ledger of the ways you can sign in: ruled rows, ink for
 * what is on, muted for what is not. Colours come from the Stewardry tokens so
 * the dark theme follows without a second set of rules.
 */
export const SecurityLayout = styled.div`
  width: 100%;
  max-width: 760px;
  padding: 24px 24px 48px;
  color: var(--color-stewardry-text);

  section {
    scroll-margin-top: 12px;
  }

  h2 {
    margin: 0;
    font-size: 18px;
    line-height: 1.3;
    color: var(--color-stewardry-ink);
  }

  @media (max-width: 1023px) {
    padding: 16px 16px calc(32px + env(safe-area-inset-bottom));

    .bp4-button:not(.bp4-small) {
      min-height: 44px;
    }

    .bp4-input {
      height: 44px;
      font-size: 16px; // anything smaller makes iOS Safari zoom on focus
    }
  }
`;

export const Lede = styled.p`
  max-width: 62ch;
  margin: 0 0 20px;
  color: var(--color-stewardry-muted);
  line-height: 1.5;
`;

export const SectionCard = styled(Card)`
  margin-bottom: 16px;
  padding: 20px;
  background: var(--color-card-background);
  border: 1px solid var(--color-card-border);
  box-shadow: none;

  @media (max-width: 639px) {
    padding: 16px;
  }
`;

export const SectionIntro = styled.p`
  max-width: 62ch;
  margin: 6px 0 16px;
  color: var(--color-stewardry-muted);
  line-height: 1.5;
`;

export const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
`;

export const Hint = styled.p`
  margin: 8px 0 0;
  font-size: 13px;
  color: var(--color-stewardry-muted);
`;

type LedgerTone = 'on' | 'off';

const Ledger = styled.dl`
  margin: 0 0 16px;
  border-top: 1px solid var(--color-stewardry-ruled);
`;

const LedgerRowBox = styled.div<{ $tone: LedgerTone }>`
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  padding: 10px 2px;
  border-bottom: 1px solid var(--color-stewardry-ruled);

  .ledger__icon {
    flex: none;
    color: ${({ $tone }) =>
      $tone === 'on'
        ? 'var(--color-stewardry-copper)'
        : 'var(--color-stewardry-muted)'};
  }

  dt {
    flex: 1 1 auto;
    color: var(--color-stewardry-ink);
    font-weight: 600;
  }

  dd {
    margin: 0;
    text-align: right;
    font-variant-numeric: tabular-nums;
    color: ${({ $tone }) =>
      $tone === 'on'
        ? 'var(--color-stewardry-text)'
        : 'var(--color-stewardry-muted)'};
  }
`;

export function SignInLedger({
  rows,
}: {
  rows: Array<{
    icon: IconName;
    label: string;
    value: string;
    tone: LedgerTone;
  }>;
}) {
  return (
    <Ledger aria-label="How you can sign in">
      {rows.map((row) => (
        <LedgerRowBox key={row.label} $tone={row.tone}>
          <Icon className="ledger__icon" icon={row.icon} size={16} />
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </LedgerRowBox>
      ))}
    </Ledger>
  );
}

export const ConfirmedBar = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding: 12px 12px 12px 16px;
  border: 1px solid var(--color-card-border);
  border-left: 3px solid var(--color-stewardry-copper);
  border-radius: 3px;
  background: var(--color-card-background);

  .confirmed__icon {
    flex: none;
    color: var(--color-stewardry-copper);
  }

  .confirmed__text {
    flex: 1 1 auto;
    min-width: 0;
    line-height: 1.4;
  }

  strong {
    display: block;
    color: var(--color-stewardry-ink);
  }

  .confirmed__time {
    font-variant-numeric: tabular-nums;
  }
`;

export const AlternativeLink = styled.button`
  padding: 10px 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: 13px;
  color: var(--color-primary);
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--color-ui-focus-border, var(--color-primary));
    outline-offset: 2px;
  }
`;

export const PasskeyList = styled.ul`
  margin: 16px 0 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--color-stewardry-ruled);
`;

export const PasskeyItem = styled.li`
  padding: 12px 0;
  border-bottom: 1px solid var(--color-stewardry-ruled);

  .passkey__row {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .passkey__icon {
    flex: none;
    color: var(--color-stewardry-copper);
  }

  .passkey__text {
    flex: 1 1 180px;
    min-width: 0;
    line-height: 1.4;
  }

  .passkey__name {
    display: block;
    color: var(--color-stewardry-ink);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .passkey__meta {
    font-size: 13px;
    color: var(--color-stewardry-muted);
  }

  .passkey__actions {
    display: flex;
    gap: 4px;
    margin-left: auto;
  }

  // On a phone the actions drop under the name, lined up with it, rather than
  // floating at the far edge of an otherwise empty row.
  @media (max-width: 639px) {
    .passkey__actions {
      flex-basis: 100%;
      margin-left: 18px;
    }
  }
`;

export const InlineForm = styled.form`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;

  .bp4-input-group {
    flex: 1 1 200px;
  }
`;

export const Steps = styled.ol`
  display: grid;
  gap: 20px;
  margin: 16px 0 0;
  padding: 0;
  list-style: none;
  counter-reset: step;

  > li {
    position: relative;
    padding-left: 36px;
    counter-increment: step;
  }

  > li::before {
    content: counter(step);
    position: absolute;
    top: -1px;
    left: 0;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border: 1px solid var(--color-stewardry-copper);
    border-radius: 50%;
    font-size: 13px;
    font-weight: 600;
    color: var(--color-stewardry-copper);
  }

  h3 {
    margin: 0 0 8px;
    font-size: 15px;
    color: var(--color-stewardry-ink);
  }

  .steps__qr {
    display: inline-block;
    padding: 8px;
    border-radius: 4px;
    background: #fff; // scanners need dark-on-light whatever the theme
  }
`;

export const SetupKey = styled.code`
  display: inline-block;
  padding: 2px 6px;
  font-size: 13px;
  letter-spacing: 0.04em;
  overflow-wrap: anywhere;
`;

export const RecoveryCodeGrid = styled.ul`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 16px;
  margin: 12px 0;
  padding: 0;
  list-style: none;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
`;
