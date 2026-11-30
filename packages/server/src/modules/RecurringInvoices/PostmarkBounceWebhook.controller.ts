import {
  BadRequestException,
  Controller,
  Headers,
  HttpCode,
  Post,
  RawBodyRequest,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { ApiExcludeController } from '@nestjs/swagger';
import { PublicRoute } from '../Auth/guards/jwt.guard';
import { RecurringInvoicesApplication } from './RecurringInvoices.application';

/**
 * Postmark's bounce webhook (#102). Postmark calls it with HTTP Basic auth
 * whose password is POSTMARK_WEBHOOK_TOKEN; with no token set it refuses
 * everything. Events it doesn't act on are still answered 200, so Postmark
 * doesn't retry them.
 */
@Controller('/webhooks/postmark/bounce')
@ApiExcludeController()
@PublicRoute()
export class PostmarkBounceWebhookController {
  constructor(
    private readonly recurringInvoices: RecurringInvoicesApplication,
  ) {}

  @Post('/')
  @HttpCode(200)
  async receive(
    @Headers('authorization') authorization: string | undefined,
    @Req() req: RawBodyRequest<Request>,
  ) {
    // Postmark's fields are PascalCase; prefer the raw body, since the parsed
    // one has had its keys camel-cased (the service reads either).
    let event: Record<string, any>;
    try {
      event = req.rawBody
        ? JSON.parse(req.rawBody.toString('utf8'))
        : (req.body as Record<string, any>);
    } catch {
      throw new BadRequestException('The webhook body is not JSON.');
    }
    const outcome = await this.recurringInvoices.receivePostmarkBounce(
      authorization,
      event,
    );
    if (outcome === 'unauthorised') {
      throw new UnauthorizedException();
    }
    return { received: true, outcome };
  }
}
