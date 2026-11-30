import { UnauthorizedException } from '@nestjs/common';
import { AuthSigninService } from './AuthSignin.service';
import { JWT_AUDIENCE, JWT_ISSUER } from '../Auth.constants';
import { UserNotFoundException } from '../exceptions/UserNotFound.exception';

describe('AuthSigninService session tokens', () => {
  const userId = 42;
  const activeUser = { id: userId, email: 'owner@example.co.uk', active: true };

  const createService = (foundUser: any = activeUser) => {
    const findOne = jest.fn().mockImplementation(() => {
      const result: any = Promise.resolve(foundUser);
      result.throwIfNotFound = () =>
        foundUser ? Promise.resolve(foundUser) : Promise.reject(new Error());
      return result;
    });
    const systemUserModel = { query: jest.fn(() => ({ findOne })) } as any;
    const clsService = { set: jest.fn() } as any;
    const jwtService = { sign: jest.fn().mockReturnValue('signed') } as any;
    const service = new AuthSigninService(
      systemUserModel,
      {} as any,
      {} as any,
      jwtService,
      clsService,
      {} as any,
    );
    return { service, findOne, clsService, jwtService };
  };

  const claims = (sub: string, extra: object = {}) => ({
    sub,
    iss: JWT_ISSUER,
    aud: JWT_AUDIENCE,
    iat: 1,
    exp: 2,
    ...extra,
  });

  it('signs the user id as the subject, with issuer and audience', () => {
    const { service, jwtService } = createService();

    service.signToken(activeUser as any);

    expect(jwtService.sign).toHaveBeenCalledWith(
      { sub: String(userId) },
      { issuer: JWT_ISSUER, audience: JWT_AUDIENCE },
    );
  });

  it('resolves the user by id, never by email', async () => {
    const { service, findOne, clsService } = createService();

    await service.verifyPayload(claims(String(userId)));

    expect(findOne).toHaveBeenCalledWith({ id: userId });
    expect(clsService.set).toHaveBeenCalledWith('userId', userId);
  });

  it('rejects an old email-subject token', async () => {
    const { service, findOne } = createService();

    await expect(
      service.verifyPayload(claims('owner@example.co.uk')),
    ).rejects.toThrow(UnauthorizedException);
    expect(findOne).not.toHaveBeenCalled();
  });

  it('rejects tokens minted for another issuer or audience', async () => {
    const { service, findOne } = createService();

    for (const extra of [
      { iss: 'bigcapital' },
      { aud: 'something-else' },
      { iss: undefined, aud: undefined },
    ]) {
      await expect(
        service.verifyPayload(claims(String(userId), extra)),
      ).rejects.toThrow(UnauthorizedException);
    }
    expect(findOne).not.toHaveBeenCalled();
  });

  it('rejects a token for a user who no longer exists', async () => {
    const { service } = createService(null);

    await expect(service.verifyPayload(claims('999'))).rejects.toThrow(
      UserNotFoundException,
    );
  });
});
