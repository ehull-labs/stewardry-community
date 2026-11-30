import { updateSubscription } from '@lemonsqueezy/lemonsqueezy.js';
import { configureLemonSqueezy } from '../utils';
import { ERRORS, IOrganizationSubscriptionChanged } from '../types';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Inject, Injectable } from '@nestjs/common';
import { PlanSubscription } from '../models/PlanSubscription';
import { events } from '@/common/events/events';
import { ServiceError } from '@/modules/Items/ServiceError';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';

@Injectable()
export class ChangeLemonSubscription {
  constructor(
    public readonly eventEmitter: EventEmitter2,
    public readonly tenancyContext: TenancyContext,

    @Inject(PlanSubscription.name)
    private readonly planSubscriptionModel: typeof PlanSubscription,
  ) {}

  /**
   * Changes the given organization subscription plan.
   * @param {number} tenantId - Tenant id.
   * @param {number} newVariantId - New variant id.
   * @returns {Promise<void>}
   */
  public async changeSubscriptionPlan(
    newVariantId: number,
    subscriptionSlug: string = 'main',
  ) {
    configureLemonSqueezy();

    // Scoped to the current organisation: the slug alone matches every
    // organisation's subscription of that name.
    const tenant = await this.tenancyContext.getTenant();
    const subscription = await this.planSubscriptionModel.query().findOne({
      tenantId: tenant.id,
      slug: subscriptionSlug,
    });
    if (!subscription) {
      throw new ServiceError(ERRORS.SUBSCRIPTION_ID_NOT_ASSOCIATED_TO_TENANT);
    }
    const lemonSubscriptionId = subscription.lemonSubscriptionId;

    // Send request to Lemon Squeezy to change the subscription.
    const updatedSub = await updateSubscription(lemonSubscriptionId, {
      variantId: newVariantId,
      invoiceImmediately: true,
    });
    if (updatedSub.error) {
      throw new ServiceError('SOMETHING_WENT_WRONG');
    }
    // Triggers `onSubscriptionPlanChanged` event.
    await this.eventEmitter.emitAsync(
      events.subscription.onSubscriptionPlanChange,
      {
        lemonSubscriptionId,
        newVariantId,
      } as IOrganizationSubscriptionChanged,
    );
  }
}
