import { Test } from '@nestjs/testing';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { Account } from '@/modules/Accounts/models/Account.model';
import { UncategorizedBankTransaction } from '@/modules/BankingTransactions/models/UncategorizedBankTransaction';
import { DecrementUncategorizedTransactionOnMatchingSubscriber } from './DecrementUncategorizedTransactionsOnMatch';

describe('DecrementUncategorizedTransactionOnMatchingSubscriber', () => {
  const trx = { id: 'trx' } as any;

  const buildSubscriber = () => {
    const decrement = jest.fn().mockResolvedValue(1);
    const accountModel = jest.fn(() => ({
      query: jest.fn(() => ({
        findById: jest.fn(() => ({ decrement })),
      })),
    }));
    const uncategorizedBankTransactionModel = jest.fn(() => ({
      query: jest.fn(() => ({
        whereIn: jest.fn().mockResolvedValue([{ id: 1, accountId: 10 }]),
      })),
    }));
    const subscriber =
      new DecrementUncategorizedTransactionOnMatchingSubscriber(
        accountModel as any,
        uncategorizedBankTransactionModel as any,
      );
    return { subscriber, decrement };
  };

  it('decrements the uncategorized transactions counter on matching', async () => {
    const { subscriber, decrement } = buildSubscriber();

    await subscriber.decrementUnCategorizedTransactionsOnMatching({
      uncategorizedTransactionIds: [1],
      trx,
    } as any);

    expect(decrement).toHaveBeenCalledWith('uncategorizedTransactions', 1);
  });

  it('rejects when the counter decrement fails', async () => {
    const { subscriber, decrement } = buildSubscriber();
    const rawError = new Error('decrement failed');
    decrement.mockRejectedValue(rawError);

    await expect(
      subscriber.decrementUnCategorizedTransactionsOnMatching({
        uncategorizedTransactionIds: [1],
        trx,
      } as any),
    ).rejects.toBe(rawError);
  });

  it('rejects the matched event emit when the counter decrement fails', async () => {
    // The subscriber's rethrow only rolls the match back if the event
    // emitter does not suppress listener errors.
    const { decrement } = buildSubscriber();
    decrement.mockRejectedValue(new Error('decrement failed'));
    const moduleRef = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [
        DecrementUncategorizedTransactionOnMatchingSubscriber,
        {
          provide: Account.name,
          useValue: () => ({
            query: () => ({ findById: () => ({ decrement }) }),
          }),
        },
        {
          provide: UncategorizedBankTransaction.name,
          useValue: () => ({
            query: () => ({
              whereIn: async () => [{ id: 1, accountId: 10 }],
            }),
          }),
        },
      ],
    }).compile();
    await moduleRef.init();

    await expect(
      moduleRef.get(EventEmitter2).emitAsync(events.bankMatch.onMatched, {
        uncategorizedTransactionIds: [1],
        trx,
      }),
    ).rejects.toThrow('decrement failed');

    await moduleRef.close();
  });
});
