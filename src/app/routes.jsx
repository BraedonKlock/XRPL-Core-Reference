import { NotFoundPage } from './NotFoundPage.jsx';
import { RootLayout } from './RootLayout.jsx';
import { RouteError } from './RouteError.jsx';

const transactionPage = (name) => async () => ({
  Component: (await import('../features/transactions/components/TransactionReferencePages.js'))[name],
});

export const ROUTES = [
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          {
            index: true,
            lazy: async () => ({
              Component: (await import('../features/home/components/HomePage.jsx')).HomePage,
            }),
          },
          {
            path: 'symbols/*',
            lazy: async () => ({
              Component: (await import('../features/symbols/components/SymbolPage.jsx')).SymbolPage,
            }),
          },
          {
            path: 'search',
            lazy: async () => ({
              Component: (await import('../features/search/components/SearchPage.jsx')).SearchPage,
            }),
          },
          { path: 'transactions', lazy: transactionPage('TransactionReferenceLanding') },
          { path: 'transactions/types', lazy: transactionPage('TransactionTypesPage') },
          { path: 'transactions/types/:name', lazy: transactionPage('TransactionTypePage') },
          { path: 'transactions/pseudo-transactions', lazy: transactionPage('PseudoTransactionsPage') },
          { path: 'transactions/pseudo-transactions/:name', lazy: transactionPage('PseudoTransactionPage') },
          { path: 'transactions/common-fields', lazy: transactionPage('CommonFieldsPage') },
          { path: 'transactions/result-codes', lazy: transactionPage('ResultCodesPage') },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
