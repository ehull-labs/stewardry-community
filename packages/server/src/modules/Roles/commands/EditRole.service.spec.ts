import { EditRoleService } from './EditRole.service';

jest.mock('../utils', () => ({ validateInvalidPermissions: jest.fn() }));

const make = (role: { id: number; predefined: boolean }, editable = true) => {
  const upsertGraph = jest.fn(async (graph) => graph);
  const roleModel = () => ({
    query: () => ({
      findById: () => ({ throwIfNotFound: async () => role }),
      upsertGraph,
    }),
  });
  const planLimits = {
    assertRoleEditable: jest.fn(async () => {
      if (!editable) throw new Error('ROLE_NOT_EDITABLE_ON_PLAN');
    }),
  };
  const service = new EditRoleService(
    { withTransaction: (work: any) => work({}) } as any,
    { emitAsync: jest.fn() } as any,
    planLimits as any,
    roleModel as any,
  );
  return { service, upsertGraph, planLimits };
};

const DTO = { roleName: 'Clerk', roleDescription: '', permissions: [] } as any;

describe('EditRoleService', () => {
  it('edits an ordinary role', async () => {
    const { service, upsertGraph } = make({ id: 3, predefined: false });
    await service.editRole(3, DTO);
    expect(upsertGraph).toHaveBeenCalled();
  });

  it('edits a predefined role too, such as staff', async () => {
    const { service, upsertGraph } = make({ id: 2, predefined: true });
    await service.editRole(2, DTO);
    expect(upsertGraph).toHaveBeenCalled();
  });

  it("refuses a role the plan doesn't count", async () => {
    const { service, upsertGraph } = make({ id: 4, predefined: false }, false);
    await expect(service.editRole(4, DTO)).rejects.toThrow(
      'ROLE_NOT_EDITABLE_ON_PLAN',
    );
    expect(upsertGraph).not.toHaveBeenCalled();
  });
});
