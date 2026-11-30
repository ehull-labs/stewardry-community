import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard,
  ThrottlerModuleOptions,
  ThrottlerStorage,
} from '@nestjs/throttler';
import { getAuthApiKey, hashApiKey } from '../Auth.utils';

/**
 * Throttler guard that buckets API key traffic per key instead of per IP, so a
 * single partner backend cannot exhaust the shared IP bucket of everyone else
 * behind the same egress address.
 *
 * The key is read straight off the `Authorization` header rather than off the
 * CLS context the API key authorization service fills in, so the bucket is
 * already known before authentication runs. That makes the guard a drop-in
 * replacement for the stock `{ provide: APP_GUARD, useClass: ThrottlerGuard }`
 * registration in `App.module.ts`: it replaces that entry, it is never added
 * next to it, as two throttler guards on one route count every request twice
 * against the same storage counters.
 */
@Injectable()
export class ApiKeyThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() throttlerOptions: ThrottlerModuleOptions,
    @InjectThrottlerStorage() throttlerStorage: ThrottlerStorage,
    reflector: Reflector,
  ) {
    super(throttlerOptions, throttlerStorage, reflector);
  }

  /**
   * Resolves the rate-limit bucket of the given request.
   * Only the digest of the key ever names a bucket, so the credential itself
   * is not spread across the throttler storage keys.
   * @param {Record<string, any>} req - The incoming request.
   * @returns {Promise<string>} The api key bucket, or the request IP as fallback.
   */
  protected async getTracker(req: Record<string, any>): Promise<string> {
    const apiKey = getAuthApiKey(req.headers?.authorization || '');

    if (apiKey) {
      return `apikey:${hashApiKey(apiKey)}`;
    }
    return req.ips?.length ? req.ips[0] : req.ip;
  }
}
