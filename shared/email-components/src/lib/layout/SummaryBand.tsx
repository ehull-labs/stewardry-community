import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Text,
  render,
} from '@react-email/components';
import type { CSSProperties, ReactElement, ReactNode } from 'react';
import {
  STEWARDRY_HELP_URL,
  STEWARDRY_LEGAL_LINE,
  STEWARDRY_URL,
  tokens as t,
} from './tokens';

/** Every email render returns both parts; the server sends both. */
export interface RenderedEmail {
  html: string;
  text: string;
}

export async function renderEmail(element: ReactElement): Promise<RenderedEmail> {
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true, htmlToTextOptions }),
  ]);
  return { html, text };
}

// The renderer's defaults, plus: a link whose text is its own address is
// printed once, not twice.
const htmlToTextOptions = {
  selectors: [
    { selector: 'img', format: 'skip' },
    { selector: '#__react-email-preview', format: 'skip' },
    {
      selector: 'a',
      options: { linkBrackets: false, hideLinkHrefIfSameAsText: true },
    },
  ],
};

interface SummaryBandLayoutProps {
  preview: string;
  /** Band background: Stewardry petrol, or the business's colour. */
  bandColor: string;
  band: ReactNode;
  children: ReactNode;
  footer: ReactNode;
}

/**
 * The shell of every email: a full-width band in the sender's colour, a white
 * card below it, and a footer outside the card.
 *
 * Built to survive the forced dark mode of Gmail and Outlook rather than to
 * carry a dark theme: every coloured surface sets its own background, text on
 * the band is always white, and logos sit on a white tile.
 */
export function SummaryBandLayout({
  preview,
  bandColor,
  band,
  children,
  footer,
}: SummaryBandLayoutProps) {
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Noto+Serif:wght@700&display=swap"
        />
      </Head>
      <Preview>{preview}</Preview>
      <Body style={bodyStyle}>
        <Container style={containerStyle}>
          <Section style={{ ...bandStyle, backgroundColor: bandColor }}>
            {band}
          </Section>
          <Section style={cardStyle}>{children}</Section>
          <Section style={footerStyle}>{footer}</Section>
        </Container>
      </Body>
    </Html>
  );
}

interface BandBrandProps {
  /** Business or Stewardry name: the wordmark, and the logo's alt text. */
  name: string;
  /** Usually `cid:<content id>`. Absent → the name is set as a wordmark. */
  logoSrc?: string;
  logoWidth?: number;
  logoHeight?: number;
}

/** The logo on a white tile, or the name as a serif wordmark. */
export function BandBrand({
  name,
  logoSrc,
  logoWidth,
  logoHeight = 36,
}: BandBrandProps) {
  if (!logoSrc) {
    return <Text style={wordmarkStyle}>{name}</Text>;
  }
  return (
    <table cellPadding={0} cellSpacing={0} role="presentation">
      <tbody>
        <tr>
          <td style={logoTileStyle}>
            <Img
              src={logoSrc}
              alt={name}
              height={String(logoHeight)}
              {...(logoWidth ? { width: String(logoWidth) } : {})}
              style={{ display: 'block', height: logoHeight, border: 0 }}
            />
          </td>
        </tr>
      </tbody>
    </table>
  );
}

interface BandHeadlineProps {
  eyebrow?: string;
  headline: string;
  subline?: string;
  /** Figures (an amount) are set larger than a sentence. */
  size?: 'figure' | 'sentence';
}

export function BandHeadline({
  eyebrow,
  headline,
  subline,
  size = 'sentence',
}: BandHeadlineProps) {
  return (
    <>
      {eyebrow && <Text style={eyebrowStyle}>{eyebrow}</Text>}
      <Text
        style={{
          ...headlineStyle,
          ...(size === 'figure' ? figureStyle : {}),
          marginTop: eyebrow ? 4 : 22,
        }}
      >
        {headline}
      </Text>
      {subline && <Text style={sublineStyle}>{subline}</Text>}
    </>
  );
}

interface EmailButtonProps {
  href: string;
  color: string;
  children: ReactNode;
}

/** A full-width button: one obvious tap target on a phone. */
export function EmailButton({ href, color, children }: EmailButtonProps) {
  return (
    <Section style={{ margin: '4px 0 22px' }}>
      <Button href={href} style={{ ...buttonStyle, backgroundColor: color }}>
        {children}
      </Button>
    </Section>
  );
}

/** A link shown as text under a button, for apps that block buttons. */
export function FallbackLink({ href }: { href: string }) {
  return (
    <Text style={smallStyle}>
      Or paste this link into your browser:
      <br />
      <Link href={href} style={{ color: t.petrol, wordBreak: 'break-all' }}>
        {href}
      </Link>
    </Text>
  );
}

export interface Fact {
  label: string;
  value: string;
}

/** Key facts in a two-column grid. */
export function FactsGrid({ facts }: { facts: Fact[] }) {
  const rows: Fact[][] = [];
  for (let i = 0; i < facts.length; i += 2) rows.push(facts.slice(i, i + 2));
  return (
    <>
      {rows.map((pair, i) => (
        <Row key={i}>
          {pair.map((fact) => (
            <Column key={fact.label} style={factCellStyle}>
              <Text style={factLabelStyle}>{fact.label}</Text>
              <Text style={factValueStyle}>{fact.value}</Text>
            </Column>
          ))}
          {pair.length === 1 && <Column style={factCellStyle} />}
        </Row>
      ))}
      <Hr style={ruleStyle} />
    </>
  );
}

/** Body copy; blank lines start a new paragraph. */
export function Paragraphs({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <>
      {text
        .split(/\n\s*\n/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <Text key={i} style={{ ...bodyTextStyle, whiteSpace: 'pre-line' }}>
            {p}
          </Text>
        ))}
    </>
  );
}

/** A shaded note, such as "Didn't sign up? Ignore this email." */
export function Note({ children }: { children: ReactNode }) {
  return (
    <Section style={noteStyle}>
      <Text style={{ ...smallStyle, margin: 0 }}>{children}</Text>
    </Section>
  );
}

export interface LineItem {
  label: string;
  /** "2 × £420.00" or similar, shown muted after the label. */
  detail?: string;
  amount?: string;
}

export interface TotalLine {
  label: string;
  value: string;
  /** The figure that matters most (total, amount due) is set bold. */
  strong?: boolean;
}

/** Line items and totals in a shaded panel. */
export function LineItemsPanel({
  items,
  totals,
}: {
  items: LineItem[];
  totals: TotalLine[];
}) {
  return (
    <Section style={panelStyle}>
      {items.map((item, i) => (
        <Row key={i}>
          <Column style={itemLabelStyle}>
            {item.label}
            {item.detail && (
              <span style={{ color: t.muted }}> {item.detail}</span>
            )}
          </Column>
          <Column align="right" style={itemAmountStyle}>
            {/* The leading space separates the cells in the plain text. */}
            {' '}
            {item.amount ?? ''}
          </Column>
        </Row>
      ))}
      {items.length > 0 && totals.length > 0 && (
        <Hr style={{ ...ruleStyle, margin: '8px 0' }} />
      )}
      {totals.map((line) => (
        <Row key={line.label}>
          <Column
            style={{
              ...itemLabelStyle,
              color: line.strong ? t.ink : t.muted,
              fontWeight: line.strong ? 700 : 400,
            }}
          >
            {line.label}
          </Column>
          <Column
            align="right"
            style={{
              ...itemAmountStyle,
              fontWeight: line.strong ? 700 : 400,
              fontSize: line.strong ? 15 : 14,
            }}
          >
            {' '}
            {line.value}
          </Column>
        </Row>
      ))}
    </Section>
  );
}

/**
 * Footer of an account email: why the person received it, where to get
 * help (the website's contact form; the site lists no email address), and
 * the company's legal line.
 */
export function AccountFooter({ reason }: { reason: string }) {
  return (
    <>
      <Text style={footTextStyle}>{reason}</Text>
      <Text style={footTextStyle}>
        <Link href={STEWARDRY_HELP_URL} style={{ color: t.petrol }}>
          Need help? Contact us
        </Link>
      </Text>
      <Text style={footTextStyle}>{STEWARDRY_LEGAL_LINE}</Text>
    </>
  );
}

/**
 * Footer of a business email: the business's own details, where replies go,
 * and a small Stewardry credit.
 */
export function BusinessFooter({
  businessName,
  address,
}: {
  businessName: string;
  address?: string;
}) {
  return (
    <>
      <Text style={footTextStyle}>
        {address ? `${businessName} · ${address}` : businessName}
      </Text>
      <Text style={footTextStyle}>
        Reply to this email to reach {businessName}.
      </Text>
      <Text style={{ ...footTextStyle, color: t.faint }}>
        Sent with{' '}
        <Link href={STEWARDRY_URL} style={{ color: t.faint }}>
          Stewardry
        </Link>
      </Text>
    </>
  );
}

/** Greeting and body copy share this style. */
export function BodyText({ children }: { children: ReactNode }) {
  return <Text style={bodyTextStyle}>{children}</Text>;
}

const bodyStyle: CSSProperties = {
  backgroundColor: t.page,
  margin: 0,
  padding: 0,
  fontFamily: t.sans,
  color: t.ink,
};
const containerStyle: CSSProperties = {
  maxWidth: t.maxWidth,
  width: '100%',
  margin: '0 auto',
  padding: '24px 12px',
};
const bandStyle: CSSProperties = {
  borderRadius: `${t.cardRadius}px ${t.cardRadius}px 0 0`,
  padding: '28px 32px',
};
const cardStyle: CSSProperties = {
  backgroundColor: t.paper,
  borderRadius: `0 0 ${t.cardRadius}px ${t.cardRadius}px`,
  padding: '28px 32px',
  color: t.ink,
};
const footerStyle: CSSProperties = { padding: '20px 16px' };
const onBand: CSSProperties = { color: t.onBand, margin: 0 };
const wordmarkStyle: CSSProperties = {
  ...onBand,
  fontFamily: t.serif,
  fontSize: 22,
  lineHeight: '28px',
  fontWeight: 700,
};
const logoTileStyle: CSSProperties = {
  backgroundColor: '#FFFFFF',
  borderRadius: 6,
  padding: '8px 12px',
};
const eyebrowStyle: CSSProperties = {
  ...onBand,
  fontSize: 14,
  lineHeight: '20px',
  marginTop: 22,
  opacity: 0.85,
};
const headlineStyle: CSSProperties = {
  ...onBand,
  fontFamily: t.serif,
  fontSize: 28,
  lineHeight: '34px',
  fontWeight: 700,
};
const figureStyle: CSSProperties = {
  fontSize: 40,
  lineHeight: '48px',
  fontVariantNumeric: 'tabular-nums',
};
const sublineStyle: CSSProperties = {
  ...onBand,
  fontSize: 14,
  lineHeight: '20px',
  marginTop: 2,
  opacity: 0.85,
};
const buttonStyle: CSSProperties = {
  display: 'block',
  textAlign: 'center',
  color: '#FFFFFF',
  fontSize: 16,
  lineHeight: '20px',
  fontWeight: 600,
  padding: '15px 20px',
  borderRadius: t.buttonRadius,
  textDecoration: 'none',
};
const bodyTextStyle: CSSProperties = {
  fontSize: 15,
  lineHeight: '24px',
  color: t.ink,
  margin: '0 0 14px',
};
const smallStyle: CSSProperties = {
  fontSize: 13,
  lineHeight: '20px',
  color: t.muted,
  margin: '0 0 14px',
};
const noteStyle: CSSProperties = {
  backgroundColor: t.page,
  borderRadius: 8,
  padding: '14px 16px',
};
const factCellStyle: CSSProperties = {
  width: '50%',
  verticalAlign: 'top',
  paddingBottom: 12,
};
const factLabelStyle: CSSProperties = {
  fontSize: 12,
  lineHeight: '16px',
  color: t.muted,
  margin: 0,
  textTransform: 'uppercase',
  letterSpacing: 1,
};
const factValueStyle: CSSProperties = {
  fontSize: 15,
  lineHeight: '22px',
  fontWeight: 600,
  color: t.ink,
  margin: '2px 0 0',
};
const ruleStyle: CSSProperties = {
  border: 'none',
  borderTop: `1px solid ${t.rule}`,
  margin: '8px 0 20px',
};
const panelStyle: CSSProperties = {
  backgroundColor: t.page,
  borderRadius: 8,
  padding: '12px 16px',
  marginTop: 8,
};
const itemLabelStyle: CSSProperties = {
  fontSize: 14,
  lineHeight: '20px',
  padding: '6px 0',
  color: t.ink,
};
const itemAmountStyle: CSSProperties = {
  fontSize: 14,
  lineHeight: '20px',
  padding: '6px 0 6px 12px',
  color: t.ink,
  whiteSpace: 'nowrap',
  fontVariantNumeric: 'tabular-nums',
};
const footTextStyle: CSSProperties = {
  fontSize: 12,
  lineHeight: '18px',
  color: t.muted,
  margin: '0 0 6px',
  textAlign: 'center',
};
