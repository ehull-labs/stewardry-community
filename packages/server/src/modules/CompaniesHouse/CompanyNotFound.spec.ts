import {
  BadGatewayException,
  HttpException,
  HttpStatus,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  CompaniesHouseAuthError,
  CompaniesHouseError,
  CompaniesHouseRateLimitError,
  CompanyNotFoundError,
} from './CompaniesHouseClient';
import { VerifyCompanyProfileService } from './commands/VerifyCompanyProfile.service';

/**
 * That a failed lookup says what happened.
 *
 * The client always had good messages and threw them as bare `Error`s, which
 * carry no status, so Nest's default handler replaced every one of them with
 * "Internal server error". A mistyped company number and the register being
 * down were indistinguishable, and neither told the person anything.
 */
describe('when the register cannot answer', () => {
  const serviceThrowing = (error: unknown) => {
    const service = new VerifyCompanyProfileService(
      { getTenant: async () => ({ id: 1 }) } as any,
      { get: () => 'test-key' } as any,
      {} as any,
      { emitAsync: jest.fn() } as any,
    );
    // Replace the client at the seam the service builds it from.
    (service as any).client = () => ({
      getCompanyProfile: async () => {
        throw error;
      },
    });

    return service;
  };

  it('answers 404 for a company number with no record', async () => {
    const service = serviceThrowing(
      new CompanyNotFoundError(
        'Companies House has no record of 00000000.',
        404,
      ),
    );

    await expect(service.execute('00000000')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('names the number back, so the person can see what was looked up', async () => {
    const service = serviceThrowing(new CompanyNotFoundError('nope', 404));

    await expect(service.execute('1376 6118')).rejects.toThrow(/13766118/);
  });

  it('does not blame the caller for our exhausted rate limit', async () => {
    const service = serviceThrowing(
      new CompaniesHouseRateLimitError('slow down', 429),
    );

    const thrown = await service.execute('13766118').catch((e) => e);

    /*
     * Both the client's error and the mapped one carry `status: 429`, so
     * asserting on the number alone passes whether or not the mapping ran —
     * which it did, until this was tightened. The type is the real claim: an
     * HttpException is what Nest turns into a response.
     */
    expect(thrown).toBeInstanceOf(HttpException);
    expect(thrown.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
  });

  it('does not blame the caller for our rejected key', async () => {
    const service = serviceThrowing(
      new CompaniesHouseAuthError('bad key', 401),
    );

    // Our credential is wrong. Telling them to check the company number would
    // send them looking in a place where there is nothing to find.
    await expect(service.execute('13766118')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('reports an unreachable register as an upstream failure', async () => {
    const service = serviceThrowing(new CompaniesHouseError('socket hang up'));

    await expect(service.execute('13766118')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('never answers 500 for anything the register told us', async () => {
    // The regression itself: every one of these used to reach Nest without a
    // status and come back as "Internal server error".
    for (const error of [
      new CompanyNotFoundError('x', 404),
      new CompaniesHouseRateLimitError('x', 429),
      new CompaniesHouseAuthError('x', 401),
      new CompaniesHouseError('x', 500),
    ]) {
      const thrown = await serviceThrowing(error)
        .execute('13766118')
        .catch((e) => e);

      expect(thrown.getStatus?.()).toBeDefined();
      expect(thrown.getStatus()).not.toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    }
  });

  it("lets an error that is not the register's own travel untouched", async () => {
    const programmerError = new TypeError(
      'cannot read properties of undefined',
    );
    const service = serviceThrowing(programmerError);

    // Swallowing this into a 502 would disguise a bug in our own code as the
    // register having a bad day.
    await expect(service.execute('13766118')).rejects.toBe(programmerError);
  });
});
