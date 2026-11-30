import { ApiProperty } from '@nestjs/swagger';

export class PaymentLinkAddressDto {
  @ApiProperty({ description: 'Address line 1' })
  address1: string;

  @ApiProperty({ description: 'Address line 2' })
  address2: string;

  @ApiProperty({ description: 'Postal code' })
  postalCode: string;

  @ApiProperty({ description: 'City' })
  city: string;

  @ApiProperty({ description: 'State or province' })
  stateProvince: string;

  @ApiProperty({ description: 'Phone number' })
  phone: string;
}

export class PaymentLinkOrganizationDto {
  @ApiProperty({ type: 'object', description: 'Organization address' })
  address: Record<string, PaymentLinkAddressDto>;

  @ApiProperty({
    description:
      'Organisation name: the legal name, and "trading as" the trading name when there is one',
  })
  name: string;

  @ApiProperty({ description: 'Primary brand color' })
  primaryColor: string;

  @ApiProperty({ description: 'Logo URI' })
  logoUri: string;

  @ApiProperty({ description: 'Formatted address text' })
  addressTextFormatted: string;

  @ApiProperty({
    description:
      'Whether the organisation is VAT registered, which titles its invoices "VAT Invoice" by default',
  })
  vatRegistered: boolean;
}

export class PaymentLinkEntryDto {
  @ApiProperty({
    description:
      'Line item description; blank on a free-text line, whose description is its name',
  })
  description: string;

  @ApiProperty({
    description: "The item's name, or a free-text line's description",
  })
  itemName: string;

  @ApiProperty({ description: 'Quantity' })
  quantity: number;

  @ApiProperty({ description: 'Formatted quantity' })
  quantityFormatted: string;

  @ApiProperty({ description: 'Unit rate' })
  rate: number;

  @ApiProperty({ description: 'Formatted rate' })
  rateFormatted: string;

  @ApiProperty({ description: 'Line total' })
  total: number;

  @ApiProperty({ description: 'Formatted total' })
  totalFormatted: string;
}

export class PaymentLinkTaxEntryDto {
  @ApiProperty({ description: 'Tax name' })
  name: string;

  @ApiProperty({ description: 'Tax rate amount' })
  taxRateAmount: number;

  @ApiProperty({ description: 'Formatted tax rate amount' })
  taxRateAmountFormatted: string;

  @ApiProperty({ description: 'Tax rate code' })
  taxRateCode: string;
}

export class PaymentLinkBrandingTemplateDto {
  @ApiProperty({ description: 'Company logo URI' })
  companyLogoUri: string;

  @ApiProperty({ description: 'Primary color' })
  primaryColor: string;

  @ApiProperty({ description: 'Secondary color', required: false })
  secondaryColor?: string;

  @ApiProperty({
    description:
      'The document title typed on the invoice template; blank prints the default title',
    required: false,
  })
  documentTitle?: string;
}

export class PaymentLinkPaymentDetailsDto {
  @ApiProperty({ description: 'Account name' })
  accountName: string;

  @ApiProperty({ description: 'Sort code, as printed: 00-00-00' })
  sortCode: string;

  @ApiProperty({ description: 'Account number' })
  accountNumber: string;

  @ApiProperty({
    description: 'The reference to quote; the invoice number unless one is set',
  })
  reference: string;
}

export class GetInvoicePaymentLinkResponseDto {
  @ApiProperty({ description: 'Amount due' })
  dueAmount: number;

  @ApiProperty({ description: 'Formatted amount due' })
  dueAmountFormatted: string;

  @ApiProperty({ description: 'Due date' })
  dueDate: string;

  @ApiProperty({ description: 'Formatted due date' })
  dueDateFormatted: string;

  @ApiProperty({ description: 'Formatted invoice date' })
  invoiceDateFormatted: string;

  @ApiProperty({ description: 'Invoice number' })
  invoiceNo: string;

  @ApiProperty({ description: 'Payment amount' })
  paymentAmount: number;

  @ApiProperty({ description: 'Formatted payment amount' })
  paymentAmountFormatted: string;

  @ApiProperty({ description: 'Subtotal' })
  subtotal: number;

  @ApiProperty({ description: 'Formatted subtotal' })
  subtotalFormatted: string;

  @ApiProperty({ description: 'Formatted subtotal in local currency' })
  subtotalLocalFormatted: string;

  @ApiProperty({ description: 'Total amount' })
  total: number;

  @ApiProperty({ description: 'Formatted total' })
  totalFormatted: string;

  @ApiProperty({ description: 'Formatted total in local currency' })
  totalLocalFormatted: string;

  @ApiProperty({ description: 'Customer name' })
  customerName: string;

  @ApiProperty({ description: 'Invoice message' })
  invoiceMessage: string;

  @ApiProperty({ description: 'Terms and conditions' })
  termsConditions: string;

  @ApiProperty({
    type: [PaymentLinkEntryDto],
    description: 'Invoice line entries',
  })
  entries: PaymentLinkEntryDto[];

  @ApiProperty({ type: [PaymentLinkTaxEntryDto], description: 'Tax entries' })
  taxes: PaymentLinkTaxEntryDto[];

  @ApiProperty({
    type: PaymentLinkBrandingTemplateDto,
    description: 'Branding template',
  })
  brandingTemplate: PaymentLinkBrandingTemplateDto;

  @ApiProperty({
    type: PaymentLinkOrganizationDto,
    description: 'Organization metadata',
  })
  organization: PaymentLinkOrganizationDto;

  @ApiProperty({ description: 'Whether Stripe is available as payment method' })
  hasStripePaymentMethod: boolean;

  @ApiProperty({ description: 'Whether invoice has receivable balance' })
  isReceivable: boolean;

  @ApiProperty({ description: 'Formatted customer address' })
  formattedCustomerAddress: string;

  @ApiProperty({
    type: PaymentLinkPaymentDetailsDto,
    nullable: true,
    description:
      'The payment details the invoice prints: null when the organisation has not filled them in or the invoice template hides them',
  })
  paymentDetails: PaymentLinkPaymentDetailsDto | null;
}

export class GetInvoicePaymentLinkResponseWrapperDto {
  @ApiProperty({
    type: GetInvoicePaymentLinkResponseDto,
    description: 'Payment link invoice metadata',
  })
  data: GetInvoicePaymentLinkResponseDto;
}
