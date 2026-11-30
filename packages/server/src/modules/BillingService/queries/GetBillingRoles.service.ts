import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { Role } from '@/modules/Roles/models/Role.model';

/** The current organisation's roles, as the billing service sees them. */
@Injectable()
export class GetBillingRolesService {
  constructor(
    @Inject(Role.name)
    private readonly roleModel: TenantModelProxy<typeof Role>,
  ) {}

  public async list() {
    const roles = await this.roleModel()
      .query()
      .withGraphFetched('permissions')
      .orderBy('id', 'asc');

    return {
      roles: roles.map((role) => ({
        id: role.id,
        name: role.name,
        slug: role.slug ?? null,
        description: role.description ?? null,
        predefined: !!role.predefined,
        permissions: (role.permissions ?? []).map((permission) => ({
          subject: permission.subject,
          ability: permission.ability,
          value: !!permission.value,
        })),
      })),
    };
  }

  /** @throws {NotFoundException} */
  public async assertExists(roleId: number): Promise<void> {
    const role = await this.roleModel().query().findById(roleId);

    if (!role) {
      throw new NotFoundException('The role was not found.');
    }
  }
}
