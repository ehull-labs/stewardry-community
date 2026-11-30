import { ConsoleLogger, Injectable } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';

@Injectable()
export class SentryForwardingLogger extends ConsoleLogger {
  log(message: any, ...optionalParams: any[]): void {
    super.log(message, ...optionalParams);

    this.forwardStructuredLog('info', message, optionalParams);
  }

  error(message: any, ...optionalParams: any[]): void {
    super.error(message, ...optionalParams);

    this.forwardStructuredLog('error', message, optionalParams);

    if (!Sentry.getClient()) {
      return;
    }
    const context = this.getContext(optionalParams);
    const stack = this.getStack(message, optionalParams);
    const error =
      message instanceof Error ? message : new Error(String(message));

    if (stack && !(message instanceof Error)) {
      error.stack = stack;
    }
    Sentry.captureException(error, {
      level: 'error',
      tags: context ? { context } : undefined,
    });
  }

  warn(message: any, ...optionalParams: any[]): void {
    super.warn(message, ...optionalParams);

    this.forwardStructuredLog('warn', message, optionalParams);

    if (!Sentry.getClient()) {
      return;
    }
    const context = this.getContext(optionalParams);

    Sentry.captureMessage(String(message), {
      level: 'warning',
      tags: context ? { context } : undefined,
    });
  }

  fatal(message: any, ...optionalParams: any[]): void {
    super.fatal(message, ...optionalParams);

    this.forwardStructuredLog('fatal', message, optionalParams);

    if (!Sentry.getClient()) {
      return;
    }
    const context = this.getContext(optionalParams);
    const error =
      message instanceof Error ? message : new Error(String(message));

    Sentry.captureException(error, {
      level: 'fatal',
      tags: context ? { context } : undefined,
    });
  }

  private forwardStructuredLog(
    level: 'info' | 'warn' | 'error' | 'fatal',
    message: any,
    optionalParams: any[],
  ): void {
    if (!Sentry.getClient()) {
      return;
    }

    const context = this.getContext(optionalParams);
    const attributes = context ? { context } : undefined;
    const logMessage =
      message instanceof Error ? message.message : String(message);

    Sentry.logger[level](logMessage, attributes);
  }

  private getContext(optionalParams: any[]): string | undefined {
    const last = optionalParams[optionalParams.length - 1];

    return typeof last === 'string' ? last : undefined;
  }

  private getStack(message: any, optionalParams: any[]): string | undefined {
    if (message instanceof Error) {
      return message.stack;
    }
    const [first] = optionalParams;

    return typeof first === 'string' ? first : undefined;
  }
}
