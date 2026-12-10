import { useMemo } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { TransactionReferenceContext } from '../features/transactions/hooks/transaction-reference-context.js';
import { DatasetProvider } from './providers/DatasetProvider.jsx';
import { ROUTES } from './routes.jsx';

export function App({ client, transactionClient = null }) {
  const router = useMemo(() => createBrowserRouter(ROUTES, { basename: import.meta.env.BASE_URL }), []);
  return (
    <TransactionReferenceContext value={transactionClient}>
      <DatasetProvider client={client}>
        <RouterProvider router={router} />
      </DatasetProvider>
    </TransactionReferenceContext>
  );
}
