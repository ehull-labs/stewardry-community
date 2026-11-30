import {
  AccountFooter,
  BandBrand,
  BandHeadline,
  BodyText,
  EmailButton,
  FactsGrid,
  FallbackLink,
  Note,
  SummaryBandLayout,
  renderEmail,
} from './layout/SummaryBand';
import { STEWARDRY_LOGO_CID, tokens } from './layout/tokens';

export interface RecurringInvoiceFailedEmailProps {
  /** The owner's first name, for the greeting; omitted when unknown. */
  name?: string;
  organizationName: string;
  customerName: string;
  /** The occurrence date, already formatted, e.g. "1 Dec 2026". */
  occurrenceDate: string;
  /** Why the invoice wasn't made, in a sentence. */
  reason: string;
  /** Where the owner can fix it and resume. */
  profileUrl: string;
}

/**
 * Sent to an organisation's owner when a recurring invoice couldn't be made
 * and its profile was paused.
 */
export function RecurringInvoiceFailedEmail({
  name,
  organizationName,
  customerName,
  occurrenceDate,
  reason,
  profileUrl,
}: RecurringInvoiceFailedEmailProps) {
  return (
    <SummaryBandLayout
      preview={`A recurring invoice for ${customerName} is paused`}
      bandColor={tokens.petrol}
      band={
        <>
          <BandBrand
            name="Stewardry"
            logoSrc={`cid:${STEWARDRY_LOGO_CID}`}
            logoWidth={188}
            logoHeight={36}
          />
          <BandHeadline
            eyebrow={organizationName}
            headline="A recurring invoice is paused"
            subline={`Due to be made on ${occurrenceDate}`}
          />
        </>
      }
      footer={
        <AccountFooter
          reason={`You're receiving this because you own ${organizationName} on Stewardry.`}
        />
      }
    >
      <BodyText>{name ? `Hi ${name},` : 'Hi,'}</BodyText>
      <BodyText>
        We couldn't make the recurring invoice for {customerName} due on{' '}
        {occurrenceDate}, so we've paused it. No invoices will be made from it
        until you resume it.
      </BodyText>
      <FactsGrid
        facts={[
          { label: 'Customer', value: customerName },
          { label: 'Due on', value: occurrenceDate },
        ]}
      />
      <BodyText>{reason}</BodyText>
      <EmailButton href={profileUrl} color={tokens.copper}>
        Open the recurring invoice
      </EmailButton>
      <FallbackLink href={profileUrl} />
      <Note>
        When you resume it, the next invoice is made on its next date. To make
        the missed one, choose Run now.
      </Note>
    </SummaryBandLayout>
  );
}

export const renderRecurringInvoiceFailedEmail = (
  props: RecurringInvoiceFailedEmailProps,
) => renderEmail(<RecurringInvoiceFailedEmail {...props} />);
