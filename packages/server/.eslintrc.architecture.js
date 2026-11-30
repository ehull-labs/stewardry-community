/*
 * Module-shape rules, checked in CI independently of the main lint (whose
 * baseline is not yet clean). See CLAUDE.md, "Server module anatomy".
 *
 * Controllers are a thin HTTP layer: they call the module's `*Application`
 * façade, never a command, query or other service directly.
 *
 * `legacyControllers` are the files that broke the rule before it was
 * enforced. Remove a file from the list when it is brought in line; never
 * add to it.
 */
const legacyControllers = [
  'src/modules/AuditLogs/AuditLogs.controller.ts',
  'src/modules/Auth/Auth.controller.ts',
  'src/modules/Auth/AuthApiKeyCurrent.controller.ts',
  'src/modules/Auth/Authed.controller.ts',
  'src/modules/Auth/desktop/DesktopSignIn.controller.ts',
  'src/modules/Auth/security/AuthSecurity.controller.ts',
  'src/modules/BankingPlaid/BankingPlaidWebhooks.controller.ts',
  'src/modules/BillLandedCosts/LandedCost.controller.ts',
  'src/modules/BillPayments/BillPayments.controller.ts',
  'src/modules/CompaniesHouse/CompaniesHouse.controller.ts',
  'src/modules/Contacts/Contacts.controller.ts',
  'src/modules/CreditNotesApplyInvoice/CreditNotesApplyInvoice.controller.ts',
  'src/modules/Dashboard/Dashboard.controller.ts',
  'src/modules/EE/AuditLogs/AuditLogs.controller.ts',
  'src/modules/InventoryCost/InventoryCost.controller.ts',
  'src/modules/Miscellaneous/Miscellaneous.controller.ts',
  'src/modules/Organization/Organization.controller.ts',
  'src/modules/TransactionsLocking/TransactionsLocking.controller.ts',
  'src/modules/Views/Views.controller.ts',
  'src/modules/ee/Workspaces/Workspaces.controller.ts',
];

module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: { sourceType: 'module' },
  rules: {},
  overrides: [
    {
      files: ['src/modules/**/*.controller.ts'],
      excludedFiles: legacyControllers,
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: [
                  '*/commands/*',
                  '*/command/*',
                  '*/queries/*',
                  '*/query/*',
                  '*.service',
                  '!*Application.service',
                  '!*.application',
                ],
                message:
                  'Controllers call the module\'s *Application façade, not a command, query or service directly (CLAUDE.md, "Server module anatomy").',
              },
            ],
          },
        ],
      },
    },
  ],
};
