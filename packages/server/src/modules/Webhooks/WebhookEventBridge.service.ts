import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ClsService } from 'nestjs-cls';
import { runAfterTransaction } from '@/modules/Tenancy/TenancyDB/TransactionsHooks';
import { DispatchWebhookEventService } from './commands/DispatchWebhookEvent.service';
import { IGNORED_EVENT_NAME_PREFIX } from './Webhooks.constants';
import { isSubscribableEvent } from './utils';

@Injectable()
export class WebhookEventBridge implements OnModuleInit {
  private readonly logger = new Logger(WebhookEventBridge.name);

  constructor(
    private readonly eventEmitter: EventEmitter2,
    private readonly cls: ClsService,
    private readonly dispatchWebhookEvent: DispatchWebhookEventService,
  ) {}

  /**
   * Subscribes to every emitted domain event.
   *
   * The application boots `EventEmitterModule.forRoot()` without `wildcard`,
   * so an `@OnEvent('**')` handler would never fire. `onAny` is the only hook
   * that sees the whole event stream on a non-wildcard emitter.
   * @returns {void}
   */
  public onModuleInit(): void {
    this.eventEmitter.onAny((eventName: string | string[], payload: any) => {
      this.handle(eventName, payload);
    });
  }

  /**
   * Bridges one emitted event towards the tenant webhook subscriptions.
   *
   * Nothing is queued inline: domain events are emitted while the tenant
   * transaction is still open, so a naive enqueue would deliver webhooks for
   * work that goes on to roll back. The enqueue is deferred through
   * `runAfterTransaction`, which resolves immediately when the payload carries
   * no transaction and after the commit when it does.
   *
   * This listener sits on the emit path of every single domain event, which is
   * awaited inside the write path, so it does nothing but a set lookup, two CLS
   * reads and the transaction extraction. Flattening the payload is left to the
   * deferred dispatch, which only pays for it when the tenant has a subscriber.
   * @param {string | string[]} eventName - The emitted event name.
   * @param {any} payload - The raw event payload.
   * @returns {void}
   */
  private handle(eventName: string | string[], payload: any): void {
    try {
      if (typeof eventName !== 'string') {
        return;
      }
      // Never bridge our own events back into the bridge.
      if (eventName.startsWith(IGNORED_EVENT_NAME_PREFIX)) {
        return;
      }
      // Only the curated business events ever leave the process, the registry
      // also carries invite tokens, OAuth grants and other internal traffic.
      if (!isSubscribableEvent(eventName)) {
        return;
      }
      const organizationId = this.readClsValue<string>('organizationId');
      const userId = this.readClsValue<number>('userId');

      // System level events (signup, tenant build, ...) belong to no tenant.
      if (!organizationId) {
        return;
      }
      const trx = payload && payload.trx ? payload.trx : undefined;

      runAfterTransaction(trx, async () => {
        try {
          await this.dispatchWebhookEvent.dispatch(
            eventName,
            payload,
            organizationId,
            userId,
          );
        } catch (error) {
          // `runAfterTransaction` rethrows a rejected callback on a fresh tick,
          // where it lands as an uncaught exception and kills the process.
          this.logger.error(
            `Failed to dispatch the event "${eventName}" to the webhook subscriptions.`,
            error instanceof Error ? error.stack : String(error),
          );
        }
      });
    } catch (error) {
      // This listener sits on every single event, it may never throw.
      this.logger.error(
        `Failed to bridge the event "${String(eventName)}" to the webhook subscriptions.`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * Reads a value out of the request context, tolerating events emitted
   * entirely outside of one (bootstrap, cron, queue workers).
   * @param {string} key - The CLS key to read.
   * @returns {T | undefined}
   */
  private readClsValue<T>(key: string): T | undefined {
    try {
      return this.cls.get(key) as T | undefined;
    } catch {
      return undefined;
    }
  }
}
