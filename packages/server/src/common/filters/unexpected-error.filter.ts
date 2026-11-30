import { ArgumentsHost, Catch, HttpException } from '@nestjs/common';
import { SentryGlobalFilter } from '@sentry/nestjs/setup';
import * as Sentry from '@sentry/nestjs';

/**
 * Mirrors `isExpectedError` in @sentry/nestjs/build/cjs/helpers.js.
 *
 * Deliberately a copy rather than an import: it is not exported, and writing
 * out the rule we are compensating for is what makes the compensation legible.
 * `global-filters.spec.ts` asserts each error is captured exactly once, so if
 * an SDK upgrade changes the rule underneath us the duplication is caught
 * rather than silently doubling every event.
 *
 * @param {unknown} exception - The thrown value.
 * @returns {boolean} Whether the SDK's own filter would decline to report it.
 */
const sentryWouldDrop = (exception: unknown): boolean =>
  typeof exception === 'object' &&
  exception !== null &&
  ('status' in exception || 'error' in exception);

/**
 * A client error is one the caller caused and the API answered correctly.
 *
 * `instanceof` where the SDK duck-types, which is the whole difference. A 404
 * for a record that does not exist is the API working, and reporting those
 * would bury real failures under a not-found firehose.
 *
 * @param {unknown} exception - The thrown value.
 * @returns {boolean} Whether this is an expected 4xx from Nest itself.
 */
const isExpectedClientError = (exception: unknown): boolean =>
  exception instanceof HttpException && exception.getStatus() < 500;

/**
 * Reports the server faults that @sentry/nestjs drops on its own.
 *
 * The SDK decides what not to report by duck-typing — `'status' in exception
 * || 'error' in exception` — reaching for "don't report ordinary 4xx", which
 * is the right instinct. It overshoots. Nest's `HttpException` keeps `status`
 * as a runtime own property (a TypeScript `private readonly` field is still
 * a property), so every HttpException matches the test, 500s included.
 *
 * The effect is that `InternalServerErrorException`, `ServiceUnavailable-
 * Exception` and `BadGatewayException` — the loudest things this application
 * can say about itself — are the ones Sentry never hears. Anything else
 * carrying a `status` or `error` field is dropped too, whatever it really is.
 *
 * So this fills exactly the gap and nothing more: it captures only what the
 * SDK would have declined, and only when the exception is not demonstrably an
 * expected client error. Everything else falls through to `super`, which
 * captures it as before. Each error is reported once, by one of the two.
 */
@Catch()
export class UnexpectedErrorFilter extends SentryGlobalFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    if (sentryWouldDrop(exception) && !isExpectedClientError(exception)) {
      Sentry.captureException(exception);
    }
    super.catch(exception, host);
  }
}
