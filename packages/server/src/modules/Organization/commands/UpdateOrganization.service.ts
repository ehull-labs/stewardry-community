import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { UpdateOrganizationDto } from '../dtos/Organization.dto';
import { throwIfTenantNotExists } from '../Organization/_utils';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { CommandOrganizationValidators } from './CommandOrganizationValidators.service';
import { TenantRepository } from '@/modules/System/repositories/Tenant.repository';
import { Injectable } from '@nestjs/common';
import { omit } from 'lodash';
import { ICompanyProfileChangedEventPayload } from '@/modules/CompaniesHouse/CompanyProfile.types';
import { ServiceError } from '@/modules/Items/ServiceError';
import { hasBusinessType, normaliseUtr, UTR_PATTERN } from '../BusinessType';
import { ERRORS } from '../Organization/constants';
import {
  DEFAULT_FINANCIAL_YEAR_START_DAY,
  isFinancialYearStart,
} from '../FinancialYearStart';

@Injectable()
export class UpdateOrganizationService {
  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly eventEmitter: EventEmitter2,
    private readonly commandOrganizationValidators: CommandOrganizationValidators,
    private readonly tenantRepository: TenantRepository,
  ) {}

  /**
   * Updates organization information.
   * @param {UpdateOrganizationDto} organizationDTO
   */
  public async execute(organizationDTO: UpdateOrganizationDto): Promise<void> {
    const tenant = await this.tenancyContext.getTenant(true);

    // Throw error if the tenant not exists.
    throwIfTenantNotExists(tenant);

    // Validate organization transactions before mutate base currency.
    if (organizationDTO.baseCurrency) {
      await this.commandOrganizationValidators.validateMutateBaseCurrency(
        tenant,
        organizationDTO.baseCurrency,
        tenant.metadata?.baseCurrency,
      );
    }
    this.validateFinancialYearStart(organizationDTO, tenant.metadata);

    await this.tenantRepository.saveMetadata(
      tenant.id,
      this.withBusinessTypeForLocation(
        this.withUtrChecked(organizationDTO, tenant.metadata?.utr),
        tenant.metadata?.location,
      ),
    );

    // Triggers `onCompanyProfileChanged`.
    await this.eventEmitter.emitAsync(events.companyProfile.changed, {
      tenantId: tenant.id,
      organizationId: tenant.organizationId,
      source: 'organization',
    } as ICompanyProfileChangedEventPayload);

    if (organizationDTO.baseCurrency !== tenant.metadata?.baseCurrency) {
      // Triggers `onOrganizationBaseCurrencyUpdated` event.
      await this.eventEmitter.emitAsync(
        events.organization.baseCurrencyUpdated,
        {
          organizationDTO,
        },
      );
    }
  }

  /**
   * The financial year must start on a day its month has, whichever of the
   * two the update changes: moving a 30 April start to February is refused
   * as surely as asking for 31 April.
   * @param {UpdateOrganizationDto} organizationDTO
   * @param {object} current - The organisation's stored month and day.
   */
  private validateFinancialYearStart(
    organizationDTO: UpdateOrganizationDto,
    current?: { fiscalYear?: string; fiscalYearStartDay?: number },
  ) {
    if (
      organizationDTO.fiscalYear === undefined &&
      organizationDTO.fiscalYearStartDay === undefined
    ) {
      return;
    }
    const month = organizationDTO.fiscalYear ?? current?.fiscalYear;
    const day =
      organizationDTO.fiscalYearStartDay ??
      current?.fiscalYearStartDay ??
      DEFAULT_FINANCIAL_YEAR_START_DAY;

    if (!month || !isFinancialYearStart(month, day)) {
      throw new ServiceError(
        ERRORS.FISCAL_YEAR_START_DAY_INVALID,
        'fiscalYearStartDay must be a day the fiscalYear month has',
      );
    }
  }

  /**
   * A UTR equal to the stored one passes whatever its format, so an
   * organisation that saved one before UTRs were checked can still save its
   * other details; it is left as stored. A changed UTR must be 10 digits.
   * @param {UpdateOrganizationDto} organizationDTO - UTR already de-spaced.
   * @param {string} storedUtr - The organisation's stored UTR.
   * @returns {UpdateOrganizationDto}
   */
  private withUtrChecked(
    organizationDTO: UpdateOrganizationDto,
    storedUtr?: string | null,
  ): UpdateOrganizationDto {
    const { utr } = organizationDTO;

    if (utr === undefined || utr === null) {
      return organizationDTO;
    }
    if (utr === normaliseUtr(storedUtr)) {
      return omit(organizationDTO, 'utr');
    }
    if (!UTR_PATTERN.test(utr)) {
      throw new ServiceError(
        ERRORS.UTR_INVALID,
        'utr must be a 10-digit Unique Taxpayer Reference',
      );
    }
    return organizationDTO;
  }

  /**
   * Only a GB organisation has a business type: one sent for an organisation
   * elsewhere is refused, and an organisation moving out of GB loses its own.
   * @param {UpdateOrganizationDto} organizationDTO
   * @param {string} currentLocation - The organisation's stored location.
   * @returns {UpdateOrganizationDto}
   */
  private withBusinessTypeForLocation(
    organizationDTO: UpdateOrganizationDto,
    currentLocation?: string,
  ): UpdateOrganizationDto {
    const location = organizationDTO.location ?? currentLocation;

    if (hasBusinessType(location)) {
      return organizationDTO;
    }
    if (organizationDTO.businessType) {
      throw new ServiceError(
        ERRORS.BUSINESS_TYPE_ONLY_IN_GB,
        'businessType is only for organisations in Great Britain (GB)',
      );
    }
    return { ...organizationDTO, businessType: null };
  }
}
