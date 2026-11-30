import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, Max, Min } from 'class-validator';
import { IsOptional } from '@/common/decorators/Validators';
import { TAX_CATEGORY_KEYS } from '@/modules/SelfAssessment/TaxCategories';

/*
 * The Self Assessment fields an account is created and edited with, declared
 * once for both requests.
 */

/** The account's tax category; null clears it. */
export const TaxCategoryField = () =>
  applyDecorators(
    IsOptional(),
    IsIn(TAX_CATEGORY_KEYS),
    ApiProperty({
      description:
        'The tax category: the SA103F box the account reports in. Sole traders and partnerships only, on income and expense accounts. Null means not categorised.',
      enum: TAX_CATEGORY_KEYS,
      enumName: 'TaxCategory',
      example: 'travel',
      required: false,
      nullable: true,
    }),
  );

/** Whether all the account's costs are disallowable. */
export const DisallowableField = () =>
  applyDecorators(
    IsOptional(),
    IsBoolean(),
    ApiProperty({
      description:
        "Report all the account's costs as disallowable in the self-employment summary. Sole traders and partnerships only, on expense accounts. Changes nothing outside the summary.",
      example: false,
      required: false,
      default: false,
    }),
  );

/** The account's business use percentage. */
export const BusinessUsePercentField = () =>
  applyDecorators(
    IsOptional(),
    IsInt(),
    Min(0),
    Max(100),
    ApiProperty({
      description:
        "The business use percentage, 0 to 100: the share of the account's costs the self-employment summary reports as allowable; the rest is disallowable. Sole traders and partnerships only, on expense accounts. One current value: changing it changes earlier tax years' summaries too.",
      example: 70,
      minimum: 0,
      maximum: 100,
      required: false,
      default: 100,
    }),
  );
