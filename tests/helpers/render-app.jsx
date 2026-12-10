import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { DatasetProvider } from '../../src/app/providers/DatasetProvider.jsx';
import { ROUTES } from '../../src/app/routes.jsx';
import { TransactionReferenceContext } from '../../src/features/transactions/hooks/transaction-reference-context.js';

export function renderApp({ client, transactionClient = null, path = '/' }) {
  const router = createMemoryRouter(ROUTES, { initialEntries: [path] });
  const view = render(
    <TransactionReferenceContext value={transactionClient}>
      <DatasetProvider client={client}>
        <RouterProvider router={router} />
      </DatasetProvider>
    </TransactionReferenceContext>,
  );
  return { ...view, router };
}
