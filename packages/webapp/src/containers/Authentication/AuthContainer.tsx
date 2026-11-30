import { ReactNode } from 'react';
import styled from 'styled-components';
import { StewardryLogo } from '@/components/Stewardry';

interface AuthContainerProps {
  children: ReactNode;
}

export function AuthContainer({ children }: AuthContainerProps) {
  return (
    <AuthPage>
      <AuthInsider>
        <AuthLogo>
          <StewardryLogo size={38} />
        </AuthLogo>

        {children}
      </AuthInsider>
    </AuthPage>
  );
}

const AuthPage = styled.div``;
const AuthInsider = styled.div`
  width: min(384px, calc(100vw - 32px));
  margin: 0 auto;
  margin-bottom: 40px;
  padding-top: clamp(40px, 10vh, 80px);
  min-width: 0;
`;

const AuthLogo = styled.div`
  text-align: center;
  margin-bottom: 40px;
`;
