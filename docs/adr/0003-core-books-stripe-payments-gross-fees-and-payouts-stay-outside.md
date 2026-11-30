# Core books online invoice payments gross; Stripe fees and payouts are booked outside core

When a customer pays an invoice by card through its payment link, Stewardry
records a payment received for the gross amount into the Stripe clearing
account, and nothing else. Stripe's fees and the payouts from Stripe to the
business's bank are left to whatever reconciles the business's Stripe balance:
the owner by hand, or an installed app that turns each Stripe payout into a
journal. Such an app must skip any charge that core has already booked as an
invoice payment, so no payment is counted twice.

Keeping core to the gross payment keeps the invoice exactly paid and leaves one
owner for everything that happens inside the business's Stripe balance.

## Considered options

- **Core books fees from Stripe's balance transaction and payouts on
  `payout.paid`.** Rejected: an installed app that books payouts would then
  double count fees and payouts for every business using both.
- **Book the net amount (after fees) straight to the bank.** Rejected: the
  invoice would look underpaid and the fee would vanish from the books.

## Consequences

- A business with no payout app matches each Stripe payout bank line against
  the Stripe clearing account by hand, and records the fee itself.
- An app that books payouts must recognise invoice payments booked by core (by
  the Stripe PaymentIntent id stored as the payment's reference) before it books
  a payout.
