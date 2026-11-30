# Email design reference

Every email Stewardry sends uses one design, called the **Summary band**. This page describes it
well enough for another app to reproduce it without sharing code. A separately licensed app should
**copy the design, never import code**, since Stewardry's code is AGPL.

In this repo the design lives in `shared/email-components` (`layout/SummaryBand.tsx`,
`layout/BusinessEmailLayout.tsx`, `layout/tokens.ts`). The decision and the alternatives it beat
are recorded on spec #37 and the `prototype/email-design` branch.

Terms used here are defined in [GLOSSARY.md](../GLOSSARY.md). An **Account email** goes from
Stewardry to a Stewardry user (sign-up, password reset, invitation). A **Business email** is sent by
a business through Stewardry to that business's client (invoice, estimate, receipt, payment
received).

## Tokens

| Token | Value | Used for |
|---|---|---|
| Petrol | `#123B5C` | Account email band; default business colour |
| Copper | `#B87333` | Account email button |
| Ink | `#1C2127` | Body text |
| Muted | `#5B6670` | Labels, footer text, notes |
| Faint | `#8A949C` | "Sent with Stewardry" |
| Rule | `#D7DDE2` | Dividers |
| Page | `#F1F3F4` | Background behind the card; shaded panels |
| Paper | `#FFFFFF` | The card |

- **Headings and figures:** Noto Serif bold, falling back to Georgia, then "Times New Roman", serif.
- **Body:** "Helvetica Neue", Helvetica, Arial, sans-serif. Body text 15px on a 24px line.
- **Figures** use tabular numerals, so amounts line up.
- **Width:** at most 560px, centred, with 12px either side on a phone.
- **Radius:** 10px on the card, 8px on buttons and panels, 6px on the logo tile.

## Structure

Top to bottom:

1. **Band.** Full width, in the sender's colour: petrol for an account email, the business's
   colour for a business email (petrol when the business never chose one). It carries:
   - the **logo** on a white tile (8px × 12px padding), 36px tall; or, with no logo, the
     **wordmark**: the name in Noto Serif bold, 22px, white;
   - an optional **eyebrow** line, 14px white at 85% opacity, e.g. "Invoice INV-0042 for Brook
     Café Ltd";
   - the **headline**, Noto Serif bold, white: 40px for an amount, 28px for a sentence;
   - an optional **sub-line**, 14px white at 85% opacity, e.g. "Due 1 Dec 2026".
2. **Card.** White, 28px × 32px padding, square top corners where it meets the band. In order:
   - one **full-width button**, 15px × 20px padding, 16px semibold white text, in copper for an
     account email or the business colour for a business email;
   - for an account email, the link again as text under the button, for apps that block buttons;
   - for a business email, the **facts grid**: two columns of uppercase 12px muted labels over
     15px semibold values (e.g. Invoice / Issued, Billed to / From), then a rule;
   - the **message**, paragraph by paragraph;
   - a **shaded panel** (page colour) for line items and totals: label left, amount right, the
     quantity muted after the label, the total in bold;
   - for an account email, a shaded **note** such as "Didn't sign up? Ignore this email and
     nothing will happen."
3. **Footer.** Outside the card, centred, 12px muted.

## Footer wording

**Account email**, three lines:

1. Why they received it, one sentence per email, e.g. "You're receiving this because this address
   was used to sign up at app.stewardry.co.uk."
2. "Need help? Contact us", linking to `https://stewardry.co.uk/about#get-in-touch`. The website
   shows no email address, so support always goes through the contact form.
3. "Budd and Todd Ltd, trading as Stewardry, 338 Hessle Road, Hull HU3 3SB. Company number
   13766118, registered in England and Wales." (CLAUDE.md: the company is always named as
   "Budd and Todd Ltd, trading as Stewardry".)

**Business email**, three lines:

1. The business's name and its address on one line, "Acme Plumbing Ltd · 12 High Street, Leeds,
   LS1 4AB". Leave the address out when the business has none.
2. "Reply to this email to reach {Business}."
3. "Sent with Stewardry", in the faint colour, linking to `https://stewardry.co.uk`. Never "Powered
   by"; the email belongs to the business, not to us.

## Sender and replies

- Account emails come from the plain Stewardry sender with no Reply-To.
- Business emails come from "{Business} via Stewardry" at Stewardry's sender address, with
  Reply-To set to the business (ADR 0001). Strip control characters from the business name and
  let the mail library quote it.

## Plain text

Every email is sent with a plain-text part as well as HTML. The plain text must carry everything
needed to act: the amount, the due date, and the link written out in full. Print a link once, not
as "text [url]" when the text is the URL.

## Dark mode

There is no designed dark theme. Instead, the email must survive the forced dark mode in Gmail and
Outlook:

- declare `color-scheme: light dark` and `supported-color-schemes: light dark`;
- give every coloured surface an explicit background colour;
- keep text on the band white, and never put the brand colour behind dark text;
- if white text on the business colour would fall below 3:1 contrast (a pale brand colour), use
  petrol for the band and button instead;
- keep logos on a white tile, so a dark logo stays visible when the band is inverted.

## Images

Attach logos to the email and reference them by content ID (`cid:`). Never link to a stored image:
links to private storage expire, and many clients block remote images. If the logo cannot be
loaded, send the email anyway with the wordmark.
