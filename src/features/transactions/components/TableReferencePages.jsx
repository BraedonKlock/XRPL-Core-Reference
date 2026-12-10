import { useMemo } from 'react';
import { Link } from 'react-router';
import { PageSection } from '../../../components/layout/PageSection.jsx';
import { Breadcrumbs } from '../../../components/navigation/Breadcrumbs.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import tableStyles from '../../symbols/components/ReferenceTable.module.css';
import { useTransactionIndex } from '../hooks/useTransactionReference.js';
import {
  CATEGORY_BY_KEY,
  ExternalLink,
  PageMetadata,
  ReferenceFilter,
  referenceBreadcrumbs,
  ReferenceStatus,
  useReferenceFilter,
  useScrollToHash,
} from './ReferenceShared.jsx';
import styles from './TransactionReference.module.css';

const STATUS_LABELS = Object.freeze({
  deprecated: 'Deprecated',
  removed: 'Removed',
  internal: 'Internal only',
});

function useFilterItems(entries, nameOf) {
  return useMemo(
    () =>
      (entries ?? []).map((entry) => ({
        path: nameOf(entry),
        name: nameOf(entry),
        qualifiedName: nameOf(entry),
        kind: 'entry',
      })),
    [entries, nameOf],
  );
}

const fieldNameOf = (entry) => entry.name;
const resultCodeOf = (entry) => entry.code;

function TablePage({ categoryKey, description, loadingLabel, children }) {
  const index = useTransactionIndex();
  const category = CATEGORY_BY_KEY[categoryKey];
  useScrollToHash(index.status === 'ready');
  return (
    <div className={styles.page}>
      <PageMetadata title={`XRPL ${category.title}`} description={description} route={category.route} />
      <Breadcrumbs items={referenceBreadcrumbs({ href: category.route, label: category.title })} />
      <header className={styles.header}>
        <h1 className={styles.title}>{category.title}</h1>
      </header>
      {index.status === 'ready' ? (
        children(index.value)
      ) : (
        <ReferenceStatus resource={index} label={loadingLabel} />
      )}
    </div>
  );
}

function CommonFieldsTable({ commonFields }) {
  const filterItems = useFilterItems(commonFields.entries, fieldNameOf);
  const { query, setQuery, visiblePaths } = useReferenceFilter(filterItems);
  const visible = commonFields.entries.filter((entry) => !visiblePaths || visiblePaths.has(entry.name));
  return (
    <>
      <p>
        Every transaction can include these {commonFields.entries.length} fields in addition to the fields of
        its own type. See <ExternalLink href={commonFields.docUrl}>Transaction Common Fields</ExternalLink> on
        xrpl.org for full details.
      </p>
      <ReferenceFilter
        label="common fields"
        placeholder="Filter by field name"
        query={query}
        onQueryChange={setQuery}
        shown={visible.length}
        total={commonFields.entries.length}
        noun="fields"
      />
      {visible.length > 0 ? (
        <div className={tableStyles.wrapper}>
          <table className={tableStyles.table}>
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">JSON type</th>
                <th scope="col">Internal type</th>
                <th scope="col">Required?</th>
                <th scope="col">Description</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((entry) => (
                <tr key={entry.name} id={entry.name} className={tableStyles.anchor}>
                  <td className={tableStyles.signature}>{entry.name}</td>
                  <td>{entry.jsonType}</td>
                  <td className={tableStyles.type}>{entry.internalType}</td>
                  <td>{entry.requirementLabel}</td>
                  <td>
                    {entry.description}
                    {entry.docUrl.includes('#') ? (
                      <>
                        {' '}
                        <ExternalLink href={entry.docUrl}>More on xrpl.org</ExternalLink>
                      </>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}

export function CommonFieldsPage() {
  return (
    <TablePage
      categoryKey="commonFields"
      description="The common fields that every XRP Ledger transaction can include, with their JSON types, internal types and whether they are required."
      loadingLabel="Loading common fields…"
    >
      {(index) => <CommonFieldsTable commonFields={index.commonFields} />}
    </TablePage>
  );
}

function ResultCodeTable({ entries }) {
  return (
    <div className={tableStyles.wrapper}>
      <table className={tableStyles.table}>
        <thead>
          <tr>
            <th scope="col">Code</th>
            <th scope="col">Description</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.code} id={entry.code} className={tableStyles.anchor}>
              <td className={tableStyles.signature}>{entry.code}</td>
              <td>
                {entry.status ? (
                  <>
                    <Badge>{STATUS_LABELS[entry.status]}</Badge>{' '}
                  </>
                ) : null}
                {entry.description}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ResultCodeSections({ resultCodes }) {
  const filterItems = useFilterItems(resultCodes.entries, resultCodeOf);
  const { query, setQuery, visiblePaths } = useReferenceFilter(filterItems);
  const visible = resultCodes.entries.filter((entry) => !visiblePaths || visiblePaths.has(entry.code));
  return (
    <>
      <p>
        Every transaction returns a result code. The prefix of the code tells you its category and whether the
        transaction was applied to a ledger. This page lists the {resultCodes.entries.length} codes in the{' '}
        <ExternalLink href={resultCodes.docUrl}>official XRPL documentation</ExternalLink>.
      </p>
      <ul className={styles.jumpLinks} aria-label="Result code categories">
        {resultCodes.categories.map((category) => (
          <li key={category.prefix}>
            <Link to={`#${category.prefix}`}>
              <code>{category.prefix}</code> {category.title}
            </Link>
          </li>
        ))}
      </ul>
      <ReferenceFilter
        label="result codes"
        placeholder="Filter by code, such as tecNO_DST"
        query={query}
        onQueryChange={setQuery}
        shown={visible.length}
        total={resultCodes.entries.length}
        noun="result codes"
      />
      {resultCodes.categories.map((category) => {
        const entries = visible.filter((entry) => entry.category === category.prefix);
        return entries.length > 0 ? (
          <PageSection
            key={category.prefix}
            id={category.prefix}
            title={`${category.prefix} – ${category.title}`}
          >
            <p>
              {category.description}{' '}
              <ExternalLink href={category.docUrl}>{category.prefix} codes on xrpl.org</ExternalLink>
            </p>
            <ResultCodeTable entries={entries} />
          </PageSection>
        ) : null;
      })}
    </>
  );
}

export function ResultCodesPage() {
  return (
    <TablePage
      categoryKey="resultCodes"
      description="XRP Ledger transaction result codes grouped by category (tes, tec, tem, tef, ter, tel), with the meaning of each code."
      loadingLabel="Loading result codes…"
    >
      {(index) => <ResultCodeSections resultCodes={index.resultCodes} />}
    </TablePage>
  );
}
