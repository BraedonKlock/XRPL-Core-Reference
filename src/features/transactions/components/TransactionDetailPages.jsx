import { Link, useParams } from 'react-router';
import { EmptyState } from '../../../components/feedback/EmptyState.jsx';
import { PageSection } from '../../../components/layout/PageSection.jsx';
import { Breadcrumbs } from '../../../components/navigation/Breadcrumbs.jsx';
import { CodeBlock } from '../../../components/ui/CodeBlock.jsx';
import { pseudoTransactionUrl, symbolUrl, transactionTypeUrl } from '../../../config/routes.js';
import { XRPL_KNOWN_AMENDMENTS_URL } from '../../../config/site.js';
import { useDataset } from '../../../hooks/useDataset.js';
import { useTransactionEntry } from '../hooks/useTransactionReference.js';
import {
  CATEGORY_BY_KEY,
  ExternalLink,
  PageMetadata,
  referenceBreadcrumbs,
  ReferenceStatus,
} from './ReferenceShared.jsx';
import { PseudoTransactionExplanation } from './TransactionListPages.jsx';
import styles from './TransactionReference.module.css';

const DETAIL_PAGES = Object.freeze({
  transactionType: {
    categoryKey: 'transactionTypes',
    kindLabel: 'Transaction type',
    titleSuffix: 'Transaction JSON Format',
    urlOf: transactionTypeUrl,
  },
  pseudoTransaction: {
    categoryKey: 'pseudoTransactions',
    kindLabel: 'Pseudo-transaction',
    titleSuffix: 'Pseudo-Transaction JSON Format',
    urlOf: pseudoTransactionUrl,
  },
});

function CppLink({ qualifiedName }) {
  const { directory } = useDataset();
  const entry = directory.findByQualifiedName(qualifiedName);
  const label = <code>{qualifiedName}</code>;
  return entry ? <Link to={symbolUrl(entry.path)}>{label}</Link> : label;
}

function CppImplementation({ entry }) {
  if (!entry.cppSymbol) {
    return null;
  }
  return (
    <>
      <dt>Related C++ implementation</dt>
      <dd>
        <CppLink qualifiedName={entry.cppSymbol} />
        {entry.cppAliasOf ? (
          <>
            , an alias of <CppLink qualifiedName={entry.cppAliasOf} />
          </>
        ) : null}
      </dd>
    </>
  );
}

function JsonExample({ entry, example, showsTitle }) {
  return (
    <div className={styles.example}>
      {showsTitle ? <h3 className={styles.exampleTitle}>{example.label}</h3> : null}
      <CodeBlock label={`${entry.name} JSON example: ${example.label}`}>{example.json}</CodeBlock>
    </div>
  );
}

function TransactionArticle({ entry, page }) {
  const category = CATEGORY_BY_KEY[page.categoryKey];
  const route = page.urlOf(entry.name);
  return (
    <article className={styles.page}>
      <PageMetadata
        title={`${entry.name} ${page.titleSuffix}`}
        description={`${entry.name} ${page.kindLabel.toLowerCase()} JSON format. ${entry.description}`}
        route={route}
      />
      <Breadcrumbs
        items={referenceBreadcrumbs(
          { href: category.route, label: category.title },
          { href: route, label: entry.name },
        )}
      />
      <header className={styles.header}>
        <span className={styles.kind}>{page.kindLabel}</span>
        <h1 className={`${styles.title} ${styles.mono}`}>{entry.name}</h1>
      </header>
      <p className={styles.lead}>{entry.description}</p>
      {page.categoryKey === 'pseudoTransactions' ? <PseudoTransactionExplanation /> : null}
      <dl className={styles.facts}>
        <dt>Official documentation</dt>
        <dd>
          <ExternalLink href={entry.docUrl}>{entry.name} on xrpl.org</ExternalLink>
        </dd>
        {entry.requiredAmendment ? (
          <>
            <dt>Required amendment</dt>
            <dd>
              <code>{entry.requiredAmendment}</code>. Amendments are not enabled on every network; check its
              status in the <ExternalLink href={XRPL_KNOWN_AMENDMENTS_URL}>known amendments</ExternalLink>{' '}
              list.
            </dd>
          </>
        ) : null}
        <CppImplementation entry={entry} />
      </dl>
      <PageSection id="json-format" title="JSON format">
        <p className={styles.muted}>
          Addresses, hashes, amounts and other values in{' '}
          {entry.examples.length > 1 ? 'these examples' : 'this example'} are placeholders for illustration.
        </p>
        {entry.examples.map((example) => (
          <JsonExample
            key={example.label}
            entry={entry}
            example={example}
            showsTitle={entry.examples.length > 1}
          />
        ))}
      </PageSection>
    </article>
  );
}

function TransactionDetail({ kind }) {
  const { name } = useParams();
  const page = DETAIL_PAGES[kind];
  const resource = useTransactionEntry(kind, name);
  const category = CATEGORY_BY_KEY[page.categoryKey];

  if (resource.status === 'ready') {
    return <TransactionArticle entry={resource.value.entry} page={page} />;
  }
  if (resource.status === 'error' && resource.error?.status === 404) {
    return (
      <EmptyState title={`${page.kindLabel} not found`} headingLevel={1}>
        <PageMetadata title={`${page.kindLabel} not found`} description="" route="" indexable={false} />
        <p>
          The official XRPL documentation has no {page.kindLabel.toLowerCase()} named <code>{name}</code>.{' '}
          <Link className="inline-link" to={category.route}>
            See all {category.title.toLowerCase()}
          </Link>
          .
        </p>
      </EmptyState>
    );
  }
  return <ReferenceStatus resource={resource} label={`Loading ${name}…`} />;
}

export function TransactionTypePage() {
  return <TransactionDetail kind="transactionType" />;
}

export function PseudoTransactionPage() {
  return <TransactionDetail kind="pseudoTransaction" />;
}
