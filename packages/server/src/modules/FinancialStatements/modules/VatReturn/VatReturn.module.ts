import { Module } from '@nestjs/common';
import { TenancyModule } from '@/modules/Tenancy/Tenancy.module';
import { VatReturnController } from './VatReturn.controller';
import { VatReturnApplication } from './VatReturnApplication';
import { VatReturnService } from './VatReturnService';
import { VatReturnRepository } from './VatReturnRepository';

@Module({
  imports: [TenancyModule],
  providers: [VatReturnApplication, VatReturnService, VatReturnRepository],
  controllers: [VatReturnController],
})
export class VatReturnModule {}
