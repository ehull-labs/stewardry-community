import { registerAs } from '@nestjs/config';

export default registerAs('queue', () => ({
  host: process.env.QUEUE_HOST || 'localhost',
  port: parseInt(process.env.QUEUE_PORT, 10) || 6379,
  // The namespace of every BullMQ key. `bull` is BullMQ's own default, so
  // leaving it unset changes nothing; the e2e setup sets a fresh one per run
  // so concurrent runs on one Redis never pick up each other's jobs.
  prefix: process.env.QUEUE_PREFIX || 'bull',
}));
