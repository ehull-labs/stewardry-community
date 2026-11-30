import { tenantDatabaseName } from './tenant-database-name';

describe('tenantDatabaseName', () => {
  it('uses the configured prefix and the same safe identifier rules everywhere', () => {
    expect(tenantDatabaseName('stewardry_tenant_', 'abc-123')).toBe(
      'stewardry_tenant_abc123',
    );
  });

  it('preserves the established default name shape', () => {
    expect(tenantDatabaseName('bigcapital_tenant_', 'abc123')).toBe(
      'bigcapital_tenant_abc123',
    );
  });
});
