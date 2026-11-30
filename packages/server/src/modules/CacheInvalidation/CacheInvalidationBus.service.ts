import { randomUUID } from 'crypto';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { RedisService } from '@liaoliaots/nestjs-redis';
import Redis from 'ioredis';

/** The one Redis channel every process listens on. */
export const CACHE_INVALIDATION_CHANNEL = 'cache-invalidation';

type Handler = (message: string) => void;

/**
 * Tells every other server process to drop something it has cached in memory,
 * over Redis pub/sub.
 *
 * A process forgets its own copy directly, then publishes; it ignores its own
 * messages when they come back. Delivery is best effort: a process that misses
 * a message still drops the entry when the entry's own expiry comes round, so
 * this shortens how long a stale answer can live rather than being the only
 * thing that ends it.
 *
 * Without Redis (a CLI run, a unit test) publishing does nothing.
 */
@Injectable()
export class CacheInvalidationBus implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CacheInvalidationBus.name);
  private readonly origin = randomUUID();
  private readonly handlers = new Map<string, Handler[]>();
  private publisher: Redis | null = null;
  private subscriber: Redis | null = null;

  constructor(@Optional() private readonly redisService?: RedisService) {}

  public onModuleInit(): void {
    if (!this.redisService) {
      return;
    }
    try {
      this.publisher = this.redisService.getOrThrow();
      this.subscriber = this.publisher.duplicate();
      this.subscriber.on('error', (error) =>
        this.logger.warn(`Cache invalidation listener: ${error?.message}`),
      );
      this.subscriber.on('message', (_channel: string, raw: string) =>
        this.receive(raw),
      );
      this.subscriber.subscribe(CACHE_INVALIDATION_CHANNEL).catch((error) => {
        this.logger.warn(
          `Could not listen for cache invalidations: ${error?.message}`,
        );
      });
    } catch (error) {
      this.logger.warn(
        `Cache invalidations are off for this process: ${error?.message}`,
      );
    }
  }

  public async onModuleDestroy(): Promise<void> {
    await this.subscriber?.quit().catch(() => undefined);
  }

  /** Runs `handler` whenever another process publishes on `topic`. */
  public on(topic: string, handler: Handler): void {
    this.handlers.set(topic, [...(this.handlers.get(topic) ?? []), handler]);
  }

  /** Tells the other processes. Never throws and never waits. */
  public publish(topic: string, message: string): void {
    if (!this.publisher) {
      return;
    }
    const raw = JSON.stringify({ origin: this.origin, topic, message });
    this.publisher
      .publish(CACHE_INVALIDATION_CHANNEL, raw)
      .catch((error) =>
        this.logger.warn(
          `Could not publish a cache invalidation: ${error?.message}`,
        ),
      );
  }

  private receive(raw: string): void {
    let parsed: { origin?: unknown; topic?: unknown; message?: unknown };
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    if (
      parsed.origin === this.origin ||
      typeof parsed.topic !== 'string' ||
      typeof parsed.message !== 'string'
    ) {
      return;
    }
    for (const handler of this.handlers.get(parsed.topic) ?? []) {
      try {
        handler(parsed.message);
      } catch (error) {
        this.logger.warn(
          `A cache invalidation handler failed: ${error?.message}`,
        );
      }
    }
  }
}
