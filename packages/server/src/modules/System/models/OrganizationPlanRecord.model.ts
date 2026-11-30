import { BaseModel } from '@/models/Model';

/**
 * The plan an organisation is on, as the external billing service last set
 * it. The core stores and reads it; deciding what goes in it is the billing
 * service's business.
 */
export class OrganizationPlanRecord extends BaseModel {
  public id!: number;
  public tenantId!: number;

  /** The billing service's own identifier for the plan. Opaque here. */
  public planCode!: string;

  /** Features the plan unlocks, e.g. `desktop`. */
  public features?: string[] | null;

  /** Named numeric limits, in lower snake_case. A missing name is unlimited. */
  public limits?: Record<string, number> | null;

  /** Roles, by id or slug, whose members don't count towards `members`. */
  public uncountedRoles?: Array<number | string> | null;

  public createdAt?: Date;
  public updatedAt?: Date;

  static tableName = 'organization_plan_records';

  get timestamps() {
    return ['createdAt', 'updatedAt'];
  }

  static get jsonAttributes() {
    return ['features', 'limits', 'uncountedRoles'];
  }
}
