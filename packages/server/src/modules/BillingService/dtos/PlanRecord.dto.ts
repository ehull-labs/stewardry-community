import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsString,
  MaxLength,
  ValidateBy,
  ValidationOptions,
} from 'class-validator';
import { IsOptional } from '@/common/decorators/Validators';

/** Most names a record may carry, so a bad caller can't store megabytes. */
const MAX_ENTRIES = 100;

/**
 * A plain object of non-negative integers.
 *
 * Keys arrive camelCased (the request pipeline converts every body key) and
 * are stored back in snake_case, so `invoices_per_month` round-trips intact.
 */
export function IsLimits(validationOptions?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'isLimits',
      validator: {
        validate: (value: unknown) =>
          !!value &&
          typeof value === 'object' &&
          !Array.isArray(value) &&
          Object.keys(value).length <= MAX_ENTRIES &&
          Object.entries(value).every(
            ([key, limit]) =>
              /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(key) &&
              Number.isInteger(limit) &&
              (limit as number) >= 0,
          ),
        defaultMessage: () =>
          '$property must map limit names to whole numbers of zero or more.',
      },
    },
    validationOptions,
  );
}

/** An array of role ids (positive integers) or role slugs (strings). */
export function IsRoleRefs(validationOptions?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'isRoleRefs',
      validator: {
        validate: (value: unknown) =>
          Array.isArray(value) &&
          value.length <= MAX_ENTRIES &&
          value.every(
            (ref) =>
              (Number.isInteger(ref) && ref > 0) ||
              (typeof ref === 'string' && ref.length > 0 && ref.length <= 100),
          ),
        defaultMessage: () =>
          '$property must be a list of role ids or role slugs.',
      },
    },
    validationOptions,
  );
}

export class SetPlanRecordDto {
  @ApiProperty({
    description: "The billing service's identifier for the plan. Opaque.",
    example: 'plan-a',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  planCode: string;

  @ApiProperty({
    description: 'Features the plan unlocks.',
    example: ['desktop'],
    type: [String],
  })
  @IsArray()
  @ArrayMaxSize(MAX_ENTRIES)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  features: string[];

  @ApiProperty({
    description:
      'Named limits in snake_case, each a whole number. A name left out is unlimited.',
    example: { invoices_per_month: 20, members: 3 },
    type: 'object',
    additionalProperties: { type: 'integer' },
  })
  @IsLimits()
  limits: Record<string, number>;

  @ApiPropertyOptional({
    description:
      "Roles, by id or slug, whose members don't count towards the `members` limit.",
    example: [3, 'accountant'],
    type: 'array',
    items: { oneOf: [{ type: 'integer' }, { type: 'string' }] },
  })
  @IsOptional()
  @IsRoleRefs()
  uncountedRoles?: Array<number | string>;
}

export class AssignMemberRoleDto {
  @ApiProperty({ description: 'The role to give the member.', example: 3 })
  @IsNumber()
  @IsNotEmpty()
  roleId: number;
}
