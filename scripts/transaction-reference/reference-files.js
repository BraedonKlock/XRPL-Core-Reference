import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  commonFieldsFileSchema,
  pseudoTransactionsFileSchema,
  resultCodesFileSchema,
  TRANSACTION_REFERENCE_FILES,
  transactionReferenceSourceSchema,
  transactionTypesFileSchema,
} from '../../contract/transaction-reference.js';

const REFERENCE_PARTS = Object.freeze([
  ['source', TRANSACTION_REFERENCE_FILES.source, transactionReferenceSourceSchema],
  ['transactionTypes', TRANSACTION_REFERENCE_FILES.transactionTypes, transactionTypesFileSchema],
  ['pseudoTransactions', TRANSACTION_REFERENCE_FILES.pseudoTransactions, pseudoTransactionsFileSchema],
  ['commonFields', TRANSACTION_REFERENCE_FILES.commonFields, commonFieldsFileSchema],
  ['resultCodes', TRANSACTION_REFERENCE_FILES.resultCodes, resultCodesFileSchema],
]);

function describeIssues(error) {
  return error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
    .join('; ');
}

export function readJsonFile(path) {
  if (!existsSync(path)) {
    throw new Error(`${path} does not exist`);
  }
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`${path} is not valid JSON: ${error.message}`, { cause: error });
  }
}

export function readRawTransactionReference(directory) {
  return Object.fromEntries(
    REFERENCE_PARTS.map(([key, file]) => {
      const path = join(directory, file);
      return [key, existsSync(path) ? readJsonFile(path) : null];
    }),
  );
}

export function readTransactionReference(directory) {
  return Object.fromEntries(
    REFERENCE_PARTS.map(([key, file, schema]) => {
      const path = join(directory, file);
      const result = schema.safeParse(readJsonFile(path));
      if (!result.success) {
        throw new Error(
          `${path} does not match the transaction reference contract: ${describeIssues(result.error)}`,
        );
      }
      return [key, result.data];
    }),
  );
}

function summaryOf({ name, description, docUrl, requiredAmendment }) {
  return { name, description, docUrl, requiredAmendment };
}

export function transactionReferenceIndex(reference) {
  return {
    source: reference.source,
    transactionTypes: reference.transactionTypes.entries.map(summaryOf),
    pseudoTransactions: reference.pseudoTransactions.entries.map(summaryOf),
    commonFields: reference.commonFields,
    resultCodes: reference.resultCodes,
  };
}

export function transactionReferenceOutputs(reference) {
  const entryFile = (directory, entry) => [
    `${directory}/${entry.name}.json`,
    { source: reference.source, entry },
  ];
  return new Map([
    [TRANSACTION_REFERENCE_FILES.index, transactionReferenceIndex(reference)],
    ...reference.transactionTypes.entries.map((entry) =>
      entryFile(TRANSACTION_REFERENCE_FILES.typesDirectory, entry),
    ),
    ...reference.pseudoTransactions.entries.map((entry) =>
      entryFile(TRANSACTION_REFERENCE_FILES.pseudoTransactionsDirectory, entry),
    ),
  ]);
}
