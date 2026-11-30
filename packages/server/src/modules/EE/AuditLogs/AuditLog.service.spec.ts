import { AuditLogService } from './AuditLog.service';

/**
 * Builds the service over a model double that records what was inserted.
 * @returns {{ service: AuditLogService; inserted: any[] }}
 */
function serviceDouble() {
  const inserted: any[] = [];
  const query = () => ({
    insert: async (row: any) => {
      inserted.push(row);
      return row;
    },
  });
  const model = () => ({ query });
  const cls = { get: () => null };
  const service = new AuditLogService(
    cls as any,
    model as any,
    (() => ({})) as any,
  );

  return { service, inserted };
}

describe('AuditLogService.record', () => {
  // Route params reach the domain events as strings when the handler has no
  // `ParseIntPipe`; the model schema demands an integer and the row is written
  // inside the business transaction, so the string used to roll the delete
  // back (GlitchTip issue 7, `DELETE /api/manual-journals/1001`).
  it('coerces a numeric string subject id to an integer', async () => {
    const { service, inserted } = serviceDouble();

    await service.record({
      action: 'deleted',
      subject: 'ManualJournal',
      subjectId: '1001' as unknown as number,
    });
    expect(inserted[0].subjectId).toBe(1001);
  });

  it('keeps an integer subject id as it is', async () => {
    const { service, inserted } = serviceDouble();

    await service.record({ action: 'created', subject: 'Bill', subjectId: 42 });
    expect(inserted[0].subjectId).toBe(42);
  });

  it.each([undefined, null, '', 'abc', 1.5])(
    'stores %p as null rather than failing the business change',
    async (subjectId) => {
      const { service, inserted } = serviceDouble();

      await service.record({
        action: 'edited',
        subject: 'Expense',
        subjectId: subjectId as any,
      });
      expect(inserted[0].subjectId).toBeNull();
    },
  );
});
