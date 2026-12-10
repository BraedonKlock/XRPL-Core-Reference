export const HOME_ROUTE = '/';
export const SEARCH_ROUTE = '/search';
export const SYMBOL_ROUTE_PREFIX = '/symbols/';
export const SITE_ORIGIN = 'https://xrpld.dev';

export function canonicalUrl(route) {
  return `${SITE_ORIGIN}${route}`;
}

export function symbolUrl(symbolPath, fragment) {
  const url = `${SYMBOL_ROUTE_PREFIX}${symbolPath}`;
  return fragment ? `${url}#${encodeURIComponent(fragment)}` : url;
}

export function searchUrl(query, { kind = null, scope = null } = {}) {
  const parameters = new URLSearchParams();
  if (query) {
    parameters.set('q', query);
  }
  if (kind) {
    parameters.set('kind', kind);
  }
  if (scope) {
    parameters.set('scope', scope);
  }
  const search = parameters.toString();
  return search ? `${SEARCH_ROUTE}?${search}` : SEARCH_ROUTE;
}

export function symbolPathFromPathname(pathname) {
  if (!pathname.startsWith(SYMBOL_ROUTE_PREFIX)) {
    return null;
  }
  const symbolPath = pathname.slice(SYMBOL_ROUTE_PREFIX.length).replace(/\/+$/, '');
  return symbolPath.length > 0 ? symbolPath : null;
}

export const TRANSACTION_REFERENCE_ROUTES = Object.freeze({
  landing: '/transactions',
  transactionTypes: '/transactions/types',
  pseudoTransactions: '/transactions/pseudo-transactions',
  commonFields: '/transactions/common-fields',
  resultCodes: '/transactions/result-codes',
});

export function transactionTypeUrl(name) {
  return `${TRANSACTION_REFERENCE_ROUTES.transactionTypes}/${name}`;
}

export function pseudoTransactionUrl(name) {
  return `${TRANSACTION_REFERENCE_ROUTES.pseudoTransactions}/${name}`;
}

export function commonFieldUrl(name) {
  return `${TRANSACTION_REFERENCE_ROUTES.commonFields}#${name}`;
}

export function resultCodeUrl(code) {
  return `${TRANSACTION_REFERENCE_ROUTES.resultCodes}#${code}`;
}

export function transactionReferenceRoutes({ transactionTypes, pseudoTransactions }) {
  return [
    TRANSACTION_REFERENCE_ROUTES.landing,
    TRANSACTION_REFERENCE_ROUTES.transactionTypes,
    ...transactionTypes.map((entry) => transactionTypeUrl(entry.name)),
    TRANSACTION_REFERENCE_ROUTES.pseudoTransactions,
    ...pseudoTransactions.map((entry) => pseudoTransactionUrl(entry.name)),
    TRANSACTION_REFERENCE_ROUTES.commonFields,
    TRANSACTION_REFERENCE_ROUTES.resultCodes,
  ];
}
