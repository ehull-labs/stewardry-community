import { Global, Module } from '@nestjs/common';
import { CacheInvalidationBus } from './CacheInvalidationBus.service';

/** Cross-process invalidation of in-memory caches. See the bus. */
@Global()
@Module({
  providers: [CacheInvalidationBus],
  exports: [CacheInvalidationBus],
})
export class CacheInvalidationModule {}
