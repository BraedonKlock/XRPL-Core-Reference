import {
  commonFieldUrl,
  pseudoTransactionUrl,
  resultCodeUrl,
  transactionTypeUrl,
} from '../../../config/routes.js';

export const TRANSACTION_ENTRY_LABELS = Object.freeze({
  transactionType: 'transaction type',
  pseudoTransaction: 'pseudo-transaction',
  commonField: 'common field',
  resultCode: 'result code',
});

function searchEntry({ path, name, kind, brief }) {
  return {
    path,
    name,
    qualifiedName: name,
    kind,
    kindLabel: TRANSACTION_ENTRY_LABELS[kind],
    scope: null,
    brief,
  };
}

export function transactionSearchEntriesOf(index) {
  return [
    ...index.transactionTypes.map((entry) =>
      searchEntry({
        path: transactionTypeUrl(entry.name),
        name: entry.name,
        kind: 'transactionType',
        brief: entry.description,
      }),
    ),
    ...index.pseudoTransactions.map((entry) =>
      searchEntry({
        path: pseudoTransactionUrl(entry.name),
        name: entry.name,
        kind: 'pseudoTransaction',
        brief: entry.description,
      }),
    ),
    ...index.commonFields.entries.map((entry) =>
      searchEntry({
        path: commonFieldUrl(entry.name),
        name: entry.name,
        kind: 'commonField',
        brief: entry.description,
      }),
    ),
    ...index.resultCodes.entries.map((entry) =>
      searchEntry({
        path: resultCodeUrl(entry.code),
        name: entry.code,
        kind: 'resultCode',
        brief: entry.description,
      }),
    ),
  ];
}
