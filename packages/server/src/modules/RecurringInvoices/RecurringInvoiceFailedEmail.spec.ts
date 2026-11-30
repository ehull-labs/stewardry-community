import {
  STEWARDRY_LOGO_CID,
  renderRecurringInvoiceFailedEmail,
} from '@bigcapital/email-components';

const flat = (text: string) => text.replace(/\s+/g, ' ');

describe('Recurring invoice failed email', () => {
  const render = () =>
    renderRecurringInvoiceFailedEmail({
      name: 'Sam',
      organizationName: 'Acme Plumbing Ltd',
      customerName: 'Brook Café Ltd',
      occurrenceDate: '1 Dec 2026',
      reason: 'The customer Brook Café Ltd has no email address.',
      profileUrl: 'https://app.stewardry.co.uk/recurring-invoices/7',
    });

  it('says which invoice is paused, why, and where to fix it', async () => {
    const { text } = await render();
    const plain = flat(text);

    expect(plain).toContain('Hi Sam,');
    expect(plain).toContain(
      "We couldn't make the recurring invoice for Brook Café Ltd due on 1 Dec 2026",
    );
    expect(plain).toContain('has no email address');
    expect(plain).toContain('https://app.stewardry.co.uk/recurring-invoices/7');
    expect(plain).toContain('Run now');
    expect(plain).toContain('you own Acme Plumbing Ltd');
  });

  it('uses the account email design', async () => {
    const { html } = await render();
    expect(html).toContain(`cid:${STEWARDRY_LOGO_CID}`);
    expect(html.toLowerCase()).toContain('#123b5c');
    expect(html.toLowerCase()).toContain('#b87333');
  });
});
