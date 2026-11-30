import * as momentTz from 'moment-timezone';
import { applyDecorators } from '@nestjs/common';
import {
  IsBoolean,
  IsHexColor,
  IsIn,
  IsISO31661Alpha2,
  IsISO4217CurrencyCode,
  IsOptional,
  IsString,
  Matches,
  IsEmail,
  MaxLength,
  ValidateBy,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { MONTHS } from '../Organization/constants';
import { ACCEPTED_LOCALES, DATE_FORMATS } from '../Organization.constants';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  GB_VAT_NUMBER_PATTERN,
  normaliseVatNumber,
  VAT_QUARTER_PATTERNS,
  VAT_SCHEMES,
} from '../VatRegistration';
import { isFinancialYearStart } from '../FinancialYearStart';
import {
  BUSINESS_TYPES,
  BusinessType,
  hasBusinessType,
  normaliseOptionalText,
  normaliseUtr,
  UTR_PATTERN,
} from '../BusinessType';

/*
 * VAT registration. Optional, and null clears a value. The number is
 * normalised (spaces dropped, uppercased) before it is checked against the GB
 * format, so it is stored the one way.
 */
const VatNumberField = () =>
  applyDecorators(
    Transform(({ value }) => normaliseVatNumber(value)),
    IsOptional(),
    IsString(),
    Matches(GB_VAT_NUMBER_PATTERN, {
      message: 'vatNumber must be a GB VAT registration number',
    }),
    ApiPropertyOptional({
      description: 'VAT registration number (GB format)',
      example: 'GB123456789',
      nullable: true,
    }),
  );

const VatSchemeField = () =>
  applyDecorators(
    Transform(({ value }) => (value === '' ? null : value)),
    IsOptional(),
    IsIn(VAT_SCHEMES),
    ApiPropertyOptional({
      description: 'VAT accounting scheme',
      enum: VAT_SCHEMES,
      nullable: true,
    }),
  );

const VatQuarterPatternField = () =>
  applyDecorators(
    Transform(({ value }) => (value === '' ? null : value)),
    IsOptional(),
    IsIn(VAT_QUARTER_PATTERNS),
    ApiPropertyOptional({
      description: 'The months the VAT quarters end in, or monthly returns',
      enum: VAT_QUARTER_PATTERNS,
      nullable: true,
    }),
  );

/*
 * VAT registered, as its own yes or no: a business can be registered before
 * HMRC has issued its VAT number, so the number stays optional either way.
 */
const VatRegisteredField = (description: string) =>
  applyDecorators(
    IsOptional(),
    IsBoolean({ message: 'vatRegistered must be true or false' }),
    ApiPropertyOptional({ description, example: true }),
  );

/*
 * Unique Taxpayer Reference. Optional, and null clears it. Spaces are dropped
 * before it is checked, so "12345 67890" is stored as "1234567890".
 */
const UtrField = () =>
  applyDecorators(
    Transform(({ value }) => normaliseUtr(value)),
    IsOptional(),
    IsString(),
    Matches(UTR_PATTERN, {
      message: 'utr must be a 10-digit Unique Taxpayer Reference',
    }),
    ApiPropertyOptional({
      description: 'Unique Taxpayer Reference, 10 digits (UK organisations)',
      example: '1234567890',
      nullable: true,
    }),
  );

/*
 * The UTR on update. Spaces are dropped as on build, but the 10-digit check
 * is the update's to make against the stored UTR: an organisation that saved
 * one before UTRs were checked can send it back unchanged with every save of
 * its details, and only a changed UTR must be 10 digits.
 */
const UpdateUtrField = () =>
  applyDecorators(
    Transform(({ value }) => normaliseUtr(value)),
    IsOptional(),
    IsString(),
    ApiPropertyOptional({
      description:
        'Unique Taxpayer Reference, 10 digits (UK organisations). A UTR ' +
        'equal to the stored one is accepted as it is.',
      example: '1234567890',
      nullable: true,
    }),
  );

const TradingNameField = () =>
  applyDecorators(
    Transform(({ value }) => normaliseOptionalText(value)),
    IsOptional(),
    IsString(),
    MaxLength(255),
    ApiPropertyOptional({
      description:
        'The name the business trades under instead of its legal name, if any',
      example: 'Smith Plumbing',
      nullable: true,
    }),
  );

const businessTypeApiProperty = (description: string) =>
  ApiPropertyOptional({
    description,
    enum: BUSINESS_TYPES,
    nullable: true,
  });

/*
 * On build, a GB organisation must say what type of business it is, and an
 * organisation anywhere else must not.
 */
const BuildBusinessTypeField = () =>
  applyDecorators(
    Transform(({ value }) => (value === '' ? null : value)),
    ValidateBy({
      name: 'businessTypeForLocation',
      validator: {
        validate: (value, args) =>
          hasBusinessType((args.object as BuildOrganizationDto).location)
            ? BUSINESS_TYPES.includes(value)
            : value === null || value === undefined,
        defaultMessage: (args) =>
          hasBusinessType((args.object as BuildOrganizationDto).location)
            ? `businessType must be one of: ${BUSINESS_TYPES.join(', ')}`
            : 'businessType is only for organisations in Great Britain (GB)',
      },
    }),
    businessTypeApiProperty(
      'Legal form of the business. Required when the location is GB, and rejected otherwise.',
    ),
  );

const UpdateBusinessTypeField = () =>
  applyDecorators(
    Transform(({ value }) => (value === '' ? null : value)),
    IsOptional(),
    IsIn(BUSINESS_TYPES),
    businessTypeApiProperty(
      'Legal form of the business (GB organisations only). Changing it does not change existing accounts.',
    ),
  );

/*
 * The day of the `fiscalYear` month a financial year starts on, 1 to 31. With
 * the month in the same request, the month must have the day; on update a
 * request that sends only one of them is checked against the stored other.
 */
const FiscalYearStartDayField = (description: string) =>
  applyDecorators(
    IsOptional(),
    ValidateBy({
      name: 'fiscalYearStartDay',
      validator: {
        validate: (value, args) => {
          const { fiscalYear } = args.object as { fiscalYear?: string };
          return Number.isInteger(value) && fiscalYear
            ? isFinancialYearStart(fiscalYear, value)
            : Number.isInteger(value) && value >= 1 && value <= 31;
        },
        defaultMessage: () =>
          'fiscalYearStartDay must be a day the fiscalYear month has (1 to 31; February to 28)',
      },
    }),
    ApiPropertyOptional({
      description,
      example: 6,
      minimum: 1,
      maximum: 31,
    }),
  );

export class OrganizationAddressDto {
  @IsOptional()
  @IsString()
  @ApiPropertyOptional({ example: '123 Main St' })
  address1?: string;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional({ example: 'Suite 100' })
  address2?: string;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional({ example: '10001' })
  postalCode?: string;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional({ example: 'New York' })
  city?: string;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional({ example: 'NY' })
  stateProvince?: string;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional({ example: '+1-555-123-4567' })
  phone?: string;
}

export class BuildOrganizationDto {
  @IsString()
  @ApiProperty({
    description: 'Organization name',
    example: 'Acme Inc.',
  })
  name: string;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional({
    description: 'Industry of the organization',
    example: 'Technology',
  })
  industry?: string;

  @IsISO31661Alpha2()
  @ApiProperty({
    description: 'Country location in ISO 3166-1 alpha-2 format',
    example: 'US',
  })
  location: string;

  @IsISO4217CurrencyCode()
  @ApiProperty({
    description: 'Base currency in ISO 4217 format',
    example: 'USD',
  })
  baseCurrency: string;

  @IsIn(momentTz.tz.names())
  @ApiProperty({
    description: 'Timezone of the organization',
    example: 'America/New_York',
  })
  timezone: string;

  @IsOptional()
  @IsIn(MONTHS)
  @ApiPropertyOptional({
    description:
      'Starting month of the financial year. Optional only when the business type gives a default: 6 April for a sole trader or partnership, the day after the Companies House accounting reference date for a verified limited company or LLP.',
    example: 'april',
  })
  fiscalYear?: string;

  @FiscalYearStartDayField(
    'Day of the fiscalYear month the financial year starts on. Defaults to the business type default when fiscalYear is left out, otherwise to 1.',
  )
  fiscalYearStartDay?: number;

  @IsIn(ACCEPTED_LOCALES)
  @ApiProperty({
    description: 'Language/locale of the organization',
    example: 'en-US',
  })
  language: string;

  @IsOptional()
  @IsIn(DATE_FORMATS)
  @ApiPropertyOptional({
    description: 'Date format used by the organization',
    example: 'MM/DD/YYYY',
  })
  dateFormat?: string;

  @BuildBusinessTypeField()
  businessType?: BusinessType | null;

  @TradingNameField()
  tradingName?: string | null;

  /*
   * UK company identifiers. Optional everywhere: the webapp only asks for them
   * when the organisation's location is GB, and organisations created before
   * these existed have neither.
   */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  @ApiPropertyOptional({
    description: 'Companies House registration number (UK organisations)',
    example: '13766118',
  })
  companyNumber?: string;

  @UtrField()
  utr?: string | null;

  @VatRegisteredField(
    'Whether the business is VAT registered. Defaults to whether a VAT number is given.',
  )
  vatRegistered?: boolean;

  @VatNumberField()
  vatNumber?: string | null;

  @VatSchemeField()
  vatScheme?: string | null;

  @VatQuarterPatternField()
  vatQuarterPattern?: string | null;
}

export class UpdateOrganizationDto {
  @IsOptional()
  @IsString()
  @ApiPropertyOptional({
    description: 'Organization name',
    example: 'Acme Inc.',
  })
  name?: string;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional({
    description: 'Industry of the organization',
    example: 'Technology',
  })
  industry?: string;

  @IsOptional()
  @IsISO31661Alpha2()
  @ApiPropertyOptional({
    description: 'Country location in ISO 3166-1 alpha-2 format',
    example: 'US',
  })
  location?: string;

  @IsOptional()
  @IsISO4217CurrencyCode()
  @ApiPropertyOptional({
    description: 'Base currency in ISO 4217 format',
    example: 'USD',
  })
  baseCurrency?: string;

  @IsOptional()
  @IsIn(momentTz.tz.names())
  @ApiPropertyOptional({
    description: 'Timezone of the organization',
    example: 'America/New_York',
  })
  timezone?: string;

  @IsOptional()
  @IsIn(MONTHS)
  @ApiPropertyOptional({
    description: 'Starting month of fiscal year',
    example: 'January',
  })
  fiscalYear?: string;

  @FiscalYearStartDayField(
    'Day of the fiscalYear month the financial year starts on, 1 to 31',
  )
  fiscalYearStartDay?: number;

  @IsOptional()
  @IsIn(ACCEPTED_LOCALES)
  @ApiPropertyOptional({
    description: 'Language/locale of the organization',
    example: 'en-US',
  })
  language?: string;

  @IsOptional()
  @IsIn(DATE_FORMATS)
  @ApiPropertyOptional({
    description: 'Date format used by the organization',
    example: 'MM/DD/YYYY',
  })
  dateFormat?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => OrganizationAddressDto)
  @ApiPropertyOptional({
    description: 'Organization address details',
    type: () => OrganizationAddressDto,
  })
  address?: OrganizationAddressDto;

  @IsOptional()
  @IsHexColor()
  @ApiPropertyOptional({
    description: 'Primary brand color in hex format',
    example: '#4285F4',
  })
  primaryColor?: string;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional({
    description: 'Logo file key reference',
    example: 'organizations/acme-logo-123456.png',
  })
  logoKey?: string;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional({
    description: 'Organization tax identification number',
    example: '12-3456789',
  })
  taxNumber?: string;

  @UpdateBusinessTypeField()
  businessType?: BusinessType | null;

  @TradingNameField()
  tradingName?: string | null;

  /*
   * UK company identifiers. Optional everywhere: the webapp only asks for them
   * when the organisation's location is GB, and organisations created before
   * these existed have neither.
   */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  @ApiPropertyOptional({
    description: 'Companies House registration number (UK organisations)',
    example: '13766118',
  })
  companyNumber?: string;

  @UpdateUtrField()
  utr?: string | null;

  /*
   * Where client replies to business emails go (ADR 0001). Null clears it,
   * and replies then go to whoever sent the email.
   */
  @IsOptional()
  @IsEmail({}, { message: 'reply_to_email must be a valid email address' })
  @MaxLength(255)
  @ApiPropertyOptional({
    description:
      'Where client replies to business emails go; empty sends them to the user who sent the email',
    example: 'accounts@acme.example',
    nullable: true,
  })
  replyToEmail?: string | null;

  @VatRegisteredField(
    'Whether the business is VAT registered, with or without a VAT number',
  )
  vatRegistered?: boolean;

  @VatNumberField()
  vatNumber?: string | null;

  @VatSchemeField()
  vatScheme?: string | null;

  @VatQuarterPatternField()
  vatQuarterPattern?: string | null;
}
