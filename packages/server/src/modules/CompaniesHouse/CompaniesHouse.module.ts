import { Module } from '@nestjs/common';
import { CompaniesHouseController } from './CompaniesHouse.controller';
import { VerifyCompanyProfileService } from './commands/VerifyCompanyProfile.service';
import { GetCompanyProfileService } from './queries/GetCompanyProfile.service';
import { SystemModelsModule } from '@/modules/System/SystemModels/SystemModels.module';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { UserSessionOnlyGuard } from '@/modules/Auth/guards/UserSessionOnly.guard';

/**
 * The company metadata layer.
 *
 * Generic on purpose: it knows how to read the Companies House register and
 * how to keep the result. It knows nothing about what any app then does with
 * a company's details, which is what lets every app share one record.
 */
@Module({
  imports: [SystemModelsModule],
  controllers: [CompaniesHouseController],
  providers: [
    VerifyCompanyProfileService,
    GetCompanyProfileService,
    TenancyContext,
    UserSessionOnlyGuard,
  ],
  exports: [GetCompanyProfileService],
})
export class CompaniesHouseModule {}
