import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.jsx';
import { DATASET_BASE_URL, TRANSACTION_REFERENCE_BASE_URL } from './config/site.js';
import { createTransactionReferenceClient } from './features/transactions/services/transaction-reference-client.js';
import { createDatasetClient } from './services/documentation/dataset-client.js';
import './styles/tokens.css';
import './styles/global.css';

const client = createDatasetClient({ baseUrl: DATASET_BASE_URL });
const transactionClient = createTransactionReferenceClient({ baseUrl: TRANSACTION_REFERENCE_BASE_URL });
transactionClient.loadIndex().catch(() => {});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App client={client} transactionClient={transactionClient} />
  </StrictMode>,
);
