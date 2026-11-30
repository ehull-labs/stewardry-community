import { auditRoutes } from './route-permissions.audit';

/**
 * Every signed-in route has to say who may call it: a role permission that a
 * guard enforces, or `@WithoutRolePermission(reason)`. Otherwise a person with
 * a limited role could reach it straight through the API, whatever the webapp
 * hides (#80).
 */
describe('route permissions', () => {
  const routes = auditRoutes();
  const describeRoute = (r: (typeof routes)[number]) =>
    `${r.method} ${r.path} (${r.file} ${r.handler})`;

  it('finds the routes', () => {
    expect(routes.length).toBeGreaterThan(300);
  });

  it('gives every signed-in route a role permission or a reason it has none', () => {
    const unprotected = routes
      .filter((r) => r.protection.kind === 'unprotected')
      .map(
        (r) =>
          `${describeRoute(r)}: ${r.protection.kind === 'unprotected' && r.protection.detail}`,
      );

    expect(unprotected).toEqual([]);
  });

  it.each([
    ['GET', '/banking/transactions/', 'View', 'Cashflow'],
    ['GET', '/banking/uncategorized/accounts/:accountId', 'View', 'Cashflow'],
    ['GET', '/banking/rules/', 'View', 'Cashflow'],
    ['GET', '/sale-receipts/', 'View', 'SaleReceipt'],
    ['GET', '/sale-receipts/:id', 'View', 'SaleReceipt'],
    ['GET', '/payments-received/:id/edit-page', 'View', 'PaymentReceive'],
    ['GET', '/landed-cost/transactions', 'View', 'Bill'],
    ['GET', '/inventory-cost/items', 'View', 'Item'],
    ['GET', '/users/', 'Mutate', 'Preferences'],
    ['GET', '/import/:import_id/preview', 'Mutate', 'Preferences'],
  ])('%s %s needs %s %s', (method, path, ability, subject) => {
    const route = routes.find((r) => r.method === method && r.path === path);

    expect(route?.protection).toEqual({
      kind: 'permission',
      permission: { ability, subject },
    });
  });
});
