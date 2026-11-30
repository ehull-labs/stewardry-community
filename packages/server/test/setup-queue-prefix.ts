import { randomBytes } from 'crypto';

/**
 * Gives every e2e spec file its own BullMQ namespace on the shared Redis.
 *
 * Runs before the spec loads the Nest app, so `queue.prefix` picks it up.
 * Without it every run on a machine shares the `bull` queues, and one run's
 * workers build another run's organisations. Each spec file starts its own
 * app, and so its own workers, so a namespace per file is enough.
 */
process.env.QUEUE_PREFIX = `e2e-${process.pid}-${randomBytes(4).toString('hex')}`;
