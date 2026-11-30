import { plainToInstance } from 'class-transformer';
import { GetUncategorizedTransactionsQueryDto } from './GetUncategorizedTransactionsQuery.dto';

describe('GetUncategorizedTransactionsQueryDto', () => {
  // Query strings carry every value as a string; left as strings, the
  // pagination meta echoed a string page and the webapp computed "2" + 1.
  it('parses query-string page and pageSize into numbers', () => {
    const dto = plainToInstance(GetUncategorizedTransactionsQueryDto, {
      page: '2',
      pageSize: '50',
    });

    expect(dto.page).toBe(2);
    expect(dto.pageSize).toBe(50);
  });
});
