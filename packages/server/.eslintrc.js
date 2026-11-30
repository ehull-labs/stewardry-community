module.exports = {
  parser: '@typescript-eslint/parser',
  parserOptions: {
    project: 'tsconfig.json',
    tsconfigRootDir: __dirname,
    sourceType: 'module',
  },
  plugins: ['@typescript-eslint/eslint-plugin'],
  extends: [
    'plugin:@typescript-eslint/recommended',
    'plugin:prettier/recommended',
  ],
  root: true,
  env: {
    node: true,
    jest: true,
  },
  ignorePatterns: ['.eslintrc.js'],
  rules: {
    '@typescript-eslint/interface-name-prefix': 'off',
    '@typescript-eslint/explicit-function-return-type': 'off',
    '@typescript-eslint/explicit-module-boundary-types': 'off',
    '@typescript-eslint/no-explicit-any': 'off',
    // A parameter that must be declared but is not read (a Nest `@Next()`
    // or a documented query) is named with a leading underscore.
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
  },
  overrides: [
    {
      // A tenant migration runs inside one organisation's database and learns
      // about the organisation only from what it is handed. Reaching into the
      // system database (its config, its tables, its models) ties the
      // migration to that database's name and casing and to code that moves on.
      files: ['src/database/tenant/migrations/**'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: [
                  '**/common/config/system-database',
                  '**/database/system/**',
                  '**/modules/System/**',
                  '**/modules/TenantDBManager/**',
                ],
                message:
                  'A tenant migration must not reach the system database. Take what it needs about the organisation from the migration context, `up(knex, context)` (src/database/tenant/TenantMigrationContext.ts), adding a field there if needed.',
              },
            ],
          },
        ],
        'no-restricted-syntax': [
          'error',
          ...[
            'Literal[value=/bigcapital_system|(^|[\\s.`])tenants(_metadata)?([\\s`]|$)/i]',
            'TemplateElement[value.raw=/bigcapital_system|(^|[\\s.`])tenants(_metadata)?([\\s`]|$)/i]',
            "MemberExpression[object.property.name='env'][property.name=/^SYSTEM_DB_/]",
          ].map((selector) => ({
            selector,
            message:
              'A tenant migration must not query the system database (its name, TENANTS or TENANTS_METADATA). Take what it needs about the organisation from the migration context, `up(knex, context)` (src/database/tenant/TenantMigrationContext.ts), adding a field there if needed.',
          })),
        ],
      },
    },
  ],
};
