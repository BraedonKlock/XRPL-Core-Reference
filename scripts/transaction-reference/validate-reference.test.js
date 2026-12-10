import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PROJECT_PATHS } from '../documentation/config/pipeline-config.js';
import { TRANSACTION_REFERENCE_PATH } from '../../tests/helpers/transaction-reference.js';
import { validateTransactionReference } from './validate-reference.js';

const DATA_DIRECTORY = PROJECT_PATHS.datasetOutputDirectory;
const copies = [];

function copyReference(change) {
  const directory = mkdtempSync(join(tmpdir(), 'xcr-txref-'));
  copies.push(directory);
  cpSync(TRANSACTION_REFERENCE_PATH, directory, { recursive: true });
  const path = join(directory, 'transaction-types.json');
  const data = JSON.parse(readFileSync(path, 'utf8'));
  change(data);
  writeFileSync(path, JSON.stringify(data));
  return directory;
}

const validate = (referenceDirectory) =>
  validateTransactionReference({ referenceDirectory, dataDirectory: DATA_DIRECTORY });

afterEach(() => {
  copies.splice(0).forEach((directory) => rmSync(directory, { recursive: true, force: true }));
});

describe('validateTransactionReference', () => {
  it('accepts the committed reference with the documented counts', () => {
    const result = validate(TRANSACTION_REFERENCE_PATH);
    expect(result.errors).toEqual([]);
    expect(result.counts).toEqual({
      transactionTypes: 79,
      pseudoTransactions: 3,
      commonFields: 18,
      resultCodes: 156,
      examples: 87,
      normalizedExamples: 7,
    });
  });

  it('reports an example whose TransactionType does not match its entry', () => {
    const directory = copyReference((data) => {
      data.entries[0].examples[0].json = '{ "TransactionType": "Payment" }';
    });
    expect(validate(directory).errors).toEqual([
      expect.stringContaining(
        'AccountDelete: example "Example AccountDelete JSON" has TransactionType "Payment"',
      ),
    ]);
  });

  it('reports a C++ implementation that is not in the published dataset', () => {
    const directory = copyReference((data) => {
      data.entries[0].cppSymbol = 'xrpl::NoSuchTransactor';
    });
    expect(validate(directory).errors).toEqual([
      'Transaction type AccountDelete: xrpl::NoSuchTransactor is not in the published C++ dataset',
    ]);
  });

  it('rejects an example that is not valid JSON', () => {
    const directory = copyReference((data) => {
      data.entries[0].examples[0].json = '{ "TransactionType": "AccountDelete", }';
    });
    expect(() => validate(directory)).toThrow(/must be a JSON object/);
  });

  it('rejects an entry without a description', () => {
    const directory = copyReference((data) => {
      data.entries[0].description = '';
    });
    expect(() => validate(directory)).toThrow(/does not match the transaction reference contract/);
  });
});
