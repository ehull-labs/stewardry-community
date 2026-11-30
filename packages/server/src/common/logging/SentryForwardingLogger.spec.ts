import { SentryForwardingLogger } from './SentryForwardingLogger';

jest.mock('@sentry/nestjs', () => ({
  captureException: jest.fn(),
  captureMessage: jest.fn(),
  getClient: jest.fn(),
  logger: {
    error: jest.fn(),
    fatal: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  },
}));

const Sentry = jest.requireMock('@sentry/nestjs');

describe('SentryForwardingLogger', () => {
  let logger: SentryForwardingLogger;

  beforeEach(() => {
    logger = new SentryForwardingLogger();
    jest.spyOn(console, 'error').mockImplementation();
    jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
    jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    Sentry.captureException.mockClear();
    Sentry.captureMessage.mockClear();
    Sentry.logger.error.mockClear();
    Sentry.logger.fatal.mockClear();
    Sentry.logger.info.mockClear();
    Sentry.logger.warn.mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('does not forward logs when Sentry is not initialised', () => {
    Sentry.getClient.mockReturnValue(undefined);

    logger.error('boot failed', 'stack', 'Bootstrap');
    logger.warn('careful', 'Bootstrap');
    logger.log('ready', 'Bootstrap');

    expect(Sentry.captureException).not.toHaveBeenCalled();
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
    expect(Sentry.logger.info).not.toHaveBeenCalled();
    expect(Sentry.logger.warn).not.toHaveBeenCalled();
  });

  it('forwards errors and warnings when Sentry is initialised', () => {
    Sentry.getClient.mockReturnValue({});

    logger.error('boot failed', 'stack', 'Bootstrap');
    logger.warn('careful', 'Bootstrap');
    logger.log('ready', 'Bootstrap');

    expect(Sentry.captureException).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({
        level: 'error',
        tags: { context: 'Bootstrap' },
      }),
    );
    expect(Sentry.captureMessage).toHaveBeenCalledWith(
      'careful',
      expect.objectContaining({
        level: 'warning',
        tags: { context: 'Bootstrap' },
      }),
    );
    expect(Sentry.logger.error).toHaveBeenCalledWith('boot failed', {
      context: 'Bootstrap',
    });
    expect(Sentry.logger.warn).toHaveBeenCalledWith('careful', {
      context: 'Bootstrap',
    });
    expect(Sentry.logger.info).toHaveBeenCalledWith('ready', {
      context: 'Bootstrap',
    });
  });
});
