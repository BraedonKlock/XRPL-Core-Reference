import { Link } from 'react-router';
import { TRANSACTION_REFERENCE_ROUTES } from '../../../config/routes.js';
import { useTransactionIndex } from '../hooks/useTransactionReference.js';
import {
  PageMetadata,
  REFERENCE_CATEGORIES,
  REFERENCE_TITLE,
  ReferenceStatus,
  SourceNote,
} from './ReferenceShared.jsx';
import styles from './TransactionReference.module.css';

const DESCRIPTION =
  'XRP Ledger transaction reference: JSON formats of transaction types and pseudo-transactions, the common transaction fields, and transaction result codes, linked to the official XRPL documentation.';

function countOf(index, key) {
  const value = index[key];
  return Array.isArray(value) ? value.length : value.entries.length;
}

export function TransactionReferenceLanding() {
  const index = useTransactionIndex();
  return (
    <div className={styles.page}>
      <PageMetadata
        title={`XRPL ${REFERENCE_TITLE}`}
        description={DESCRIPTION}
        route={TRANSACTION_REFERENCE_ROUTES.landing}
      />
      <header className={styles.header}>
        <h1 className={styles.title}>{REFERENCE_TITLE}</h1>
      </header>
      <p className={styles.lead}>
        A quick reference to XRP Ledger transactions: the JSON format of each transaction type, the fields
        every transaction shares, the pseudo-transactions that the protocol generates, and the result codes
        that transactions return. Each entry is summarized from the official XRPL documentation and links to
        it for full details.
      </p>
      <p>
        This reference is separate from the C++ reference. Transactions are JSON objects, not C++ symbols.
        When rippled implements a transaction in a class of the same name, the transaction&apos;s page links
        to that class.
      </p>
      {index.status === 'ready' ? (
        <>
          <ul className={styles.categories} aria-label="Transaction reference categories">
            {REFERENCE_CATEGORIES.map((category) => (
              <li key={category.key} className={styles.category}>
                <Link className={styles.categoryTitle} to={category.route}>
                  {category.title}
                </Link>
                <span>{category.description}</span>
                <span className={styles.muted}>{countOf(index.value, category.key)} entries</span>
              </li>
            ))}
          </ul>
          <SourceNote source={index.value.source} />
        </>
      ) : (
        <ReferenceStatus resource={index} label="Loading the transaction reference…" />
      )}
    </div>
  );
}
