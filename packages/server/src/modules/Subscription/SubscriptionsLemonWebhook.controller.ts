import { Controller, Post, Req } from '@nestjs/common';
import { LemonSqueezyWebhooks } from './webhooks/LemonSqueezyWebhooks';
import { ApiTags } from '@nestjs/swagger';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

@Controller('/webhooks/lemon')
@ApiTags('Subscriptions')
export class SubscriptionsLemonWebhook {
  constructor(private readonly lemonWebhooksService: LemonSqueezyWebhooks) {}

  /**
   * Listens to Lemon Squeezy webhooks events.
   * @param {Request} req
   * @param {Response} res
   * @returns {Response}
   */
  @Post('/')
  @WithoutRolePermission(
    'a webhook verified by its signature, not a signed-in person',
  )
  async lemonWebhooks(@Req() req: Request) {
    const data = req.body;
    const signature = (req.headers['x-signature'] as string) ?? '';
    // @ts-expect-error rawBody is added by Nest's rawBody option
    const rawBody = req.rawBody;

    await this.lemonWebhooksService.handlePostWebhook(rawBody, data, signature);
  }
}
