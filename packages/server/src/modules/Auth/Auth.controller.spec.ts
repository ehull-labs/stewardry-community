import { UnauthorizedException } from '@nestjs/common';
import { AuthController } from './Auth.controller';
import { ERRORS } from './Auth.constants';

/**
 * The login page only shows the authenticator field once signin answers
 * TOTP_REQUIRED, so the codes below are what decides whether a user with
 * two-step verification is ever asked for their second factor.
 */
describe('AuthController.signin second factor', () => {
  const user = { id: 7, email: 'owner@example.com' } as any;
  const tenant = { id: 3, organizationId: 'org-1' };

  const controllerWith = (totpEnabled: boolean, codeValid = false) => {
    const authSignin = {
      resolveSigninTenant: jest.fn().mockResolvedValue(tenant),
      prepareSigninTenant: jest.fn().mockResolvedValue(undefined),
      signToken: jest.fn().mockReturnValue('signed-token'),
    };
    const authSecurity = {
      status: jest.fn().mockResolvedValue({ totpEnabled }),
      verifyTotpOrRecovery: jest.fn().mockResolvedValue(codeValid),
    };
    return new AuthController(
      {} as any,
      authSignin as any,
      authSecurity as any,
    );
  };

  const signin = (controller: AuthController, totpCode?: string) =>
    controller.signin({ user } as any, {
      email: user.email,
      password: 'correct-password',
      totpCode,
    });

  const rejectionOf = async (promise: Promise<unknown>) => {
    try {
      await promise;
    } catch (error) {
      return error as UnauthorizedException;
    }
    throw new Error('signin did not reject');
  };

  it('signs in without a code when two-step verification is off', async () => {
    await expect(signin(controllerWith(false))).resolves.toMatchObject({
      accessToken: 'signed-token',
      organizationId: 'org-1',
    });
  });

  it('answers TOTP_REQUIRED when the account has a code set up and none was sent', async () => {
    const error = await rejectionOf(signin(controllerWith(true)));

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect(error.getResponse()).toMatchObject({
      code: ERRORS.TOTP_REQUIRED,
    });
  });

  it('answers TOTP_INVALID when the code sent is wrong', async () => {
    const error = await rejectionOf(signin(controllerWith(true), '000000'));

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect(error.getResponse()).toMatchObject({ code: ERRORS.TOTP_INVALID });
  });

  it('signs in when the code checks out', async () => {
    await expect(
      signin(controllerWith(true, true), '123456'),
    ).resolves.toMatchObject({ accessToken: 'signed-token' });
  });
});
