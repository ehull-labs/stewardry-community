import { ImportFileCommon } from './ImportFileCommon';
import { ImportRowSkipped } from './ImportRowSkipped';
import { ServiceError } from '../Items/ServiceError';

/**
 * A row an importable deliberately leaves out (a duplicate bank
 * transaction) must be reported as skipped, not as an error.
 */
describe('ImportFileCommon.import', () => {
  const importFile = { resource: 'Thing', paramsParsed: {} } as any;

  const makeCommon = (
    importableFn: (dto: any) => Promise<unknown>,
    transformFn: (dto: any) => any = (dto) => dto,
  ) => {
    const validator = { validateData: jest.fn(async () => undefined) } as any;
    const resource = { getResourceFields2: jest.fn(async () => ({})) } as any;
    const registry = {
      getImportable: jest.fn(async () => ({
        concurrency: 1,
        transform: transformFn,
        importable: importableFn,
      })),
    } as any;
    return new ImportFileCommon(validator, resource, registry);
  };

  it('separates created, skipped and failed rows', async () => {
    const common = makeCommon(async (dto) => {
      if (dto.id === 'dup') throw new ImportRowSkipped('DUPLICATE');
      if (dto.id === 'bad') throw new ServiceError('BAD_ROW', 'Bad row');
      return { ...dto, saved: true };
    });

    const [success, failed, skipped] = await common.import(
      importFile,
      [{ id: 'ok' }, { id: 'dup' }, { id: 'bad' }],
      undefined,
    );

    expect(success).toEqual([{ index: 0, data: { id: 'ok', saved: true } }]);
    expect(skipped).toEqual([{ index: 1, reason: 'DUPLICATE' }]);
    expect(failed).toEqual([
      {
        index: 2,
        error: [
          {
            errorCode: 'ServiceError',
            errorMessage: 'Bad row',
            rowNumber: 3,
            uniqueValue: '',
          },
        ],
      },
    ]);
  });

  it("records an error thrown by transform() as that row's failure", async () => {
    const importableFn = jest.fn(async (dto) => ({ ...dto, saved: true }));
    const common = makeCommon(importableFn, (dto) => {
      if (dto.id === 'no-amount') {
        throw new ServiceError('AMOUNT_MISSING', 'Give the row an amount.');
      }
      if (dto.id === 'boom') throw new TypeError('unexpected');
      return dto;
    });

    const [success, failed, skipped] = await common.import(
      importFile,
      [{ id: 'ok' }, { id: 'no-amount' }, { id: 'boom' }],
      undefined,
    );

    expect(success).toEqual([{ index: 0, data: { id: 'ok', saved: true } }]);
    expect(skipped).toEqual([]);
    expect([...failed].sort((a, b) => a.index - b.index)).toEqual([
      {
        index: 1,
        error: [
          {
            errorCode: 'ServiceError',
            errorMessage: 'Give the row an amount.',
            rowNumber: 2,
            uniqueValue: '',
          },
        ],
      },
      {
        index: 2,
        error: [
          {
            errorCode: 'UnknownError',
            errorMessage: 'Unknown error occurred',
            rowNumber: 3,
            uniqueValue: '',
          },
        ],
      },
    ]);
    expect(importableFn).toHaveBeenCalledTimes(1);
  });
});
