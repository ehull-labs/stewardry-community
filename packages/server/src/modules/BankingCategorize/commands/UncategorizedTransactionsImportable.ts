import { Inject, Injectable } from '@nestjs/common';
import { Knex } from 'knex';
import * as yup from 'yup';
import * as uniqid from 'uniqid';
import { omit } from 'lodash';
import { Importable } from '../../Import/Importable';
import { CreateUncategorizedTransactionService } from './CreateUncategorizedTransaction.service';
import {
  ImportFileCheck,
  ImportMappingAttr,
  ImportableContext,
} from '../../Import/interfaces';
import { ImportModelShape } from '../../Import/models/Import';
import {
  StatementBalanceLine,
  checkRunningBalance,
} from '../../BankingTransactions/utils/checkRunningBalance';
import { ImportRowSkipped } from '../../Import/ImportRowSkipped';
import { OFX_COLUMNS } from '../../Import/parsers/ofx.utils';
import { BankTransactionsSampleData } from '../../BankingTransactions/constants';
import { Account } from '@/modules/Accounts/models/Account.model';
import { CreateUncategorizedTransactionDTO } from '../types/BankingCategorize.types';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { ImportableService } from '../../Import/decorators/Import.decorator';
import { UncategorizedBankTransaction } from '../../BankingTransactions/models/UncategorizedBankTransaction';
import { parseBankAmount } from '../../BankingTransactions/utils/parseBankAmount';
import { parseBankDate } from '../../BankingTransactions/utils/parseBankDate';
import { ServiceError } from '@/modules/Items/ServiceError';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';

/**
 * A sheet row after column mapping: the DTO plus the columns that are read
 * but not stored as they are (the two paid columns and the balance).
 */
type ImportedBankTransactionRow = Omit<
  CreateUncategorizedTransactionDTO,
  'amount'
> & {
  amount?: string | number;
  paidIn?: string | number;
  paidOut?: string | number;
  balance?: string | number;
};

/** The longest statement type kept; the column holds 100 characters. */
const STATEMENT_TYPE_MAX_LENGTH = 100;

/** 1234.5 as "1,234.50", for the preview's messages. */
const formatMoney = (value: number) =>
  value.toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/**
 * Derives the signed amount (positive = money in) from a signed `amount` or
 * from `paidIn` / `paidOut`. Throws a `ServiceError` when the row gives
 * neither, both, or a value that is not a number.
 */
const deriveAmount = (
  amount: string | number | undefined,
  paidIn: string | number | undefined,
  paidOut: string | number | undefined,
): number => {
  const signed = parseBankAmount(amount);
  const moneyIn = parseBankAmount(paidIn);
  const moneyOut = parseBankAmount(paidOut);

  const hasSigned = signed !== undefined;
  const hasPaid = moneyIn !== undefined || moneyOut !== undefined;

  if (hasSigned && hasPaid) {
    throw new ServiceError(
      'BANK_TRANSACTION_AMOUNT_AMBIGUOUS',
      'Use either Amount or Paid in / Paid out, not both.',
    );
  }
  if (!hasSigned && !hasPaid) {
    throw new ServiceError(
      'BANK_TRANSACTION_AMOUNT_MISSING',
      'Map either Amount or Paid in / Paid out and give the row a value.',
    );
  }
  if ([signed, moneyIn, moneyOut].some((v) => Number.isNaN(v))) {
    throw new ServiceError(
      'BANK_TRANSACTION_AMOUNT_INVALID',
      'Amount, Paid in and Paid out must be numbers.',
    );
  }
  if (hasSigned) {
    return signed;
  }
  // A debit column written as a negative still means money out.
  return (moneyIn ?? 0) - Math.abs(moneyOut ?? 0);
};

/** How a parsed OFX statement's columns map onto the transaction fields. */
const OFX_MAPPING: ImportMappingAttr[] = [
  { from: 'Date', to: 'date' },
  { from: 'Payee', to: 'payee' },
  { from: 'Description', to: 'description' },
  { from: 'Reference No.', to: 'referenceNo' },
  { from: 'Amount', to: 'amount' },
  { from: 'FITID', to: 'fitId' },
  { from: 'Currency', to: 'currencyCode' },
];

@Injectable()
@ImportableService({ name: UncategorizedBankTransaction.name })
export class UncategorizedTransactionsImportable extends Importable {
  constructor(
    private readonly createUncategorizedTransaction: CreateUncategorizedTransactionService,

    @Inject(Account.name)
    private readonly accountModel: TenantModelProxy<typeof Account>,

    @Inject(UncategorizedBankTransaction.name)
    private readonly uncategorizedBankTransactionModel: TenantModelProxy<
      typeof UncategorizedBankTransaction
    >,

    private readonly tenancyContext: TenancyContext,
  ) {
    super();
  }

  /**
   * Rows go in one at a time so a FITID repeated within the same file is
   * found by the lookup (inside the import transaction) and skipped.
   */
  public get concurrency() {
    return 1;
  }

  /**
   * A parsed OFX statement always has the same columns, so it is mapped at
   * upload and the wizard can go straight to preview.
   */
  public autoMapping(sheetColumns: string[]): ImportMappingAttr[] | undefined {
    const isOfx =
      sheetColumns.length === OFX_COLUMNS.length &&
      OFX_COLUMNS.every((column, i) => sheetColumns[i] === column);

    return isOfx ? OFX_MAPPING : undefined;
  }

  /**
   * Passing the sheet DTO to create uncategorized transaction.
   *
   * A row carrying a bank transaction id (OFX FITID) that is already stored
   * for the account is skipped, so re-uploading an overlapping statement
   * never duplicates transactions.
   *
   * Every line is stored in its account's currency (the organisation's base
   * currency for an account without one). A line whose statement names a
   * different currency is refused rather than imported as if it matched.
   * @param {CreateUncategorizedTransactionDTO,} createDTO
   * @param {Knex.Transaction} trx
   */
  public async importable(
    createDTO: CreateUncategorizedTransactionDTO,
    trx?: Knex.Transaction,
  ) {
    if (createDTO.fitId) {
      const existing = await this.uncategorizedBankTransactionModel()
        .query(trx)
        .findOne({ accountId: createDTO.accountId, fitId: createDTO.fitId });

      if (existing) {
        throw new ImportRowSkipped(
          'BANK_TRANSACTION_ALREADY_IMPORTED',
          `Transaction ${createDTO.fitId} is already imported.`,
        );
      }
    }
    const currencyCode = await this.accountCurrency(createDTO.accountId, trx);

    if (createDTO.currencyCode && createDTO.currencyCode !== currencyCode) {
      throw new ServiceError(
        'BANK_TRANSACTION_CURRENCY_MISMATCH',
        `This line is in ${createDTO.currencyCode} but the bank account is in ${currencyCode}.`,
      );
    }
    return this.createUncategorizedTransaction.create(
      { ...createDTO, currencyCode },
      trx,
    );
  }

  /** The bank account's currency, or the organisation's base currency. */
  private async accountCurrency(
    accountId: number,
    trx?: Knex.Transaction,
  ): Promise<string> {
    const account = await this.accountModel().query(trx).findById(accountId);

    if (account?.currencyCode) return account.currencyCode;

    const metadata = await this.tenancyContext.getTenantMetadata();
    return metadata?.baseCurrency;
  }

  /**
   * Transformes the DTO before validating and importing.
   *
   * Reads the money and date columns the way UK bank statements write them:
   * a signed `amount`, or separate `paidIn` / `paidOut` columns that derive
   * `amount = paidIn - paidOut`; dates in day-first formats. The paid columns
   * are never real columns and are always stripped before the insert.
   *
   * Throws a `ServiceError` when the row cannot yield an amount; the import
   * pipeline records it as that row's error.
   * @param {CreateUncategorizedTransactionDTO} createDTO
   * @param {ImportableContext} context
   * @returns {CreateUncategorizedTransactionDTO}
   */
  public transform(
    createDTO: ImportedBankTransactionRow,
    context?: ImportableContext,
  ): CreateUncategorizedTransactionDTO {
    const {
      paidIn,
      paidOut,
      fitId,
      currencyCode,
      statementType,
      ...withBalance
    } = createDTO;
    // The balance only feeds the preview's check; it is never stored.
    const rest = omit(withBalance, 'balance');
    const transformed: CreateUncategorizedTransactionDTO = {
      ...rest,
      date: parseBankDate(rest.date as string),
      amount: deriveAmount(rest.amount, paidIn, paidOut),
      accountId: context.import.paramsParsed.accountId,
      batch: context.import.paramsParsed.batch,
      // From the row's Currency column below, else from the account on import.
      currencyCode: undefined,
    };
    // An empty FITID column (CSV, or a bank that omits it) means no id.
    if (fitId) {
      transformed.fitId = String(fitId);
    }
    // The bank's own type for the line, kept as written.
    const type = statementType == null ? '' : String(statementType).trim();
    if (type) {
      transformed.statementType = type.slice(0, STATEMENT_TYPE_MAX_LENGTH);
    }
    // Likewise an empty Currency column; the account's currency fills it in.
    if (currencyCode && String(currencyCode).trim()) {
      transformed.currencyCode = String(currencyCode).trim().toUpperCase();
    }
    return transformed;
  }

  /**
   * With a Balance column mapped, checks that each line moves the running
   * balance by its own amount, which finds a line missing from or repeated
   * in the file. Lines without a readable amount and balance are left out of
   * the check (they fail import on their own). The preview shows the result;
   * it never stops the import.
   * @param {ImportedBankTransactionRow[]} rows
   * @param {ImportModelShape} _importFile
   * @returns {ImportFileCheck}
   */
  public checkFile(
    rows: ImportedBankTransactionRow[],
    _importFile: ImportModelShape,
  ): ImportFileCheck {
    const lines: StatementBalanceLine[] = [];
    rows.forEach((row, index) => {
      const balance = parseBankAmount(row.balance);
      if (balance === undefined || Number.isNaN(balance)) return;
      let amount: number;
      try {
        amount = deriveAmount(row.amount, row.paidIn, row.paidOut);
      } catch {
        return;
      }
      const date = parseBankDate(row.date as string);
      lines.push({
        rowNumber: index + 1,
        date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
        amount,
        balance,
      });
    });
    const check = checkRunningBalance(lines);
    if (!check) return { warnings: [], notes: [] };

    return {
      warnings: check.breaks.map((gap) => ({
        rowNumber: gap.rowNumber,
        message:
          `The balance on this line is ${formatMoney(gap.actual)}, but line ` +
          `${gap.previousRowNumber}'s balance plus this line's amount comes ` +
          `to ${formatMoney(gap.expected)}. A line may be missing or ` +
          `repeated between them.`,
      })),
      notes: [
        `Opening balance ${formatMoney(check.openingBalance)}, closing ` +
          `balance ${formatMoney(check.closingBalance)} (lines read ` +
          `${check.order === 'oldest_first' ? 'oldest first' : 'newest first'}).`,
        check.breaks.length === 0
          ? 'The running balance adds up on every line.'
          : `The running balance doesn't add up on ${check.breaks.length} ` +
            `line${check.breaks.length === 1 ? '' : 's'}.`,
      ],
    };
  }

  /**
   * Sample data used to download sample sheet.
   * @returns {Record<string, any>[]}
   */
  public sampleData(): Record<string, any>[] {
    return BankTransactionsSampleData;
  }

  // ------------------
  // # Params
  // ------------------
  /**
   * Params validation schema.
   * @returns {ValidationSchema[]}
   */
  public paramsValidationSchema() {
    return yup.object().shape({
      accountId: yup.number().required(),
    });
  }

  /**
   * Validates the params existance asyncly.
   * @param {number} tenantId -
   * @param {Record<string, any>} params -
   */
  public async validateParams(params: Record<string, any>): Promise<void> {
    if (params.accountId) {
      await this.accountModel()
        .query()
        .findById(params.accountId)
        .throwIfNotFound({});
    }
  }

  /**
   * Transforms the import params before storing them.
   * @param {Record<string, any>} parmas
   */
  public transformParams(parmas: Record<string, any>) {
    const batch = uniqid();

    return {
      ...parmas,
      batch,
    };
  }
}
