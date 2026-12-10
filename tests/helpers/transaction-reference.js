import { join } from 'node:path';
import { TRANSACTION_REFERENCE_DIRECTORY } from '../../contract/transaction-reference.js';
import { transactionReferenceAssets } from '../../scripts/build/transaction-reference-files.js';
import { readTransactionReference } from '../../scripts/transaction-reference/reference-files.js';
import { createTransactionReferenceClient } from '../../src/features/transactions/services/transaction-reference-client.js';

export const TRANSACTION_REFERENCE_PATH = join(process.cwd(), TRANSACTION_REFERENCE_DIRECTORY);
export const TRANSACTION_BASE_URL = '/reference-data/transactions/';

export function readProjectTransactionReference() {
  return readTransactionReference(TRANSACTION_REFERENCE_PATH);
}

export function createTransactionReferenceFetch({ requests = [] } = {}) {
  const assets = transactionReferenceAssets(TRANSACTION_REFERENCE_PATH);
  return async (url) => {
    requests.push(url);
    const asset = assets.get(decodeURIComponent(url.slice(1)));
    return {
      ok: Boolean(asset),
      status: asset ? 200 : 404,
      json: async () => JSON.parse(asset.source),
    };
  };
}

export function createTestTransactionClient(options) {
  return createTransactionReferenceClient({
    baseUrl: TRANSACTION_BASE_URL,
    fetchImplementation: createTransactionReferenceFetch(options),
  });
}
