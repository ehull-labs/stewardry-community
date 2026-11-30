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

export interface PasswordResetEmailProps {
  /** Shown in the greeting; omitted when unknown. */
  name?: string;
  resetUrl: string;
}

export function PasswordResetEmail({ name, resetUrl }: PasswordResetEmailProps) {
  return (
    <SummaryBandLayout
      preview="Reset your Stewardry password"
      bandColor={tokens.petrol}
      band={
        <>
          <BandBrand
            name="Stewardry"
            logoSrc={`cid:${STEWARDRY_LOGO_CID}`}
            logoWidth={188}
            logoHeight={36}
          />
          <BandHeadline headline="Reset your password" />
        </>
      }
      footer={
        <AccountFooter reason="You're receiving this because a password reset was requested for your Stewardry account." />
      }
    >
      <BodyText>{name ? `Hi ${name},` : 'Hi,'}</BodyText>
      <BodyText>
        We received a request to reset the password for your Stewardry
        account. Choose a new password with the button below.
      </BodyText>
      <EmailButton href={resetUrl} color={tokens.copper}>
        Reset password
      </EmailButton>
      <FallbackLink href={resetUrl} />
      <Note>
        Didn't ask to reset your password? Ignore this email. Nothing changes
        unless you use the link.
      </Note>
    </SummaryBandLayout>
  );
}

export const renderPasswordResetEmail = (props: PasswordResetEmailProps) =>
  renderEmail(<PasswordResetEmail {...props} />);
