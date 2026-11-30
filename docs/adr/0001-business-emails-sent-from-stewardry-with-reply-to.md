# Business emails are sent from Stewardry's address, with replies going to the business

A business email (an invoice, estimate, receipt or payment received) goes out
from a Stewardry address with the sender shown as "{Business} via Stewardry",
and a Reply-To set to the organisation's reply-to email, or to the email of
the person who sent it when the organisation has none. Sending from the
business's own address would fail SPF, DKIM and DMARC for any domain we do not
control, so the message would land in spam or be rejected; a Stewardry From
keeps delivery reliable while replies still reach the business, not Stewardry.

## Considered options

- **Send from the business's own address.** Rejected: it fails authentication
  unless every customer adds DNS records for us, which few small firms can do.
- **Keep Stewardry's address with no Reply-To.** Rejected: a client replying
  to an invoice wrote to Stewardry instead of the business, which is how it
  worked before this decision.

## Exception: an install that sends through the business's own mail server

Where Stewardry runs for a single business that sends through its own SMTP
server, business emails go from the business's own address, shown under the
organisation's name with no "via Stewardry", and keep the same Reply-To. There
is no Stewardry address to send from, so the business's own provider handles
SPF, DKIM and DMARC for its domain.
