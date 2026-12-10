import { createLazySearchEngine } from '../../search/services/search-engine.js';
import { transactionSearchEntriesOf } from '../services/transaction-search-entries.js';
import { useTransactionIndex } from './useTransactionReference.js';

const enginesByIndex = new WeakMap();

export function transactionSearchEngineOf(index) {
  if (!enginesByIndex.has(index)) {
    enginesByIndex.set(
      index,
      createLazySearchEngine(() => transactionSearchEntriesOf(index)),
    );
  }
  return enginesByIndex.get(index);
}

export function useTransactionSearchEngine() {
  const index = useTransactionIndex();
  return index.status === 'ready' ? transactionSearchEngineOf(index.value) : null;
}
