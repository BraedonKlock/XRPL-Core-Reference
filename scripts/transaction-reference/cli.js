#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { SOURCE_RELEASE } from '../../contract/constants.js';
import {
  TRANSACTION_REFERENCE_DIRECTORY,
  TRANSACTION_REFERENCE_FILES,
} from '../../contract/transaction-reference.js';
import { importTransactionReference } from './import-docs.js';
import { readRawTransactionReference } from './reference-files.js';
import { validateTransactionReference } from './validate-reference.js';

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const log = (message) => console.log(`[txref] ${message}`);

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function runImport(values, referenceDirectory) {
  if (!values.docs) {
    throw new Error('Pass --docs with the path of an xrpl-dev-portal checkout');
  }
  const imported = importTransactionReference({
    docsDirectory: resolve(values.docs),
    rippledDirectory: resolve(values.rippled ?? join(PROJECT_ROOT, '.cache', 'rippled')),
    rippledRelease: SOURCE_RELEASE,
    docsOverrides: { commitSha: values['docs-commit'], committedAt: values['docs-committed-at'] },
    existing: readRawTransactionReference(referenceDirectory),
    importedOn: new Date().toISOString().slice(0, 10),
  });
  for (const key of ['source', 'transactionTypes', 'pseudoTransactions', 'commonFields', 'resultCodes']) {
    writeJson(join(referenceDirectory, TRANSACTION_REFERENCE_FILES[key]), imported[key]);
  }
  const missing = [
    ...imported.transactionTypes.entries,
    ...imported.pseudoTransactions.entries,
    ...imported.commonFields.entries,
    ...imported.resultCodes.entries,
    ...imported.resultCodes.categories,
  ].filter((entry) => !entry.description);
  log(
    `Imported ${imported.transactionTypes.entries.length} transaction types, ${imported.pseudoTransactions.entries.length} pseudo-transactions, ${imported.commonFields.entries.length} common fields and ${imported.resultCodes.entries.length} result codes`,
  );
  if (imported.undocumentedRippledTransactions.length > 0) {
    log(`In rippled but not documented on xrpl.org: ${imported.undocumentedRippledTransactions.join(', ')}`);
  }
  if (missing.length > 0) {
    log(`${missing.length} entries need a description before the reference validates`);
  }
}

function runValidate(values, referenceDirectory) {
  const result = validateTransactionReference({
    referenceDirectory,
    dataDirectory: resolve(values.data ?? join(PROJECT_ROOT, 'public', 'data')),
  });
  const { counts } = result;
  log(
    `Checked ${counts.transactionTypes} transaction types, ${counts.pseudoTransactions} pseudo-transactions, ${counts.commonFields} common fields, ${counts.resultCodes} result codes and ${counts.examples} JSON examples (${counts.normalizedExamples} normalized)`,
  );
  if (result.errors.length > 0) {
    result.errors.forEach((error) => console.error(`[txref] error: ${error}`));
    throw new Error(`The transaction reference failed validation with ${result.errors.length} errors`);
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    options: {
      reference: { type: 'string' },
      data: { type: 'string' },
      docs: { type: 'string' },
      rippled: { type: 'string' },
      'docs-commit': { type: 'string' },
      'docs-committed-at': { type: 'string' },
    },
  });
  const referenceDirectory = resolve(values.reference ?? join(PROJECT_ROOT, TRANSACTION_REFERENCE_DIRECTORY));
  const command = positionals[0] ?? 'validate';
  if (command === 'import') {
    runImport(values, referenceDirectory);
  } else if (command === 'validate') {
    runValidate(values, referenceDirectory);
  } else {
    throw new Error(`Unknown command ${command}; use import or validate`);
  }
}

main().catch((error) => {
  console.error(`[txref] ${error.message}`);
  process.exitCode = 1;
});
