import {
  Controller,
  Get,
  INestApplication,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as Sentry from '@sentry/nestjs';
import * as request from 'supertest';
import { GLOBAL_EXCEPTION_FILTERS } from './global-filters';
import { ServiceError } from '@/modules/Items/ServiceError';
import { ModelHasRelationsError } from '../exceptions/ModelHasRelations.exception';

/**
 * Nothing here mocks a filter. The point is the resolution order Nest applies
 * to `GLOBAL_EXCEPTION_FILTERS`, which no amount of reading the array reveals,
 * so the real filters run against a real HTTP request and we watch what comes
 * out of both ends: the response body, and whether Sentry saw an event.
 */
@Controller('filter-ordering')
class ThrowingController {
  @Get('service-error')
  serviceError() {
    throw new ServiceError('ITEM_NOT_FOUND', 'Item not found');
  }

  @Get('model-has-relations')
  modelHasRelations() {
    throw new ModelHasRelationsError();
  }

  @Get('unhandled')
  unhandled() {
    throw new Error('boom');
  }

  @Get('server-fault')
  serverFault() {
    // An explicit "this server failed" — the single loudest thing a Nest app
    // can say about itself.
    throw new InternalServerErrorException('the ledger writer gave up');
  }

  @Get('client-fault')
  clientFault() {
    throw new NotFoundException('no such item');
  }

  @Get('error-carrying-status')
  errorCarryingStatus() {
    // The shape an axios failure arrives in — Companies House, Stripe, Plaid,
    // the exchange rate service. See the last test for why it gets its own route.
    const error: any = new Error('upstream refused the connection');
    error.status = 503;

    throw error;
  }
}

describe('Global exception filter ordering', () => {
  let app: INestApplication;
  let captured: string[];

  beforeAll(async () => {
    captured = [];

    // A syntactically valid EU DSN pointing at nothing. `beforeSend` records
    // the event and returns null, so the transport is never reached and no
    // request leaves the test process.
    Sentry.init({
      dsn: 'https://0123456789abcdef0123456789abcdef@o0.ingest.de.sentry.io/0',
      defaultIntegrations: false,
      beforeSend: (event) => {
        captured.push(event.exception?.values?.[0]?.value ?? '<no value>');

        return null;
      },
    });

    const moduleRef = await Test.createTestingModule({
      controllers: [ThrowingController],
      providers: [...GLOBAL_EXCEPTION_FILTERS],
    }).compile();

    app = moduleRef.createNestApplication();
    // BaseExceptionFilter logs every unhandled exception it converts to a 500.
    // That is correct behaviour, and it is noise in a test that deliberately
    // throws four times.
    app.useLogger(false);

    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await Sentry.close();
  });

  beforeEach(() => {
    captured.length = 0;
  });

  const settle = () => Sentry.flush(2000);

  it('lets ServiceErrorFilter keep ServiceError', async () => {
    const response = await request(app.getHttpServer()).get(
      '/filter-ordering/service-error',
    );

    expect(response.status).toBe(400);
    expect(response.body.errors[0]).toMatchObject({
      type: 'ITEM_NOT_FOUND',
      message: 'Item not found',
    });
  });

  it('lets ModelHasRelationsFilter keep ModelHasRelationsError', async () => {
    const response = await request(app.getHttpServer()).get(
      '/filter-ordering/model-has-relations',
    );

    expect(response.status).toBe(409);
    expect(response.body.errors[0]).toMatchObject({
      type: 'ModelHasRelations',
    });
  });

  it('does not report the two handled error types to Sentry', async () => {
    await request(app.getHttpServer()).get('/filter-ordering/service-error');
    await request(app.getHttpServer()).get(
      '/filter-ordering/model-has-relations',
    );
    await settle();

    // Both are expected business outcomes with a typed response. Reporting
    // them would bury the real failures under a validation-error firehose.
    expect(captured).toEqual([]);
  });

  it('reports an unhandled exception to Sentry and answers 500', async () => {
    const response = await request(app.getHttpServer()).get(
      '/filter-ordering/unhandled',
    );
    await settle();

    expect(response.status).toBe(500);
    // The assertion the whole file exists for: an empty Sentry project and a
    // shadowed catch-all filter are indistinguishable from the outside.
    expect(captured).toEqual(['boom']);
  });

  /*
   * The gap this filter set exists to close.
   *
   * @sentry/nestjs decides what is "expected" by duck-typing: `isExpectedError`
   * in @sentry/nestjs/build/cjs/helpers.js is `'status' in exception || 'error'
   * in exception`. The intent is not to report ordinary 4xx, which is right.
   *
   * But Nest's HttpException keeps `status` as an own property — a TypeScript
   * `private readonly status` is still there at runtime — so *every*
   * HttpException matches, 500s included. Without the filter below, a server
   * saying InternalServerErrorException, ServiceUnavailableException or
   * BadGatewayException reports nothing at all: the loudest thing the app can
   * say about itself is the one thing Sentry does not hear.
   */
  it('reports a 5xx HttpException, which the SDK alone would drop', async () => {
    const response = await request(app.getHttpServer()).get(
      '/filter-ordering/server-fault',
    );
    await settle();

    expect(response.status).toBe(500);
    expect(captured).toEqual(['the ledger writer gave up']);
  });

  it('still ignores a 4xx HttpException', async () => {
    const response = await request(app.getHttpServer()).get(
      '/filter-ordering/client-fault',
    );
    await settle();

    expect(response.status).toBe(404);
    // A missing record is the API working. Reporting these would bury the
    // real failures under a not-found firehose, which is the behaviour the
    // SDK was reaching for and got right for 4xx.
    expect(captured).toEqual([]);
  });

  it('reports a foreign error that merely carries a `status`', async () => {
    const response = await request(app.getHttpServer()).get(
      '/filter-ordering/error-carrying-status',
    );
    await settle();

    expect(response.status).toBe(500);
    // Not an HttpException — just an object with a `status` field, which the
    // duck-type cannot tell apart from a deliberate 4xx. Anything that is not
    // demonstrably an expected client error gets reported.
    expect(captured).toEqual(['upstream refused the connection']);
  });

  it('reports each error exactly once', async () => {
    await request(app.getHttpServer()).get('/filter-ordering/unhandled');
    await request(app.getHttpServer()).get('/filter-ordering/server-fault');
    await settle();

    /*
     * Our filter captures only what the SDK's own check would have dropped,
     * and delegates the rest to it. Get that split wrong in the other
     * direction and every unhandled error is billed and paged twice.
     */
    expect(captured).toEqual(['boom', 'the ledger writer gave up']);
  });
});
