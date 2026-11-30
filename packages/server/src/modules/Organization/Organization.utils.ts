import { defaultTo } from 'lodash';
import { BuildOrganizationDto } from './dtos/Organization.dto';
import { financialYearStartForBuild } from './FinancialYearStart';
import { ServiceError } from '@/modules/Items/ServiceError';
import { ERRORS } from './Organization/constants';

/**
 * Transformes build DTO object, filling the financial year start from the
 * business type when the build does not choose one.
 * @param {BuildOrganizationDto} buildDTO
 * @param {object} companyProfile - The organisation's verified Companies
 *   House profile, if it has one.
 * @returns {BuildOrganizationDto}
 */
export const transformBuildDto = (
  buildDTO: BuildOrganizationDto,
  companyProfile?: {
    accountingReferenceDay?: number | null;
    accountingReferenceMonth?: number | null;
  } | null,
): BuildOrganizationDto => {
  const financialYearStart = financialYearStartForBuild(
    buildDTO,
    companyProfile,
  );
  if (!financialYearStart) {
    throw new ServiceError(
      ERRORS.FISCAL_YEAR_REQUIRED,
      'fiscalYear is required: choose the month the financial year starts in',
    );
  }
  return {
    ...buildDTO,
    ...financialYearStart,
    dateFormat: defaultTo(buildDTO.dateFormat, 'DD MMM YYYY'),
    // A business that gives a VAT number is VAT registered unless it says not.
    vatRegistered: defaultTo(buildDTO.vatRegistered, !!buildDTO.vatNumber),
  };
};
