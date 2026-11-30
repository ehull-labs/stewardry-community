import { events } from '@/common/events/events';
import { VerifyCompanyProfileService } from './VerifyCompanyProfile.service';

describe('VerifyCompanyProfileService events', () => {
  it('announces the change once the register record is saved', async () => {
    const insert = jest.fn(async () => ({}));
    const profileModel = {
      query: () => ({ findOne: async () => undefined, insert }),
    } as any;
    const emitAsync = jest.fn(async () => []);
    const service = new VerifyCompanyProfileService(
      {
        getTenant: async () => ({ id: 1, organizationId: 'org-1' }),
      } as any,
      { get: () => 'test-key' } as any,
      profileModel,
      { emitAsync } as any,
    );
    (service as any).client = () => ({
      getCompanyProfile: async () => ({
        companyNumber: '00000001',
        accounts: {},
      }),
    });

    await service.execute('1');

    expect(insert).toHaveBeenCalledTimes(1);
    expect(emitAsync).toHaveBeenCalledWith(events.companyProfile.changed, {
      tenantId: 1,
      organizationId: 'org-1',
      source: 'register',
    });
  });
});
