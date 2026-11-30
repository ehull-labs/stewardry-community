import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '@liaoliaots/nestjs-redis';
import Redis from 'ioredis';

/**
 * One recorded call made with an api key.
 */
export interface ApiKeyUsageEntry {
  at: string;
  method: string;
  route: string;
  status: number;
  scope: string | null;
}

/**
 * How many calls are kept per key. The log answers "what has this key been
 * doing lately", which a few dozen entries answer and a few thousand do not.
 */
const USAGE_LOG_LENGTH = 50;

/**
 * How long a key's log survives with no further calls.
 */
const USAGE_LOG_TTL_SECONDS = 30 * 24 * 60 * 60;

/**
 * Rolling per-key record of recent API calls.
 *
 * Deliberately in Redis rather than in a table. `lastUsedAt` is throttled to
 * one write a minute precisely so a polling partner cannot turn a single row
 * into a write hot spot, and a request log writes on *every* call — putting it
 * in the system DB would reintroduce exactly the contention that stamp avoids.
 * A capped list costs one O(1) push against a store the server already runs,
 * and the data is diagnostic rather than a record of account, so losing it to
 * a Redis restart is acceptable in a way losing a ledger row would not be.
 */
@Injectable()
export class ApiKeyUsageLogService {
  private readonly logger = new Logger(ApiKeyUsageLogService.name);

  private readonly redis: Redis;

  /**
   * @param {RedisService} redisService - Redis service.
   */
  constructor(private readonly redisService: RedisService) {
    this.redis = this.redisService.getOrThrow();
  }

  /**
   * Builds the Redis key holding one api key's log.
   * @param {number} apiKeyId - The id of the api key.
   * @returns {string}
   */
  private storageKey(apiKeyId: number): string {
    return `apikey:usage:${apiKeyId}`;
  }

  /**
   * Records one call, best effort: the request is never delayed or failed by
   * the log, so a Redis outage costs visibility rather than availability.
   * @param {number} apiKeyId - The authenticated api key.
   * @param {ApiKeyUsageEntry} entry - The call to record.
   * @returns {void}
   */
  record(apiKeyId: number, entry: ApiKeyUsageEntry): void {
    const key = this.storageKey(apiKeyId);

    this.redis
      .multi()
      .lpush(key, JSON.stringify(entry))
      .ltrim(key, 0, USAGE_LOG_LENGTH - 1)
      .expire(key, USAGE_LOG_TTL_SECONDS)
      .exec()
      .catch((error) => {
        this.logger.warn(
          `Could not record usage of the API key #${apiKeyId}: ${error?.message}`,
        );
      });
  }

  /**
   * Retrieves the recent calls made with the given api key, newest first.
   * @param {number} apiKeyId - The api key to read.
   * @returns {Promise<ApiKeyUsageEntry[]>} The recorded calls.
   */
  async recent(apiKeyId: number): Promise<ApiKeyUsageEntry[]> {
    try {
      const raw = await this.redis.lrange(
        this.storageKey(apiKeyId),
        0,
        USAGE_LOG_LENGTH - 1,
      );
      return raw
        .map((entry) => {
          try {
            return JSON.parse(entry) as ApiKeyUsageEntry;
          } catch {
            return null;
          }
        })
        .filter((entry): entry is ApiKeyUsageEntry => entry !== null);
    } catch (error) {
      this.logger.warn(
        `Could not read the usage log of the API key #${apiKeyId}: ${(error as Error)?.message}`,
      );
      return [];
    }
  }
}
