import { Meta, StoryFn } from '@storybook/react';
import {
  InvoicePaymentEmail,
  InvoicePaymentEmailProps,
} from './InvoicePaymentEmail';

export default {
  title: 'Email/InvoicePaymentEmail',
  component: InvoicePaymentEmail,
} as Meta;

const Template: StoryFn<InvoicePaymentEmailProps> = (args) => (
  <InvoicePaymentEmail {...args} />
);

export const Default: StoryFn<InvoicePaymentEmailProps> = Template.bind({});

Default.args = {
  preview: 'Invoice INV-0042 from Hartley & Webb Joinery Ltd',
  companyName: 'Hartley & Webb Joinery Ltd',
  companyAddress: 'Unit 4, Wharf Road, York YO1 7AA',
  invoiceNumber: 'INV-0042',
  issueDate: '17 Nov 2026',
  dueDate: '1 Dec 2026',
  customerName: 'Brook Café Ltd',
  invoiceMessage: 'Hi Sam,\n\nYour invoice is attached.\n\nTom',
  subtotal: '£1,070.00',
  taxes: [{ label: 'VAT (20%)', amount: '£214.00' }],
  total: '£1,284.00',
  dueAmount: '£1,284.00',
  viewInvoiceButtonUrl: 'https://app.stewardry.co.uk/payment/demo',
  items: [
    { label: 'Annual boiler service', quantity: '1', rate: '£180.00', total: '£180.00' },
    { label: 'Radiator replacement', quantity: '2', rate: '£420.00', total: '£840.00' },
  ],
};
