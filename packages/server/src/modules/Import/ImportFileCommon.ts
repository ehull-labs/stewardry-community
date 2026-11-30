import * as bluebird from 'bluebird';
import * as R from 'ramda';
import { first } from 'lodash';
import { ImportFileDataValidator } from './ImportFileDataValidator';
import { Knex } from 'knex';
import {
  ImportInsertError,
  ImportOperError,
  ImportOperSkipped,
  ImportOperSuccess,
  ImportableContext,
} from './interfaces';
import { ImportRowSkipped } from './ImportRowSkipped';
import { getUniqueImportableValue, trimObject } from './_utils';
import { ResourceService } from '../Resource/ResourceService';
import { Injectable } from '@nestjs/common';
import { ServiceError } from '../Items/ServiceError';
import { ImportModelShape } from './models/Import';
import { ImportableRegistry } from './ImportableRegistry';

@Injectable()
export class ImportFileCommon {
  constructor(
    private readonly importFileValidator: ImportFileDataValidator,
    private readonly resource: ResourceService,
    private readonly importableRegistry: ImportableRegistry,
  ) {}

  /**
   * Imports the given parsed data to the resource storage through registered importable service.
   * @param {string} resourceName - Resource name.
   * @param {Record<string, any>} parsedData - Parsed data.
   * @param {Knex.Transaction} trx - Knex transaction.
   * @returns {Promise<[ImportOperSuccess[], ImportOperError[], ImportOperSkipped[]]>}
   */
  public async import(
    importFile: ImportModelShape,
    parsedData: Record<string, any>[],
    trx?: Knex.Transaction,
  ): Promise<[ImportOperSuccess[], ImportOperError[], ImportOperSkipped[]]> {
    const resourceFields = await this.resource.getResourceFields2(
      importFile.resource,
    );
    const importable = await this.importableRegistry.getImportable(
      importFile.resource,
    );
    const concurrency = importable.concurrency || 10;

    const success: ImportOperSuccess[] = [];
    const failed: ImportOperError[] = [];
    const skipped: ImportOperSkipped[] = [];

    const importAsync = async (objectDTO, index: number): Promise<void> => {
      const context: ImportableContext = {
        rowIndex: index,
        import: importFile,
      };
      const rowNumber = index + 1;
      const uniqueValue = getUniqueImportableValue(resourceFields, objectDTO);
      const errorContext = {
        rowNumber,
        uniqueValue,
      };
      // Records an error thrown by the importable (transform or import) as
      // the row's failure: a ServiceError keeps its message, anything else is
      // reported as unknown.
      const failRow = (err: unknown) => {
        const error: ImportInsertError[] = [
          err instanceof ServiceError
            ? {
                errorCode: 'ServiceError',
                errorMessage: err.message || err.errorType,
                ...errorContext,
              }
            : {
                errorCode: 'UnknownError',
                errorMessage: 'Unknown error occurred',
                ...errorContext,
              },
        ];
        failed.push({ index, error });
      };
      let transformedDTO;
      try {
        transformedDTO = importable.transform(objectDTO, context);
      } catch (err) {
        failRow(err);
        return;
      }
      try {
        // Validate the DTO object before passing it to the service layer.
        await this.importFileValidator.validateData(
          resourceFields,
          transformedDTO,
        );
        try {
          // Run the importable function and listen to the errors.
          const data = await importable.importable(transformedDTO, trx);
          success.push({ index, data });
        } catch (err) {
          if (err instanceof ImportRowSkipped) {
            skipped.push({ index, reason: err.reason });
          } else {
            failRow(err);
          }
        }
      } catch (errors) {
        const error = errors.map((er) => ({ ...er, ...errorContext }));
        failed.push({ index, error });
      }
    };
    await bluebird.map(parsedData, importAsync, { concurrency });

    return [success, failed, skipped];
  }

  /**
   *
   * @param {string} resourceName
   * @param {Record<string, any>} params
   */
  public async validateParamsSchema(
    resourceName: string,
    params: Record<string, any>,
  ) {
    const importable =
      await this.importableRegistry.getImportable(resourceName);
    const yupSchema = importable.paramsValidationSchema();

    try {
      await yupSchema.validate(params, { abortEarly: false });
    } catch (validationError) {
      const errors = validationError.inner.map((error) => ({
        errorCode: 'ParamsValidationError',
        errorMessage: error.errors,
      }));
      throw errors;
    }
  }

  /**
   *
   * @param {string} resourceName
   * @param {Record<string, any>} params
   */
  public async validateParams(
    resourceName: string,
    params: Record<string, any>,
  ) {
    const importable =
      await this.importableRegistry.getImportable(resourceName);

    await importable.validateParams(params);
  }

  /**
   *
   * @param {string} resourceName
   * @param {Record<string, any>} params
   * @returns
   */
  public async transformParams(
    resourceName: string,
    params: Record<string, any>,
  ) {
    const importable =
      await this.importableRegistry.getImportable(resourceName);

    return importable.transformParams(params);
  }

  /**
   * Asks the importable for a ready-made column mapping for the uploaded
   * file's columns; undefined when the user has to map them.
   * @param {string} resourceName
   * @param {string[]} sheetColumns
   */
  public async autoMapping(resourceName: string, sheetColumns: string[]) {
    const importable =
      await this.importableRegistry.getImportable(resourceName);

    return importable.autoMapping(sheetColumns);
  }

  /**
   * Retrieves the sheet columns from the given sheet data.
   * @param {unknown[]} json
   * @returns {string[]}
   */
  public parseSheetColumns(json: unknown[]): string[] {
    return R.compose(Object.keys, trimObject, first)(json);
  }
}
