import { Link } from 'react-router';
import { PageSection } from '../../../components/layout/PageSection.jsx';
import { canonicalUrl, HOME_ROUTE, searchUrl, symbolUrl } from '../../../config/routes.js';
import {
  ARCHITECTURE_SYMBOLS,
  DEVELOPER_NOTES_GUIDE_URL,
  DEVELOPER_RESOURCES,
  ESSENTIAL_TYPES,
  FEATURED_NAMESPACES,
  HOME_PAGE_TITLE,
  SITE_NAME,
  SITE_TAGLINE,
  START_SYMBOL,
} from '../../../config/site.js';
import { useDataset } from '../../../hooks/useDataset.js';
import { revisionLabel } from '../../../services/documentation/source-links.js';
import { DatasetRevision } from './DatasetRevision.jsx';
import { DatasetStatistics } from './DatasetStatistics.jsx';
import { FeaturedSymbols } from './FeaturedSymbols.jsx';
import styles from './HomePage.module.css';

function ExternalLink({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children} <span className="visually-hidden">(opens in a new tab)</span>
    </a>
  );
}

export function HomePage() {
  const { manifest, directory } = useDataset();
  const start = directory.findByQualifiedName(START_SYMBOL);
  const namespaces = FEATURED_NAMESPACES.map((name) => directory.findByQualifiedName(name)).filter(Boolean);

  return (
    <div className={styles.page}>
      <title>{HOME_PAGE_TITLE}</title>
      <link rel="canonical" href={canonicalUrl(HOME_ROUTE)} />
      <div className={styles.intro}>
        <h1 className={styles.title}>{SITE_NAME}</h1>
        <p className={styles.tagline}>{SITE_TAGLINE}</p>
        <p>
          Search and browse the classes, functions, namespaces and other symbols of rippled. The pages are
          generated with Doxygen from the {manifest.source.repository} source code. Some symbols also have
          Developer Notes: hand-written explanations and code examples shown alongside the generated
          documentation.
        </p>
        <p className={styles.release}>Documents {revisionLabel(manifest.source)}</p>
        <div className={styles.actions}>
          <Link className={styles.action} to={searchUrl()}>
            Search all symbols
          </Link>
          <span className={styles.hint}>
            or press <kbd>/</kbd>
          </span>
          {start ? (
            <Link to={symbolUrl(start.path)}>
              Start with {start.name}
              <span aria-hidden="true"> →</span>
            </Link>
          ) : null}
        </div>
      </div>
      <PageSection id="architecture" title="Server architecture">
        <p>
          rippled is built around a central <code>Application</code> object. <code>Application</code> extends{' '}
          <code>ServiceRegistry</code>, which declares accessors for the server&apos;s subsystems, such as{' '}
          <code>getLedgerMaster()</code>, <code>getOPs()</code>, <code>getOpenLedger()</code>,{' '}
          <code>getTxQ()</code> and <code>getOverlay()</code>. The concrete implementation,{' '}
          <code>ApplicationImp</code>, owns those subsystems. <code>makeApplication()</code> creates it when
          the server starts.
        </p>
        <FeaturedSymbols qualifiedNames={ARCHITECTURE_SYMBOLS} label="Server architecture" />
      </PageSection>
      <PageSection id="essential-types" title="Essential types">
        <p>
          Types you will meet throughout the source: serialized objects, transactions, ledger entries,
          amounts, identifiers, result codes, ledger views and transactors.
        </p>
        <FeaturedSymbols qualifiedNames={ESSENTIAL_TYPES} label="Essential types" />
      </PageSection>
      <PageSection id="developer-notes" title="Developer Notes">
        <p>
          Developer Notes are hand-written guidance that supplements the generated documentation. Each note
          can include a <strong>Purpose</strong> (what a component does and why it exists),{' '}
          <strong>Important notes</strong> (details to know before using it) and{' '}
          <strong>Code examples</strong> (how to use it). They appear in collapsible sections on symbol pages,
          and in the lists above wherever they exist.
        </p>
        <h3 className={styles.subheading}>Contribute Developer Notes</h3>
        <p>
          If you know part of the rippled codebase, you can help other developers understand it. Open any
          symbol page and select <strong>Add Developer Notes</strong>, or{' '}
          <strong>Improve Developer Notes</strong> if the symbol already has notes. The form creates a GitHub
          issue with your suggestion, so you need a GitHub account. Suggestions are reviewed before they are
          published.
        </p>
        <p>
          <ExternalLink href={DEVELOPER_NOTES_GUIDE_URL}>
            Read the Developer Notes guide on GitHub
          </ExternalLink>
        </p>
      </PageSection>
      <PageSection id="namespaces" title="Namespaces">
        <p>
          Most of rippled lives in the <code>xrpl</code> namespace. Useful places to start:
        </p>
        <ul className={styles.inlineList} aria-label="Useful namespaces">
          {namespaces.map((entry) => (
            <li key={entry.path}>
              <Link to={symbolUrl(entry.path)}>{entry.qualifiedName}</Link>
            </li>
          ))}
        </ul>
      </PageSection>
      <PageSection id="resources" title="XRPL developer resources">
        <ul className={styles.resources} aria-label="XRPL developer resources">
          {DEVELOPER_RESOURCES.map((resource) => (
            <li key={resource.url} className={styles.resource}>
              <ExternalLink href={resource.url}>{resource.title}</ExternalLink>
              <span className={styles.host}>{new URL(resource.url).host}</span>
            </li>
          ))}
        </ul>
      </PageSection>
      <PageSection id="source-revision" title="Source revision">
        <DatasetRevision manifest={manifest} />
      </PageSection>
      <PageSection id="contents" title="Contents">
        <DatasetStatistics counts={manifest.counts} />
      </PageSection>
    </div>
  );
}
