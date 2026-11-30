import { BaseModel } from '@/models/Model';

/**
 * A company as the Companies House register describes it, plus whatever a
 * person has since typed over it.
 *
 * The verified values and the overrides are deliberately separate columns.
 * `verifiedValues` is what the register said; `overrides` is what somebody
 * decided instead. `effective` merges them for callers that just want the
 * answer, without any of them having to know the merge rule or getting it
 * subtly different from each other.
 */
export class OrganizationCompanyProfile extends BaseModel {
  public id!: number;
  public tenantId!: number;

  public companyNumber!: string;
  public companyName?: string;
  public companyStatus?: string;
  public companyType?: string;
  public incorporationDate?: string;
  public registeredOffice?: string;
  public sicCodes?: string[];

  public accountingReferenceDay?: number;
  public accountingReferenceMonth?: number;

  public lastAccountsMadeUpTo?: string;
  /** Null until the register has been asked since this column was added. */
  public lastAccountsType?: string | null;
  public nextAccountsPeriodStart?: string;
  public nextAccountsPeriodEnd?: string;
  public nextAccountsDue?: string;

  public source!: string;
  public fetchedAt?: Date;
  public rawProfile?: Record<string, any>;
  public overrides?: Record<string, any>;

  static tableName = 'organization_company_profiles';

  static get jsonSchema() {
    return {
      type: 'object',
      required: ['tenantId', 'companyNumber'],
      properties: {
        tenantId: { type: 'integer' },
        companyNumber: { type: 'string', maxLength: 20 },
        companyName: { type: ['string', 'null'], maxLength: 255 },
        companyStatus: { type: ['string', 'null'], maxLength: 60 },
        companyType: { type: ['string', 'null'], maxLength: 60 },
        registeredOffice: { type: ['string', 'null'] },
        lastAccountsType: { type: ['string', 'null'], maxLength: 60 },
        source: { type: 'string', maxLength: 30 },
      },
    };
  }

  /** Columns holding JSON, so Objection parses rather than hands back a string. */
  static get jsonAttributes() {
    return ['sicCodes', 'rawProfile', 'overrides'];
  }

  static get virtualAttributes() {
    return ['effective', 'overriddenFields'];
  }

  /** The register's own values, untouched by anything a person typed. */
  public get verifiedValues(): Record<string, any> {
    return {
      companyNumber: this.companyNumber,
      companyName: this.companyName ?? null,
      companyStatus: this.companyStatus ?? null,
      companyType: this.companyType ?? null,
      incorporationDate: this.incorporationDate ?? null,
      registeredOffice: this.registeredOffice ?? null,
      sicCodes: this.sicCodes ?? [],
      accountingReferenceDay: this.accountingReferenceDay ?? null,
      accountingReferenceMonth: this.accountingReferenceMonth ?? null,
      lastAccountsMadeUpTo: this.lastAccountsMadeUpTo ?? null,
      lastAccountsType: this.lastAccountsType ?? null,
      nextAccountsPeriodStart: this.nextAccountsPeriodStart ?? null,
      nextAccountsPeriodEnd: this.nextAccountsPeriodEnd ?? null,
      nextAccountsDue: this.nextAccountsDue ?? null,
    };
  }

  /** Which fields a person has typed over. */
  public get overriddenFields(): string[] {
    return Object.keys(this.overrides ?? {});
  }

  /**
   * What a consumer should actually use: verified values, with overrides
   * applied on top. One merge, defined once, so no two callers disagree.
   */
  public get effective(): Record<string, any> {
    return { ...this.verifiedValues, ...(this.overrides ?? {}) };
  }
}
