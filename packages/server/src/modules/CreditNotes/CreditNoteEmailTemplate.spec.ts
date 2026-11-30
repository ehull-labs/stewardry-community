import { renderCreditNoteEmailTemplate } from '@bigcapital/email-components';

const flat = (text: string) => text.replace(/\s+/g, ' ');

/**
 * Nothing sends a credit note email yet, so its restyle is checked by
 * rendering the template directly.
 */
describe('Credit note email template', () => {
  const render = (overrides = {}) =>
    renderCreditNoteEmailTemplate({
      preview: 'Credit note CN-0004',
      companyName: 'Acme Plumbing Ltd',
      companyAddress: '12 High Street, Leeds, LS1 4AB',
      companyLogoUri: 'cid:business_logo',
      primaryColor: '#0F6E66',
      creditNoteNumber: 'CN-0004',
      creditNoteDate: '21 Nov 2026',
      customerName: 'Brook Café Ltd',
      message: 'Hi Sam,\n\nWe have credited the returned valve.',
      subtotal: '£40.00',
      total: '£48.00',
      taxes: [{ label: 'VAT (20%)', amount: '£8.00' }],
      items: [
        { label: 'Valve', quantity: '1', rate: '£40.00', total: '£40.00' },
      ],
      ...overrides,
    });

  it('renders in the business design with a plain-text part', async () => {
    const { html, text } = await render();

    expect(html).toMatch(/background-color:\s*#0F6E66/i);
    expect(html).toContain('src="cid:business_logo"');
    expect(flat(text)).toContain(
      'Credit note CN-0004 for Brook Café Ltd £48.00',
    );
    expect(flat(text)).toContain('Valve × 1 £40.00');
    expect(flat(text)).toContain('Total credit £48.00');
    expect(flat(text)).toContain(
      'Acme Plumbing Ltd · 12 High Street, Leeds, LS1 4AB',
    );
    expect(flat(text)).toContain('Sent with Stewardry');
  });

  it('shows the business name as a wordmark without a logo', async () => {
    const { html } = await render({ companyLogoUri: undefined });

    expect(html).not.toContain('<img');
    expect(html).toMatch(/Noto Serif[^>]*>Acme Plumbing Ltd</);
  });

  it('never mentions Bigcapital', async () => {
    const { html, text } = await render();

    expect(html).not.toMatch(/bigcapital/i);
    expect(text).not.toMatch(/bigcapital/i);
  });
});
