import { Knex } from 'knex';
import * as Yup from 'yup';
import {
  ImportFileCheck,
  ImportMappingAttr,
  ImportableContext,
} from './interfaces';
import { ImportModelShape } from './models/Import';

export abstract class Importable {
  /**
   *
   * @param {number} tenantId
   * @param {any} createDTO
   * @param {Knex.Transaction} trx
   */
  public importable(_createDTO: any, _trx?: Knex.Transaction) {
    throw new Error(
      'The `importable` function is not defined in service importable.',
    );
  }

  /**
   * Transformes the DTO before passing it to importable and validation.
   * @param {Record<string, any>} createDTO
   * @param {ImportableContext} context
   * @returns {Record<string, any>}
   */
  public transform(
    createDTO: Record<string, any>,
    _context: ImportableContext,
  ) {
    return createDTO;
  }

  /**
   * Concurrency controlling of the importing process.
   * @returns {number}
   */
  public get concurrency() {
    return 10;
  }

  /**
   * A column mapping the upload step may store straight away, when the file's
   * columns are known in advance (a parsed OFX statement), so the wizard can
   * go to preview without the user mapping anything. Undefined means the
   * user maps the columns as usual.
   * @param {string[]} sheetColumns - The uploaded file's columns.
   * @returns {ImportMappingAttr[] | undefined}
   */
  public autoMapping(_sheetColumns: string[]): ImportMappingAttr[] | undefined {
    return undefined;
  }

  /**
   * Looks at the whole file before its rows are imported one by one, for
   * problems no single row shows (e.g. a gap in a running balance). The
   * preview shows what it finds; it never stops the import.
   * @param {Record<string, any>[]} rows - The mapped rows, before `transform`.
   * @param {ImportModelShape} importFile
   * @returns {ImportFileCheck}
   */
  public checkFile(
    _rows: Record<string, any>[],
    _importFile: ImportModelShape,
  ): ImportFileCheck {
    return { warnings: [], notes: [] };
  }

  /**
   * Retrieves the sample data of importable.
   * @returns {Array<any>}
   */
  public sampleData(): Array<any> {
    return [];
  }

  // ------------------
  // # Params
  // ------------------
  /**
   * Params Yup validation schema.
   * @returns {Yup.ObjectSchema<object, object>}
   */
  public paramsValidationSchema(): Yup.ObjectSchema<object, object> {
    return Yup.object().nullable();
  }

  /**
   * Validates the params of the importable service.
   * @param {Record<string, any>}
   * @returns {Promise<boolean>} - True means passed and false failed.
   */
  public async validateParams(_params: Record<string, any>): Promise<void> {}

  /**
   * Transformes the import params before storing them.
   * @param {Record<string, any>} parmas
   */
  public transformParams(parmas: Record<string, any>) {
    return parmas;
  }
}
