import { WriteoffSaleInvoice } from './WriteoffSaleInvoice.service';
import { SaleInvoiceWriteoffGL } from './writeoff/SaleInvoiceWriteoffGL';
import { SaleInvoice } from '../models/SaleInvoice';
import { ERRORS } from '../constants';

describe('WriteoffSaleInvoice write-off date', () => {
  const setup = () => {
    const patch = jest.fn(() => ({
      findById: jest.fn().mockResolvedValue({}),
    }));
    const eventPublisher = { emitAsync: jest.fn().mockResolvedValue([]) };
    const uow = { withTransaction: (work) => work({}) };
    const service = new WriteoffSaleInvoice(
      eventPublisher as any,
      uow as any,
      {} as any,
      (() => ({ query: () => ({ patch }) })) as any,
    );
    jest.spyOn(service, 'validate').mockResolvedValue({
      id: 1,
      invoiceDate: '2026-10-01',
      dueAmount: 120,
    } as any);
    return { service, patch, eventPublisher };
  };

  it('dates the write-off on the chosen date', async () => {
    const { service, patch, eventPublisher } = setup();

    await service.writeOff(1, {
      expenseAccountId: 9,
      reason: 'Customer ceased trading',
      date: '2026-11-15',
    });

    expect(patch).toHaveBeenCalledWith(
      expect.objectContaining({
        writtenoffAt: new Date('2026-11-15T00:00:00'),
      }),
    );
    expect(eventPublisher.emitAsync.mock.calls[0][1].writeoffDTO.date).toBe(
      '2026-11-15',
    );
  });

  it('refuses a write-off dated before the invoice', async () => {
    const { service, patch } = setup();

    await expect(
      service.writeOff(1, {
        expenseAccountId: 9,
        reason: 'Customer ceased trading',
        date: '2026-09-30',
      }),
    ).rejects.toMatchObject({
      errorType: ERRORS.WRITEOFF_DATE_BEFORE_INVOICE_DATE,
    });
    expect(patch).not.toHaveBeenCalled();
  });
});

describe('SaleInvoiceWriteoffGL', () => {
  it('dates its entries on the write-off date, not the invoice date', () => {
    const invoice = SaleInvoice.fromJson({
      id: 1,
      invoiceDate: '2026-10-01',
      writtenoffAt: '2026-11-15',
      writtenoffAmount: 120,
      exchangeRate: 1,
      currencyCode: 'GBP',
      writtenoffExpenseAccountId: 7,
      writtenoffExpenseAccount: { id: 7, accountNormal: 'debit' },
    } as any);
    const gl: any = new SaleInvoiceWriteoffGL(invoice);
    gl.setARAccountId(1);

    const entries = gl.getInvoiceWriteoffGLEntries();
    expect(entries.length).toBeGreaterThan(0);
    entries.forEach((entry) => expect(entry.date).toBe('2026-11-15'));
  });
});
