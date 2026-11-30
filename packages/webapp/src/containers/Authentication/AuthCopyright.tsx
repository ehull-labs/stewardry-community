import styled from 'styled-components';

export function AuthCopyright() {
  return <FooterWordmark aria-label="Stewardry">Stewardry</FooterWordmark>;
}

const FooterWordmark = styled.span`
  display: inline-block;
  font-family: Georgia, 'Times New Roman', serif;
  font-size: 22px;
  line-height: 1;
  letter-spacing: 0;
  color: var(--color-stewardry-muted);

  .bp4-dark & {
    color: rgba(255, 255, 255, 0.6);
  }

  &::after {
    content: '.';
    color: #8c2f39;
  }
`;
