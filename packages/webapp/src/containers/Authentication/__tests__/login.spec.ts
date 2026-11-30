// @ts-nocheck
import {
  LOGIN_ERRORS,
  LoginSchema,
  LoginTotpSchema,
  transformLoginErrorsToToasts,
} from '../utils';

const credentials = { crediential: 'owner@example.com', password: 'secret' };

describe('login two-step verification', () => {
  it('does not ask for an authenticator code before the server does', async () => {
    await expect(LoginSchema.isValid(credentials)).resolves.toBe(true);
  });

  it('requires a code once the server has asked for one', async () => {
    await expect(
      LoginTotpSchema.isValid({ ...credentials, totpCode: '   ' }),
    ).resolves.toBe(false);
    await expect(
      LoginTotpSchema.isValid({ ...credentials, totpCode: 'A1B2C-3D4E5' }),
    ).resolves.toBe(true);
  });

  it('shows the code field rather than an error toast when a code is required', () => {
    expect(
      transformLoginErrorsToToasts({ code: LOGIN_ERRORS.TOTP_REQUIRED }),
    ).toEqual([]);
  });

  it('tells the user when the code they entered was wrong', () => {
    const [toast] = transformLoginErrorsToToasts({
      code: LOGIN_ERRORS.TOTP_INVALID,
    });
    expect(toast.message).toContain("That code didn't work");
  });
});
