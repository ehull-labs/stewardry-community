import {
  AccountFooter,
  BandBrand,
  BandHeadline,
  BodyText,
  EmailButton,
  FallbackLink,
  Note,
  SummaryBandLayout,
  renderEmail,
} from './layout/SummaryBand';
import { STEWARDRY_LOGO_CID, tokens } from './layout/tokens';

export interface SignupConfirmationEmailProps {
  /** Shown in the greeting; omitted when unknown. */
  name?: string;
  verifyUrl: string;
}

export function SignupConfirmationEmail({
  name,
  verifyUrl,
}: SignupConfirmationEmailProps) {
  return (
    <SummaryBandLayout
      preview="Confirm your email to finish setting up Stewardry"
      bandColor={tokens.petrol}
      band={
        <>
          <BandBrand
            name="Stewardry"
            logoSrc={`cid:${STEWARDRY_LOGO_CID}`}
            logoWidth={188}
            logoHeight={36}
          />
          <BandHeadline headline="One step left: confirm your email" />
        </>
      }
      footer={
        <AccountFooter reason="You're receiving this because this address was used to sign up at app.stewardry.co.uk." />
      }
    >
      <BodyText>{name ? `Hi ${name},` : 'Hi,'}</BodyText>
      <BodyText>
        Thanks for signing up. Confirm this is your email address and your
        Stewardry account is ready to use.
      </BodyText>
      <EmailButton href={verifyUrl} color={tokens.copper}>
        Confirm email address
      </EmailButton>
      <FallbackLink href={verifyUrl} />
      <Note>Didn't sign up? Ignore this email and nothing will happen.</Note>
    </SummaryBandLayout>
  );
}

export const renderSignupConfirmationEmail = (
  props: SignupConfirmationEmailProps,
) => renderEmail(<SignupConfirmationEmail {...props} />);
