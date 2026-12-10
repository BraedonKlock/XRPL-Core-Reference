import {
  TRANSACTION_REFERENCE_FILES,
  transactionEntryFileSchema,
  transactionReferenceIndexSchema,
} from '../../../../contract/transaction-reference.js';

export const TRANSACTION_ENTRY_KINDS = Object.freeze({
  transactionType: TRANSACTION_REFERENCE_FILES.typesDirectory,
  pseudoTransaction: TRANSACTION_REFERENCE_FILES.pseudoTransactionsDirectory,
});

export class TransactionReferenceError extends Error {
  constructor(message, { url, cause, status } = {}) {
    super(message, { cause });
    this.name = 'TransactionReferenceError';
    this.url = url ?? null;
    this.status = status ?? null;
  }
}

export function createTransactionReferenceClient({
  baseUrl,
  fetchImplementation = globalThis.fetch.bind(globalThis),
}) {
  const cache = new Map();

  const fetchJson = async (relativePath, schema) => {
    const url = `${baseUrl}${relativePath}`;
    let response;
    try {
      response = await fetchImplementation(url);
    } catch (cause) {
      throw new TransactionReferenceError(`Could not reach ${url}`, { url, cause });
    }
    if (!response.ok) {
      throw new TransactionReferenceError(`Request for ${url} failed with HTTP ${response.status}`, {
        url,
        status: response.status,
      });
    }
    let body;
    try {
      body = await response.json();
    } catch (cause) {
      throw new TransactionReferenceError(`${url} is not valid JSON`, { url, cause });
    }
    const result = schema.safeParse(body);
    if (!result.success) {
      throw new TransactionReferenceError(`${url} does not match the transaction reference contract`, {
        url,
      });
    }
    return result.data;
  };

  const memoize = (key, load) => {
    if (!cache.has(key)) {
      const pending = load();
      pending.catch(() => cache.delete(key));
      cache.set(key, pending);
    }
    return cache.get(key);
  };

  const loadIndex = () =>
    memoize('index', () => fetchJson(TRANSACTION_REFERENCE_FILES.index, transactionReferenceIndexSchema));

  const loadEntry = (kind, name) =>
    memoize(`${kind}:${name}`, () =>
      fetchJson(
        `${TRANSACTION_ENTRY_KINDS[kind]}/${encodeURIComponent(name)}.json`,
        transactionEntryFileSchema,
      ),
    );

  return { loadIndex, loadEntry };
}
