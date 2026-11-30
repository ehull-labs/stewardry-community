export const TaxRateMeta = {
  defaultFilterField: 'name',
  defaultSort: {
    sortField: 'name',
    sortOrder: 'ASC',
  },
  exportable: true,
  importable: false,
  print: {
    pageTitle: 'Tax Rates',
  },
  fields: {
    name: {
      name: 'tax_rate.field.name',
      column: 'name',
      fieldType: 'text',
    },
    code: {
      name: 'tax_rate.field.code',
      column: 'code',
      fieldType: 'text',
    },
    rate: {
      name: 'tax_rate.field.rate',
      column: 'rate',
      fieldType: 'number',
    },
    description: {
      name: 'tax_rate.field.description',
      column: 'description',
      fieldType: 'text',
    },
    active: {
      name: 'tax_rate.field.active',
      column: 'active',
      fieldType: 'boolean',
    },
  },
  columns: {
    name: {
      name: 'tax_rate.field.name',
      type: 'text',
    },
    code: {
      name: 'tax_rate.field.code',
      type: 'text',
    },
    rate: {
      name: 'tax_rate.field.rate',
      type: 'text',
      accessor: 'rateFormatted',
    },
    description: {
      name: 'tax_rate.field.description',
      type: 'text',
      printable: false,
    },
    active: {
      name: 'tax_rate.field.active',
      type: 'boolean',
    },
  },
};
