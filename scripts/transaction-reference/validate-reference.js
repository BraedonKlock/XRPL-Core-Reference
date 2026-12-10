import { join } from 'node:path';
import { DATASET_FILES, SOURCE_RELEASE } from '../../contract/constants.js';
import { RESULT_CODE_CATEGORIES } from '../../contract/transaction-reference.js';
import { readJsonFile, readTransactionReference } from './reference-files.js';

function publishedQualifiedNames(dataDirectory) {
  const pointer = readJsonFile(join(dataDirectory, DATASET_FILES.currentPointer));
  const manifest = readJsonFile(join(dataDirectory, pointer.manifest));
  const searchIndex = readJsonFile(join(dataDirectory, pointer.commitSha, manifest.files.searchIndex.path));
  const column = searchIndex.columns.indexOf('qualifiedName');
  return { commitSha: pointer.commitSha, names: new Set(searchIndex.rows.map((row) => row[column])) };
}

function duplicatesOf(values) {
  const seen = new Set();
  return [...new Set(values.filter((value) => (seen.has(value) ? true : (seen.add(value), false))))];
}

function checkTransactions(label, entries, qualifiedNames, errors) {
  for (const duplicate of duplicatesOf(entries.map((entry) => entry.name))) {
    errors.push(`${label}: ${duplicate} is listed more than once`);
  }
  for (const entry of entries) {
    for (const duplicate of duplicatesOf(entry.examples.map((example) => example.label))) {
      errors.push(`${label} ${entry.name}: the example label "${duplicate}" is used more than once`);
    }
    for (const example of entry.examples) {
      const transactionType = JSON.parse(example.json).TransactionType;
      if (transactionType !== entry.name) {
        errors.push(
          `${label} ${entry.name}: example "${example.label}" has TransactionType ${JSON.stringify(transactionType)}`,
        );
      }
    }
    for (const symbol of [entry.cppSymbol, entry.cppAliasOf]) {
      if (symbol && !qualifiedNames.has(symbol)) {
        errors.push(`${label} ${entry.name}: ${symbol} is not in the published C++ dataset`);
      }
    }
  }
}

function checkResultCodes(resultCodes, errors) {
  const prefixes = resultCodes.categories.map((category) => category.prefix);
  if (prefixes.join() !== RESULT_CODE_CATEGORIES.join()) {
    errors.push(`Result code categories must be ${RESULT_CODE_CATEGORIES.join(', ')} in that order`);
  }
  for (const duplicate of duplicatesOf(resultCodes.entries.map((entry) => entry.code))) {
    errors.push(`Result code ${duplicate} is listed more than once`);
  }
  for (const entry of resultCodes.entries) {
    if (!entry.code.startsWith(entry.category)) {
      errors.push(`Result code ${entry.code} is filed under ${entry.category}`);
    }
  }
}

export function validateTransactionReference({ referenceDirectory, dataDirectory }) {
  const reference = readTransactionReference(referenceDirectory);
  const errors = [];
  const { rippled } = reference.source;
  if (rippled.tag !== SOURCE_RELEASE.tag || rippled.commitSha !== SOURCE_RELEASE.commitSha) {
    errors.push(
      `source.json names rippled ${rippled.tag} (${rippled.commitSha}); the pinned release is ${SOURCE_RELEASE.tag} (${SOURCE_RELEASE.commitSha})`,
    );
  }
  const published = publishedQualifiedNames(dataDirectory);
  if (published.commitSha !== rippled.commitSha) {
    errors.push(
      `The published dataset is ${published.commitSha}, but source.json names ${rippled.commitSha}`,
    );
  }
  checkTransactions('Transaction type', reference.transactionTypes.entries, published.names, errors);
  checkTransactions('Pseudo-transaction', reference.pseudoTransactions.entries, published.names, errors);
  const allNames = [...reference.transactionTypes.entries, ...reference.pseudoTransactions.entries].map(
    (entry) => entry.name,
  );
  for (const duplicate of duplicatesOf(allNames)) {
    errors.push(`${duplicate} is both a transaction type and a pseudo-transaction`);
  }
  for (const duplicate of duplicatesOf(reference.commonFields.entries.map((entry) => entry.name))) {
    errors.push(`Common field ${duplicate} is listed more than once`);
  }
  checkResultCodes(reference.resultCodes, errors);
  return {
    errors,
    counts: {
      transactionTypes: reference.transactionTypes.entries.length,
      pseudoTransactions: reference.pseudoTransactions.entries.length,
      commonFields: reference.commonFields.entries.length,
      resultCodes: reference.resultCodes.entries.length,
      examples: [...reference.transactionTypes.entries, ...reference.pseudoTransactions.entries].reduce(
        (total, entry) => total + entry.examples.length,
        0,
      ),
      normalizedExamples: [...reference.transactionTypes.entries, ...reference.pseudoTransactions.entries]
        .flatMap((entry) => entry.examples)
        .filter((example) => example.normalizations.length > 0).length,
    },
  };
}
