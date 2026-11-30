import { BaseModel } from '@/models/Model';
import {
  defaultOrganizationAddressFormat,
  organizationAddressTextFormat,
} from '@/utils/address-text-format';
import { findByIsoCountryCode } from '@bigcapital/utils';
import { nameTradingAs } from '@/modules/Organization/TradingName';
import {
  BUSINESS_TYPES,
  BusinessType,
} from '@/modules/Organization/BusinessType';

export class TenantMetadata extends BaseModel {
  public baseCurrency!: string;
  public name!: string;
  public tenantId!: number;
  public industry!: string;
  public location!: string;
  public language!: string;
  public timezone!: string;
  public dateFormat!: string;
  public fiscalYear!: string;
  /** Day of the `fiscalYear` month the financial year starts on, 1 to 31. */
  public fiscalYearStartDay!: number;
  public primaryColor!: string;
  public logoKey!: string;
  public logoUri!: string;
  public address!: Record<string, any>;

  // taxNumber has been persisted since 2023 without ever being declared here,
  // which is why it type-errors the moment anything reads it off the model.
  public taxNumber?: string;

  // UK company identifiers. Optional: an organisation outside the UK has
  // neither, and every organisation created before they existed has neither.
  public companyNumber?: string;
  public utr?: string;

  // The legal form of a GB business; null until chosen, and always null
  // outside Great Britain. An optional trading name for any business.
  public businessType?: BusinessType | null;
  public tradingName?: string | null;

  // Where client replies to business emails go; empty → the sending user.
  public replyToEmail?: string | null;

  // Whether the business is VAT registered: its own yes or no, since a
  // business can be registered before HMRC has issued its VAT number.
  public vatRegistered!: boolean;

  // VAT registration, for organisations registered for VAT.
  public vatNumber?: string | null;
  public vatScheme?: string | null;
  public vatQuarterPattern?: string | null;

  /**
   * MySQL hands booleans back as 0 or 1.
   * @param {object} json
   * @returns {object}
   */
  $parseDatabaseJson(json: Record<string, any>) {
    const parsed = super.$parseDatabaseJson(json);

    if (parsed.vatRegistered !== undefined && parsed.vatRegistered !== null) {
      parsed.vatRegistered = Boolean(parsed.vatRegistered);
    }
    return parsed;
  }

  /**
   * Json schema.
   */
  static get jsonSchema() {
    return {
      type: 'object',
      required: ['tenantId', 'name', 'baseCurrency'],
      properties: {
        tenantId: { type: 'integer' },
        name: { type: 'string', maxLength: 255 },
        industry: { type: 'string', maxLength: 255 },
        location: { type: 'string', maxLength: 255 },
        baseCurrency: { type: 'string', maxLength: 3 },
        language: { type: 'string', maxLength: 255 },
        timezone: { type: 'string', maxLength: 255 },
        dateFormat: { type: 'string', maxLength: 255 },
        fiscalYear: { type: 'string', maxLength: 255 },
        fiscalYearStartDay: { type: 'integer', minimum: 1, maximum: 31 },
        primaryColor: { type: 'string', maxLength: 7 }, // Assuming hex color code
        logoKey: { type: 'string', maxLength: 255 },
        address: { type: 'object' },
        taxNumber: { type: ['string', 'null'], maxLength: 255 },
        companyNumber: { type: ['string', 'null'], maxLength: 20 },
        utr: { type: ['string', 'null'], maxLength: 20 },
        businessType: {
          type: ['string', 'null'],
          enum: [...BUSINESS_TYPES, null],
        },
        tradingName: { type: ['string', 'null'], maxLength: 255 },
        replyToEmail: { type: ['string', 'null'], maxLength: 255 },
        vatRegistered: { type: 'boolean' },
        vatNumber: { type: ['string', 'null'], maxLength: 20 },
        vatScheme: { type: ['string', 'null'], maxLength: 20 },
        vatQuarterPattern: { type: ['string', 'null'], maxLength: 20 },
      },
    };
  }

  /**
   * Table name.
   */
  static tableName = 'tenants_metadata';

  /**
   * Timestamps columns.
   */
  get timestamps() {
    return [];
  }

  /**
   * Virtual attributes.
   */
  static get virtualAttributes() {
    return ['logoUri'];
  }

  /**
   * The name documents and customer emails print: the legal name, and
   * "trading as" the trading name when there is one.
   * @returns {string}
   */
  public get documentName(): string {
    return nameTradingAs(this.name, this.tradingName);
  }

  /**
   * Retrieves the organization address formatted text.
   * @returns {string}
   */
  public get addressTextFormatted() {
    const addressCountry = findByIsoCountryCode(this.location);

    return organizationAddressTextFormat(defaultOrganizationAddressFormat, {
      organizationName: this.name,
      address1: this.address?.address1,
      address2: this.address?.address2,
      state: this.address?.stateProvince,
      city: this.address?.city,
      postalCode: this.address?.postalCode,
      phone: this.address?.phone,
      country: addressCountry?.name ?? '',
      tradingName: this.tradingName,
      vatNumber: this.vatNumber,
      vatRegistered: !!this.vatRegistered,
    });
  }
}
