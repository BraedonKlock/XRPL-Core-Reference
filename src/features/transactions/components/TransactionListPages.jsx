import { useMemo } from 'react';
import { Link } from 'react-router';
import { Breadcrumbs } from '../../../components/navigation/Breadcrumbs.jsx';
import tableStyles from '../../symbols/components/ReferenceTable.module.css';
import { pseudoTransactionUrl, transactionTypeUrl } from '../../../config/routes.js';
import { XRPL_KNOWN_AMENDMENTS_URL } from '../../../config/site.js';
import { useTransactionIndex } from '../hooks/useTransactionReference.js';
import {
  CATEGORY_BY_KEY,
  ExternalLink,
  PageMetadata,
  ReferenceFilter,
  referenceBreadcrumbs,
  ReferenceStatus,
  useReferenceFilter,
} from './ReferenceShared.jsx';
import styles from './TransactionReference.module.css';

export function AmendmentNotice() {
  return (
    <p className={styles.notice}>
      Some transaction types require an amendment. Amendments are not enabled on every network, so check an
      amendment&apos;s status in the{' '}
      <ExternalLink href={XRPL_KNOWN_AMENDMENTS_URL}>known amendments</ExternalLink> list before relying on
      it.
    </p>
  );
}

export function PseudoTransactionExplanation() {
  return (
    <p className={styles.notice}>
      Pseudo-transactions are not submitted by users and are not relayed like ordinary transactions. Servers
      generate them through protocol mechanisms, such as amendment voting, fee voting and the Negative UNL,
      and they are applied only when consensus agrees. You cannot send one, but you will find them when
      processing ledgers. In a pseudo-transaction, <code>Account</code> is the special address ACCOUNT_ZERO,{' '}
      <code>Fee</code> and <code>Sequence</code> are 0, and <code>SigningPubKey</code> and{' '}
      <code>TxnSignature</code> are empty strings.
    </p>
  );
}

const LIST_PAGES = Object.freeze({
  transactionTypes: {
    urlOf: transactionTypeUrl,
    noun: 'transaction types',
    columnLabel: 'Transaction type',
    description:
      'JSON formats and descriptions of the XRP Ledger transaction types in the official XRPL documentation, with links to their rippled C++ implementations.',
    intro: (count) =>
      `The ${count} transaction types documented in the official XRPL documentation. Select one to see its JSON format.`,
    Notice: AmendmentNotice,
  },
  pseudoTransactions: {
    urlOf: pseudoTransactionUrl,
    noun: 'pseudo-transactions',
    columnLabel: 'Pseudo-transaction',
    description:
      'JSON formats of the XRP Ledger pseudo-transactions, which servers generate through protocol mechanisms rather than users submitting them.',
    intro: (count) => `The ${count} pseudo-transaction types documented in the official XRPL documentation.`,
    Notice: PseudoTransactionExplanation,
  },
});

function TransactionList({ categoryKey }) {
  const index = useTransactionIndex();
  const page = LIST_PAGES[categoryKey];
  const category = CATEGORY_BY_KEY[categoryKey];
  const entries = index.status === 'ready' ? index.value[categoryKey] : null;
  const filterItems = useMemo(
    () =>
      (entries ?? []).map((entry) => ({
        path: entry.name,
        name: entry.name,
        qualifiedName: entry.name,
        kind: categoryKey,
      })),
    [entries, categoryKey],
  );
  const { query, setQuery, visiblePaths } = useReferenceFilter(filterItems);
  const visibleEntries = (entries ?? []).filter((entry) => !visiblePaths || visiblePaths.has(entry.name));
  const showsAmendments = (entries ?? []).some((entry) => entry.requiredAmendment);

  return (
    <div className={styles.page}>
      <PageMetadata title={`XRPL ${category.title}`} description={page.description} route={category.route} />
      <Breadcrumbs items={referenceBreadcrumbs({ href: category.route, label: category.title })} />
      <header className={styles.header}>
        <h1 className={styles.title}>{category.title}</h1>
      </header>
      {entries ? (
        <>
          <p>{page.intro(entries.length)}</p>
          <page.Notice />
          <ReferenceFilter
            label={category.title}
            placeholder="Filter by name"
            query={query}
            onQueryChange={setQuery}
            shown={visibleEntries.length}
            total={entries.length}
            noun={page.noun}
          />
          {visibleEntries.length > 0 ? (
            <div className={tableStyles.wrapper}>
              <table className={tableStyles.table}>
                <thead>
                  <tr>
                    <th scope="col">{page.columnLabel}</th>
                    <th scope="col">Description</th>
                    {showsAmendments ? <th scope="col">Required amendment</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {visibleEntries.map((entry) => (
                    <tr key={entry.name}>
                      <td className={tableStyles.signature}>
                        <Link to={page.urlOf(entry.name)}>{entry.name}</Link>
                      </td>
                      <td>{entry.description}</td>
                      {showsAmendments ? (
                        <td className={tableStyles.type}>{entry.requiredAmendment ?? ''}</td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : (
        <ReferenceStatus resource={index} label={`Loading ${page.noun}…`} />
      )}
    </div>
  );
}

export function TransactionTypesPage() {
  return <TransactionList categoryKey="transactionTypes" />;
}

export function PseudoTransactionsPage() {
  return <TransactionList categoryKey="pseudoTransactions" />;
}
