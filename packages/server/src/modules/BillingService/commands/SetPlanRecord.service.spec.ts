import { SetPlanRecordService } from './SetPlanRecord.service';

describe('SetPlanRecordService', () => {
  it('forgets the cached plan and app answers once the record is stored', async () => {
    const planEntitlements = { forget: jest.fn() };
    const appEntitlement = { forgetOrganization: jest.fn() };
    const stored = { tenantId: 7, planCode: 'any' };
    const model = {
      query: () => ({
        findOne: async () => stored,
        patchAndFetchById: async () => stored,
        insert: async () => stored,
      }),
    };
    const service = new SetPlanRecordService(
      { getTenant: async () => ({ id: 7, organizationId: 'org-7' }) } as any,
      planEntitlements as any,
      appEntitlement as any,
      model as any,
    );

    await service.setPlanRecord({
      planCode: 'any',
      features: [],
      limits: {},
    } as any);

    expect(planEntitlements.forget).toHaveBeenCalledWith(7);
    expect(appEntitlement.forgetOrganization).toHaveBeenCalledWith('org-7');
  });
});
