import { Knex } from 'knex';

export interface CreateStripeAccountDTO {
  name?: string;
}
export interface StripeAccountConnectedEventPayload {
  paymentIntegrationId: number;
  trx?: Knex.Transaction;
}
