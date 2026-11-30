import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AuthSignupDto } from './dtos/AuthSignup.dto';
import { AuthResetPasswordDto } from './dtos/AuthResetPassword.dto';
import { AuthSigninDto } from './dtos/AuthSignin.dto';
import { InviteUserDto } from '../UsersModule/dtos/InviteUser.dto';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './password.policy';

const passwordErrors = async (cls: any, extra: object, password: string) => {
  const errors = await validate(plainToInstance(cls, { ...extra, password }));
  return errors.filter((e) => e.property === 'password');
};

const settingPaths: Array<[string, any, object]> = [
  [
    'sign-up',
    AuthSignupDto,
    { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.co.uk' },
  ],
  ['password reset', AuthResetPasswordDto, {}],
  ['invitation acceptance', InviteUserDto, { firstName: 'A', lastName: 'B' }],
];

describe.each(settingPaths)('password policy on %s', (_name, cls, extra) => {
  it.each(['', 'x', '123456789'])('rejects %p', async (password) => {
    expect(await passwordErrors(cls, extra, password)).not.toHaveLength(0);
  });

  it(`accepts ${PASSWORD_MIN_LENGTH} characters and a long passphrase`, async () => {
    expect(await passwordErrors(cls, extra, '1234567890')).toHaveLength(0);
    expect(await passwordErrors(cls, extra, 'a'.repeat(100))).toHaveLength(0);
  });

  it(`rejects more than ${PASSWORD_MAX_LENGTH} characters`, async () => {
    expect(
      await passwordErrors(cls, extra, 'a'.repeat(PASSWORD_MAX_LENGTH + 1)),
    ).not.toHaveLength(0);
  });
});

describe('sign-in', () => {
  it('still accepts an older, shorter password', async () => {
    expect(
      await passwordErrors(
        AuthSigninDto,
        { email: 'a@example.co.uk' },
        'short',
      ),
    ).toHaveLength(0);
  });
});
