import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { UnitOfWork } from '@/modules/Tenancy/TenancyDB/UnitOfWork.service';
import { PaymentReceived } from '@/modules/PaymentReceived/models/PaymentReceived';
import { PaymentReceivedEntry } from '@/modules/PaymentReceived/models/PaymentReceivedEntry';
import { BillPayment } from '@/modules/BillPayments/models/BillPayment';
import { BillPaymentEntry } from '@/modules/BillPayments/models/BillPaymentEntry';
import { DeletePaymentReceivedService } from '@/modules/PaymentReceived/commands/DeletePaymentReceived.service';
import { DeleteBillPayment } from '@/modules/BillPayments/commands/DeleteBillPayment.service';
import { MatchedBankTransaction } from '../models/MatchedBankTransaction';
import { ValidateTransactionMatched } from './ValidateTransactionsMatched.service';
import { ValidateMatchingOnPaymentReceivedDeleteSubscriber } from '../events/ValidateMatchingOnPaymentReceivedDelete';
import { ValidateMatchingOnPaymentMadeDeleteSubscriber } from '../events/ValidateMatchingOnPaymentMadeDelete';
import { UnmatchMatchedBankTransaction } from './UnmatchMatchedTransaction.service';

type Row = Record<string, any>;

/**
 * A minimal in-memory stand-in for an Objection model, covering the query
 * chains the unmatch and delete services use.
 */
const fakeModel = (rows: Row[]) => {
  const remove = (match: (row: Row) => boolean) => {
    const removed = rows.filter(match);
    removed.forEach((row) => rows.splice(rows.indexOf(row), 1));
    return Promise.resolve(removed.length);
  };
  const byId = (id: number) => {
    const found = () => rows.find((row) => row.id === id);
    return Object.assign(Promise.resolve().then(found), {
      throwIfNotFound: () =>
        found()
          ? Promise.resolve({ ...found(), entries: [] })
          : Promise.reject(new Error(`Row ${id} not found`)),
      delete: () => remove((row) => row.id === id),
    });
  };
  const query = jest.fn(() => ({
    where: (column: string, value: any) => {
      const key = column.replace(/_(\w)/g, (_, c) => c.toUpperCase());
      const match = (row: Row) => row[key] === value;
      return {
        forUpdate: () =>
          Promise.resolve(rows.filter(match).map((r) => ({ ...r }))),
        delete: () => remove(match),
      };
    },
    findOne: (attrs: Row) =>
      Promise.resolve(
        rows.find((row) =>
          Object.keys(attrs).every((k) => row[k] === attrs[k]),
        ),
      ),
    findById: byId,
    withGraphFetched: () => ({ findById: byId }),
  }));
  return () => ({ query });
};

describe('UnmatchMatchedBankTransaction', () => {
  const trx = { id: 'trx' } as any;

  let moduleRef: TestingModule;
  let service: UnmatchMatchedBankTransaction;
  let eventEmitter: EventEmitter2;
  let links: Row[];
  let paymentsReceived: Row[];
  let paymentReceivedEntries: Row[];
  let billPayments: Row[];
  let billPaymentEntries: Row[];
  let deletedEvents: Array<{ event: string; id: number }>;

  const build = async () => {
    moduleRef = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [
        UnmatchMatchedBankTransaction,
        DeletePaymentReceivedService,
        DeleteBillPayment,
        ValidateTransactionMatched,
        ValidateMatchingOnPaymentReceivedDeleteSubscriber,
        ValidateMatchingOnPaymentMadeDeleteSubscriber,
        {
          provide: UnitOfWork,
          useValue: { withTransaction: jest.fn((work) => work(trx)) },
        },
        { provide: MatchedBankTransaction.name, useValue: fakeModel(links) },
        {
          provide: PaymentReceived.name,
          useValue: fakeModel(paymentsReceived),
        },
        {
          provide: PaymentReceivedEntry.name,
          useValue: fakeModel(paymentReceivedEntries),
        },
        { provide: BillPayment.name, useValue: fakeModel(billPayments) },
        {
          provide: BillPaymentEntry.name,
          useValue: fakeModel(billPaymentEntries),
        },
      ],
    }).compile();
    await moduleRef.init();

    service = moduleRef.get(UnmatchMatchedBankTransaction);
    eventEmitter = moduleRef.get(EventEmitter2);
    eventEmitter.on(events.paymentReceive.onDeleted, ({ paymentReceiveId }) =>
      deletedEvents.push({ event: 'paymentReceived', id: paymentReceiveId }),
    );
    eventEmitter.on(events.billPayment.onDeleted, ({ billPaymentId }) =>
      deletedEvents.push({ event: 'billPayment', id: billPaymentId }),
    );
  };

  beforeEach(async () => {
    // Bank transaction 1 matched with invoice 10 (payment received 100 created
    // by the match); bank transaction 2 matched with bill 20 (bill payment 200
    // created by the match) and expense 30; bank transaction 3 matched with
    // manual journal 40.
    links = [
      {
        uncategorizedTransactionId: 1,
        referenceType: 'SaleInvoice',
        referenceId: 10,
      },
      {
        uncategorizedTransactionId: 1,
        referenceType: 'PaymentReceive',
        referenceId: 100,
      },
      { uncategorizedTransactionId: 2, referenceType: 'Bill', referenceId: 20 },
      {
        uncategorizedTransactionId: 2,
        referenceType: 'BillPayment',
        referenceId: 200,
      },
      {
        uncategorizedTransactionId: 2,
        referenceType: 'Expense',
        referenceId: 30,
      },
      {
        uncategorizedTransactionId: 3,
        referenceType: 'ManualJournal',
        referenceId: 40,
      },
    ];
    paymentsReceived = [{ id: 100 }, { id: 101 }];
    paymentReceivedEntries = [
      { id: 1, paymentReceiveId: 100 },
      { id: 2, paymentReceiveId: 101 },
    ];
    billPayments = [{ id: 200 }, { id: 201 }];
    billPaymentEntries = [
      { id: 1, billPaymentId: 200 },
      { id: 2, billPaymentId: 201 },
    ];
    deletedEvents = [];
    await build();
  });

  afterEach(async () => {
    await moduleRef.close();
  });

  it('deletes the payment received created by matching an invoice', async () => {
    await service.unmatchMatchedTransaction(1);

    expect(paymentsReceived).toEqual([{ id: 101 }]);
    expect(paymentReceivedEntries).toEqual([{ id: 2, paymentReceiveId: 101 }]);
    expect(deletedEvents).toEqual([{ event: 'paymentReceived', id: 100 }]);
    expect(links.map((l) => l.uncategorizedTransactionId)).toEqual([
      2, 2, 2, 3,
    ]);
    // The invoice itself and bill payments are untouched.
    expect(billPayments).toHaveLength(2);
  });

  it('deletes the bill payment created by matching a bill, leaving the expense', async () => {
    await service.unmatchMatchedTransaction(2);

    expect(billPayments).toEqual([{ id: 201 }]);
    expect(billPaymentEntries).toEqual([{ id: 2, billPaymentId: 201 }]);
    expect(deletedEvents).toEqual([{ event: 'billPayment', id: 200 }]);
    expect(links.map((l) => l.uncategorizedTransactionId)).toEqual([1, 1, 3]);
    expect(paymentsReceived).toHaveLength(2);
  });

  it('deletes no payment when unmatching a manual journal match', async () => {
    await service.unmatchMatchedTransaction(3);

    expect(deletedEvents).toEqual([]);
    expect(paymentsReceived).toHaveLength(2);
    expect(billPayments).toHaveLength(2);
    expect(links.map((l) => l.uncategorizedTransactionId)).toEqual([
      1, 1, 2, 2, 2,
    ]);
  });

  it('keeps a payment still matched with another bank transaction', async () => {
    // Bank transactions 1 and 4 were matched together with invoice 10.
    links.push(
      {
        uncategorizedTransactionId: 4,
        referenceType: 'SaleInvoice',
        referenceId: 10,
      },
      {
        uncategorizedTransactionId: 4,
        referenceType: 'PaymentReceive',
        referenceId: 100,
      },
    );
    await service.unmatchMatchedTransaction(1);

    expect(paymentsReceived).toHaveLength(2);
    expect(deletedEvents).toEqual([]);

    await service.unmatchMatchedTransaction(4);

    expect(paymentsReceived).toEqual([{ id: 101 }]);
    expect(deletedEvents).toEqual([{ event: 'paymentReceived', id: 100 }]);
  });

  it('unmatches when the match-created payment was already deleted', async () => {
    paymentsReceived.splice(0, 1);

    await service.unmatchMatchedTransaction(1);

    expect(deletedEvents).toEqual([]);
    expect(links.some((l) => l.uncategorizedTransactionId === 1)).toBe(false);
  });

  it('rejects the unmatch when deleting the payment fails', async () => {
    // Stands in for a guard on deleting the payment, such as transactions
    // locking.
    eventEmitter.on(events.paymentReceive.onDeleting, () => {
      throw new Error('Transactions locked');
    });
    await expect(service.unmatchMatchedTransaction(1)).rejects.toThrow(
      'Transactions locked',
    );
    expect(paymentsReceived).toHaveLength(2);
  });

  it('runs the unmatching and unmatched events inside the transaction', async () => {
    const seen: string[] = [];
    eventEmitter.on(events.bankMatch.onUnmatching, (payload) =>
      seen.push(`unmatching:${payload.trx.id}`),
    );
    eventEmitter.on(events.bankMatch.onUnmatched, (payload) =>
      seen.push(`unmatched:${payload.trx.id}`),
    );
    await service.unmatchMatchedTransaction(1);

    expect(seen).toEqual(['unmatching:trx', 'unmatched:trx']);
  });
});
