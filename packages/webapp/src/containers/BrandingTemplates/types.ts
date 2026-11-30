import type { PaymentDetails } from './paymentDetails';

export interface BrandingTemplateValues {
  templateName: string;

  // Document title: blank prints the document's default title.
  documentTitle?: string;

  // Company logo
  companyLogoKey?: string;
  companyLogoUri?: string;
}

export interface BrandingState extends ElementPreviewState {
  companyName: string;
  companyAddress: string;

  companyLogoKey: string;
  companyLogoUri: string;

  primaryColor: string;

  // Whether the organisation is VAT registered: an invoice's default document
  // title is then "VAT Invoice".
  vatRegistered?: boolean;

  // The organisation's payment details from invoice settings, or null until
  // filled in. The invoice preview prints them.
  paymentDetails?: PaymentDetails | null;
}

export interface ElementPreviewState {}
