import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { ErrorState } from '../../../components/feedback/ErrorState.jsx';
import { LoadingState } from '../../../components/feedback/LoadingState.jsx';
import { canonicalUrl, TRANSACTION_REFERENCE_ROUTES } from '../../../config/routes.js';
import { SITE_NAME, TRANSACTION_REFERENCE_BASE_URL } from '../../../config/site.js';
import { useDocumentDescription } from '../../../hooks/useDocumentDescription.js';
import { createSearchEngine } from '../../search/services/search-engine.js';
import filterStyles from '../../symbols/components/FilterableMemberTable.module.css';
import styles from './TransactionReference.module.css';

const LICENSE_FILE = 'LICENSE-xrpl-dev-portal.txt';
const UNLIMITED = Number.MAX_SAFE_INTEGER;

export const REFERENCE_TITLE = 'Transaction Reference';

export const REFERENCE_CATEGORIES = Object.freeze([
  {
    key: 'transactionTypes',
    title: 'Transaction Types',
    description: 'JSON formats and descriptions of XRPL transactions',
    route: TRANSACTION_REFERENCE_ROUTES.transactionTypes,
  },
  {
    key: 'commonFields',
    title: 'Common Fields',
    description: 'Fields shared across transaction types',
    route: TRANSACTION_REFERENCE_ROUTES.commonFields,
  },
  {
    key: 'pseudoTransactions',
    title: 'Pseudo-Transactions',
    description: 'Protocol-generated transactions and their JSON formats',
    route: TRANSACTION_REFERENCE_ROUTES.pseudoTransactions,
  },
  {
    key: 'resultCodes',
    title: 'Transaction Result Codes',
    description: 'Result codes and their meanings',
    route: TRANSACTION_REFERENCE_ROUTES.resultCodes,
  },
]);

export const CATEGORY_BY_KEY = Object.freeze(
  Object.fromEntries(REFERENCE_CATEGORIES.map((category) => [category.key, category])),
);

export function referenceBreadcrumbs(...items) {
  return [{ href: TRANSACTION_REFERENCE_ROUTES.landing, label: REFERENCE_TITLE }, ...items];
}

export function ExternalLink({ href, children }) {
  return (
    <a className="inline-link" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}

export function PageMetadata({ title, description, route, indexable = true }) {
  useDocumentDescription(description);
  return (
    <>
      <title>{`${title} – ${SITE_NAME}`}</title>
      {indexable ? (
        <link rel="canonical" href={canonicalUrl(route)} />
      ) : (
        <meta name="robots" content="noindex" />
      )}
    </>
  );
}

function formattedDate(isoDate) {
  return new Date(isoDate).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function SourceNote({ source }) {
  const { xrplDocs, rippled } = source;
  return (
    <p className={styles.source}>
      Summarized from the official XRPL documentation (
      <ExternalLink href={`${xrplDocs.repository}/tree/${xrplDocs.commitSha}`}>
        xrpl-dev-portal {xrplDocs.commitSha.slice(0, 7)}
      </ExternalLink>
      , {formattedDate(xrplDocs.committedAt)}). C++ links were checked against rippled {rippled.tag} (
      {rippled.commitSha.slice(0, 7)}). JSON examples are from the XRPL documentation, © XRP Ledger Foundation
      and contributors, used under the{' '}
      <a className="inline-link" href={`${TRANSACTION_REFERENCE_BASE_URL}${LICENSE_FILE}`}>
        MIT License
      </a>
      . This site is not affiliated with the XRPL Foundation or Ripple.
    </p>
  );
}

export function ReferenceStatus({ resource, label }) {
  if (resource.status === 'error') {
    return (
      <ErrorState title="The transaction reference could not be loaded" error={resource.error}>
        <p>Reload the page to try again.</p>
      </ErrorState>
    );
  }
  return <LoadingState label={label} />;
}

export function useScrollToHash(isReady) {
  const { hash } = useLocation();
  useEffect(() => {
    if (!isReady || hash.length < 2) {
      return;
    }
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
  }, [hash, isReady]);
}

export function useReferenceFilter(items) {
  const [query, setQuery] = useState('');
  const engine = useMemo(() => createSearchEngine(items), [items]);
  const visiblePaths = useMemo(() => {
    if (query.trim() === '') {
      return null;
    }
    return new Set(engine.search(query, { limit: UNLIMITED }).results.map((result) => result.entry.path));
  }, [engine, query]);
  return { query, setQuery, visiblePaths };
}

function shownMessage(shown, total, query, noun) {
  if (!query.trim()) {
    return '';
  }
  return shown === 0 ? `No ${noun} match ${query.trim()}` : `${shown} of ${total} ${noun} shown`;
}

export function ReferenceFilter({ label, placeholder, query, onQueryChange, shown, total, noun }) {
  const inputId = useId();
  const inputReference = useRef(null);
  return (
    <>
      <div className={filterStyles.filter}>
        <label htmlFor={inputId} className="visually-hidden">
          Filter {label}
        </label>
        <input
          ref={inputReference}
          id={inputId}
          type="search"
          className={filterStyles.input}
          value={query}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && query) {
              event.preventDefault();
              onQueryChange('');
            }
          }}
        />
        {query ? (
          <button
            type="button"
            className={filterStyles.clear}
            aria-label={`Clear ${label} filter`}
            onClick={() => {
              onQueryChange('');
              inputReference.current?.focus();
            }}
          >
            <span aria-hidden="true">×</span>
          </button>
        ) : null}
      </div>
      <p role="status" className="visually-hidden">
        {shownMessage(shown, total, query, noun)}
      </p>
      {query.trim() && shown === 0 ? <p className={filterStyles.empty}>No {noun} match.</p> : null}
    </>
  );
}
