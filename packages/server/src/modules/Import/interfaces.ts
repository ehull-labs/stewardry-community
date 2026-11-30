import { IModelMetaField2 } from '@/interfaces/Model';
import { ImportModelShape } from './models/Import';

export interface ImportMappingAttr {
  from: string;
  to: string;
  group?: string;
  dateFormat?: string;
}

export interface ImportValidationError {
  index: number;
  property: string;
  constraints: Record<string, string>;
}

export type ResourceMetaFieldsMap = { [key: string]: IModelMetaField2 };

export interface ImportInsertError {
  rowNumber: number;
  errorCode: string;
  errorMessage: string;
}

export interface ImportFileUploadPOJO {
  import: {
    importId: string;
    resource: string;
  };
  sheetColumns: string[];
  resourceColumns: {
    key: string;
    name: string;
    required?: boolean;
    hint?: string;
  }[];
}

export interface ImportFileMapPOJO {
  import: {
    importId: string;
    resource: string;
  };
}

/**
 * Something about the file as a whole the user should see before importing,
 * which doesn't stop the import (e.g. a bank statement's running balance not
 * adding up). `rowNumber` is the line it's about, if any.
 */
export interface ImportWarning {
  rowNumber: number | null;
  message: string;
}

/** What an importable has to say about the whole file before it's imported. */
export interface ImportFileCheck {
  warnings: ImportWarning[];
  /** Plain facts about the file, e.g. its opening and closing balance. */
  notes: string[];
}

export interface ImportFilePreviewPOJO {
  resource: string;
  createdCount: number;
  /** Rows not created: the failed rows plus the ones the importable skipped. */
  skippedCount: number;
  /** Rows the importable skipped on purpose, e.g. bank transactions already imported. */
  skippedDuplicatesCount: number;
  totalCount: number;
  errorsCount: number;
  errors: ImportInsertError[];
  unmappedColumns: string[];
  unmappedColumnsCount: number;
  warnings: ImportWarning[];
  notes: string[];
}

export interface ImportOperSuccess {
  data: unknown;
  index: number;
}

export interface ImportOperError {
  error: ImportInsertError[];
  index: number;
}

/** A row the importable left out on purpose (see ImportRowSkipped). */
export interface ImportOperSkipped {
  reason: string;
  index: number;
}

export interface ImportableContext {
  import: ImportModelShape;
  rowIndex: number;
}

export const ImportDateFormats = [
  'yyyy-MM-dd',
  'dd.MM.yy',
  'MM/dd/yy',
  'dd/MMM/yyyy',
];

export interface IImportFileCommitedEventPayload {
  importId: string;
  meta: ImportFilePreviewPOJO;
}
