import { Fragment, useDeferredValue } from 'react';
import { Link, useSearchParams } from 'react-router';
import { EmptyState } from '../../../components/feedback/EmptyState.jsx';
import { SITE_NAME } from '../../../config/site.js';
import { useDataset } from '../../../hooks/useDataset.js';
import { useTransactionSearchEngine } from '../../transactions/hooks/useTransactionSearchEngine.js';
import { useSearchEngine } from '../hooks/useSearchEngine.js';
import { groupedSearch } from '../services/grouped-search.js';
import { KIND_FILTERS } from '../services/search-engine.js';
import styles from './SearchPage.module.css';
import { SearchResultContent, searchResultClassName } from './SearchResultItem.jsx';

const RESULT_LIMIT = 100;
const KIND_OPTIONS = Object.freeze([
  ['', 'All'],
  ['types', 'Types'],
  ['functions', 'Functions'],
  ['variables', 'Variables'],
  ['namespaces', 'Namespaces'],
  ['transactionTypes', 'Transaction types'],
  ['commonFields', 'Common fields'],
  ['pseudoTransactions', 'Pseudo-transactions'],
  ['resultCodes', 'Result codes'],
]);

function scopeOptions(navigation) {
  return navigation.roots
    .filter((node) => node.kind === 'namespace')
    .map((node) => ({ path: node.path, name: node.name }));
}

export function SearchPage() {
  const { navigation } = useDataset();
  const engine = useSearchEngine();
  const transactionEngine = useTransactionSearchEngine();
  const [parameters, setParameters] = useSearchParams();
  const query = parameters.get('q') ?? '';
  const kind = Object.hasOwn(KIND_FILTERS, parameters.get('kind') ?? '') ? parameters.get('kind') : '';
  const scope = parameters.get('scope') ?? '';
  const deferredQuery = useDeferredValue(query);
  const { groups, hasTransactionResults, total, options } = groupedSearch({
    cppEngine: engine,
    transactionEngine,
    query: deferredQuery,
    options: { kindFilter: kind || null, scopePath: scope || null, limit: RESULT_LIMIT },
  });

  const update = (changes) => {
    const next = new URLSearchParams(parameters);
    for (const [key, value] of Object.entries(changes)) {
      if (value) {
        next.set(key, value);
      } else {
        next.delete(key);
      }
    }
    setParameters(next, { replace: true });
  };

  return (
    <div className={styles.page}>
      <title>{query ? `Search: ${query} – ${SITE_NAME}` : `Search – ${SITE_NAME}`}</title>
      <meta name="robots" content="noindex" />
      <h1 className={styles.title}>Search</h1>
      <form
        className={styles.form}
        role="search"
        aria-label="Search filters"
        onSubmit={(event) => event.preventDefault()}
      >
        <label className={`${styles.field} ${styles.queryField}`}>
          Name or qualified name
          <input
            className={styles.input}
            type="search"
            value={query}
            placeholder="ApplyContext, preflight, xrpl::STTx::getTxnType…"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => update({ q: event.target.value })}
          />
        </label>
        <label className={styles.field}>
          Namespace
          <select
            className={styles.select}
            value={scope}
            onChange={(event) => update({ scope: event.target.value })}
          >
            <option value="">All namespaces</option>
            {scopeOptions(navigation).map((option) => (
              <option key={option.path} value={option.path}>
                {option.name}
              </option>
            ))}
          </select>
        </label>
      </form>
      <fieldset className={styles.filters}>
        <legend>Kind</legend>
        {KIND_OPTIONS.map(([value, label]) => (
          <label key={value || 'all'} className={styles.chip}>
            <input
              type="radio"
              name="kind"
              value={value}
              checked={kind === value}
              onChange={() => update({ kind: value })}
            />
            {label}
          </label>
        ))}
      </fieldset>
      {deferredQuery.trim() === '' ? (
        <EmptyState title="Search the rippled C++ reference">
          <p>Type a class, method, field or fully qualified name. Exact matches are listed first.</p>
        </EmptyState>
      ) : null}
      {deferredQuery.trim() !== '' && total === 0 ? (
        <EmptyState title="No matching symbols">
          <p>Check the spelling, remove filters, or search for part of the name.</p>
        </EmptyState>
      ) : null}
      {total > 0 ? (
        <>
          <p className={styles.summary} aria-live="polite">
            {total > options.length
              ? `Showing the best ${options.length} of ${total.toLocaleString('en-US')} matches`
              : `${total.toLocaleString('en-US')} ${total === 1 ? 'match' : 'matches'}`}
          </p>
          {groups.map((group) => {
            const list = (
              <ol
                className={styles.results}
                aria-label={hasTransactionResults ? `${group.label} results` : 'Search results'}
              >
                {options
                  .filter((option) => option.groupId === group.id)
                  .map((option) => (
                    <li key={option.url}>
                      <Link to={option.url} className={searchResultClassName}>
                        <SearchResultContent result={option.result} />
                      </Link>
                    </li>
                  ))}
              </ol>
            );
            return hasTransactionResults ? (
              <section key={group.id} aria-labelledby={`results-${group.id}`}>
                <h2 id={`results-${group.id}`} className={styles.groupTitle}>
                  {group.label}
                </h2>
                {list}
              </section>
            ) : (
              <Fragment key={group.id}>{list}</Fragment>
            );
          })}
        </>
      ) : null}
    </div>
  );
}
