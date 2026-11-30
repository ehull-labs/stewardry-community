import { ForbiddenException } from '@nestjs/common';
import { Ability } from '@casl/ability';
import { ExportController } from './Export.controller';
import { getExportPermissionSubject } from './ExportPermissions';
import { AbilitySubject } from '@/modules/Roles/Roles.types';

describe('ExportController permissions', () => {
  const exportService = { export: jest.fn().mockResolvedValue('a,b\n1,2') };
  const controller = new ExportController(exportService as any);
  const res = { setHeader: jest.fn(), send: jest.fn(), set: jest.fn() } as any;

  const reqFor = (rules: Array<{ action: string; subject: string }>) =>
    ({ ability: new Ability(rules as any) }) as any;

  beforeEach(() => jest.clearAllMocks());

  it('exports a resource the role can view', async () => {
    const req = reqFor([{ action: 'View', subject: AbilitySubject.Customer }]);

    await controller.export(
      { resource: 'customer' } as any,
      res,
      'text/csv',
      req,
    );

    expect(exportService.export).toHaveBeenCalledWith('customer', 'csv');
  });

  it('refuses a resource the role cannot view', async () => {
    const req = reqFor([{ action: 'View', subject: AbilitySubject.Customer }]);

    await expect(
      controller.export(
        { resource: 'sale_invoice' } as any,
        res,
        'text/csv',
        req,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(exportService.export).not.toHaveBeenCalled();
  });

  it('refuses a resource with no permission mapping, even for an admin', async () => {
    const req = reqFor([{ action: 'manage', subject: 'all' }]);

    await expect(
      controller.export(
        { resource: 'system_user' } as any,
        res,
        'text/csv',
        req,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('refuses when no ability was built for the request', async () => {
    await expect(
      controller.export(
        { resource: 'customer' } as any,
        res,
        'text/csv',
        {} as any,
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe('getExportPermissionSubject', () => {
  it.each([
    ['customer', AbilitySubject.Customer],
    ['Customer', AbilitySubject.Customer],
    ['payment_receive', AbilitySubject.PaymentReceive],
    ['bill_payment', AbilitySubject.PaymentMade],
    ['item_category', AbilitySubject.Item],
    ['tax_rate', AbilitySubject.TaxRate],
  ])('maps %p to %p', (resource, subject) => {
    expect(getExportPermissionSubject(resource)).toBe(subject);
  });

  it('maps nothing for an unknown or empty resource', () => {
    expect(getExportPermissionSubject('system_user')).toBeUndefined();
    expect(getExportPermissionSubject('')).toBeUndefined();
  });
});
