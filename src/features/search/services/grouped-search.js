import { symbolUrl } from '../../../config/routes.js';

export const SEARCH_GROUPS = Object.freeze({
  cpp: { id: 'cpp', label: 'C++ Reference', urlOf: (entry) => symbolUrl(entry.path) },
  transactions: { id: 'transactions', label: 'Transaction Reference', urlOf: (entry) => entry.path },
});

export function groupedSearch({
  cppEngine,
  transactionEngine,
  query,
  options = {},
  transactionLimit,
  limitsWhenBothMatch = null,
}) {
  const cpp = cppEngine.search(query, options);
  const transactions = transactionEngine
    ? transactionEngine.search(query, { ...options, limit: transactionLimit ?? options.limit })
    : { total: 0, results: [] };
  const bothMatch = cpp.results.length > 0 && transactions.results.length > 0;
  const limits = bothMatch && limitsWhenBothMatch ? limitsWhenBothMatch : null;
  const groups = [
    {
      ...SEARCH_GROUPS.cpp,
      results: limits ? cpp.results.slice(0, limits.cpp) : cpp.results,
      total: cpp.total,
    },
    {
      ...SEARCH_GROUPS.transactions,
      results: limits ? transactions.results.slice(0, limits.transactions) : transactions.results,
      total: transactions.total,
    },
  ];
  return {
    groups: groups.filter((group) => group.results.length > 0),
    hasTransactionResults: transactions.results.length > 0,
    total: cpp.total + transactions.total,
    options: groups.flatMap((group) =>
      group.results.map((result) => ({ result, url: group.urlOf(result.entry), groupId: group.id })),
    ),
  };
}
