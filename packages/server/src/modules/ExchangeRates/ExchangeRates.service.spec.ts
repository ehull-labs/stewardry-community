import { ExchangeRatesService } from './ExchangeRates.service';
import { ExchangeRate } from './lib/ExchangeRate';

describe('ExchangeRatesService.latest', () => {
  const tenancyContext = {
    getTenantMetadata: jest.fn(async () => ({ baseCurrency: 'GBP' })),
  };
  let latest: jest.SpyInstance;

  beforeEach(() => {
    latest = jest
      .spyOn(ExchangeRate.prototype, 'latest')
      .mockResolvedValue(1.17);
  });
  afterEach(() => latest.mockRestore());

  it("converts from the organisation's base currency by default", async () => {
    const service = new ExchangeRatesService(tenancyContext as any);

    const result = await service.latest({ toCurrency: 'EUR' });

    expect(latest).toHaveBeenCalledWith('GBP', 'EUR');
    expect(result).toEqual({
      baseCurrency: 'GBP',
      toCurrency: 'EUR',
      exchangeRate: 1.17,
    });
  });

  it('converts between the given currencies', async () => {
    const service = new ExchangeRatesService(tenancyContext as any);

    await service.latest({ fromCurrency: 'USD', toCurrency: 'GBP' });

    expect(latest).toHaveBeenCalledWith('USD', 'GBP');
  });
});
