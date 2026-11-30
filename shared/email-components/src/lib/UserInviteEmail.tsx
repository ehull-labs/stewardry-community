import {
  AccountFooter,
  BandBrand,
  BandHeadline,
  BodyText,
  EmailButton,
  FallbackLink,
  SummaryBandLayout,
  renderEmail,
} from './layout/SummaryBand';
import { STEWARDRY_LOGO_CID, tokens } from './layout/tokens';

export interface UserInviteEmailProps {
  inviterName: string;
  inviterEmail?: string;
  organizationName: string;
  acceptUrl: string;
}

export function UserInviteEmail({
  inviterName,
  inviterEmail,
  organizationName,
  acceptUrl,
}: UserInviteEmailProps) {
  return (
    <SummaryBandLayout
      preview={`${inviterName} has invited you to join ${organizationName} on Stewardry`}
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
            headline={`Join ${organizationName} on Stewardry`}
            subline={`Invited by ${inviterName}`}
          />
        </>
      }
      footer={
        <AccountFooter
          reason={`You're receiving this because ${inviterName} invited this address to join ${organizationName} on Stewardry.`}
        />
      }
    >
      <BodyText>Hi,</BodyText>
      <BodyText>
        {inviterName}
        {inviterEmail ? ` (${inviterEmail})` : ''} has invited you to join{' '}
        {organizationName} on Stewardry, where they keep their books. Accept
        the invitation to set up your login.
      </BodyText>
      <EmailButton href={acceptUrl} color={tokens.copper}>
        Accept invitation
      </EmailButton>
      <FallbackLink href={acceptUrl} />
    </SummaryBandLayout>
  );
}

export const renderUserInviteEmail = (props: UserInviteEmailProps) =>
  renderEmail(<UserInviteEmail {...props} />);
