import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { EmptyState } from '../../../components/feedback/EmptyState.jsx';
import { ErrorState } from '../../../components/feedback/ErrorState.jsx';
import { LoadingState } from '../../../components/feedback/LoadingState.jsx';
import { CollapsibleSection } from '../../../components/layout/CollapsibleSection.jsx';
import { PageSection } from '../../../components/layout/PageSection.jsx';
import { Breadcrumbs } from '../../../components/navigation/Breadcrumbs.jsx';
import { TableOfContents } from '../../../components/navigation/TableOfContents.jsx';
import { canonicalUrl, symbolPathFromPathname, symbolUrl } from '../../../config/routes.js';
import { useDataset } from '../../../hooks/useDataset.js';
import { useDocumentDescription } from '../../../hooks/useDocumentDescription.js';
import { ContributeNotesButton } from '../../contributions/components/ContributeNotesButton.jsx';
import { useDeveloperNotes } from '../../developer-notes/hooks/useDeveloperNotes.js';
import { useSymbolRecords } from '../hooks/useSymbolRecords.js';
import { breadcrumbItemsFor } from '../utils/breadcrumbs.js';
import { fragmentTargetOf } from '../utils/member-anchors.js';
import { memberSignatureText } from '../utils/member-signature.js';
import { symbolPageMetadataOf } from '../utils/page-metadata.js';
import { overloadSetSections, sectionsForRecord } from './symbol-sections.jsx';
import { SymbolHeader } from './SymbolHeader.jsx';
import styles from './SymbolPage.module.css';

const MINIMUM_SECTIONS_FOR_CONTENTS = 4;

function overloadOptionOf(record) {
  return { signatureKey: record.signatureKey, label: memberSignatureText(record) };
}

function contributionSubjectOf(symbol) {
  const subject = symbol.record ?? symbol.entry;
  if (subject.kind === 'namespace') {
    return null;
  }
  const isOverloadList = !symbol.record && symbol.entry.kind === 'function';
  return {
    qualifiedName: subject.qualifiedName,
    fixedOverload: symbol.record?.kind === 'function' ? overloadOptionOf(symbol.record) : null,
    overloads: isOverloadList ? symbol.overloads.map(overloadOptionOf) : [],
  };
}

function pageUrlOf(symbolPath) {
  return `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}${symbolUrl(symbolPath)}`;
}

function scrollToElement(elementId) {
  document.getElementById(elementId)?.scrollIntoView?.();
}

function owningSectionOf(sections, target) {
  if (!target) {
    return null;
  }
  return (
    sections.find(
      (pageSection) =>
        pageSection.controlled && (pageSection.id === target || pageSection.anchors?.has(target)),
    ) ?? null
  );
}

function useFragmentNavigation(sections) {
  const { hash } = useLocation();
  const target = fragmentTargetOf(hash);
  const [openSectionIds, setOpenSectionIds] = useState(() => new Set());
  const [handledTarget, setHandledTarget] = useState(null);
  const lastScrollKey = useRef(null);
  const owner = owningSectionOf(sections, target);

  if (target !== handledTarget) {
    setHandledTarget(target);
    if (owner && !openSectionIds.has(owner.id)) {
      setOpenSectionIds((current) => new Set(current).add(owner.id));
    }
  }

  const isTargetVisible = !owner || openSectionIds.has(owner.id);
  const scrollKey = target && isTargetVisible ? `${target}|${sections.length}` : null;

  useEffect(() => {
    if (scrollKey && scrollKey !== lastScrollKey.current) {
      lastScrollKey.current = scrollKey;
      scrollToElement(target);
    }
  }, [scrollKey, target]);

  const setSectionOpen = (sectionId, isOpen) => {
    setOpenSectionIds((current) => {
      const next = new Set(current);
      if (isOpen) {
        next.add(sectionId);
      } else {
        next.delete(sectionId);
      }
      return next;
    });
  };

  return { openSectionIds, setSectionOpen };
}

function useDeveloperNoteState(symbol) {
  const { directory, manifest } = useDataset();
  const notes = useDeveloperNotes();
  if (notes.status === 'loading') {
    return { sections: [], notesState: 'loading' };
  }
  if (notes.status !== 'ready') {
    return { sections: [], notesState: 'absent' };
  }
  const { catalog, sectionsFor, hasPublishedNotes } = notes.value;
  const pageNotes = catalog.notesFor({ record: symbol.record, entry: symbol.entry });
  return {
    sections: sectionsFor(pageNotes, {
      commitSha: manifest.source.commitSha,
      resolveReference: (target) => catalog.resolve(target, directory),
    }),
    notesState: hasPublishedNotes(pageNotes) ? 'present' : 'absent',
  };
}

function SymbolArticle({ symbol }) {
  const { directory, manifest } = useDataset();
  const { sections: noteSections, notesState } = useDeveloperNoteState(symbol);
  const symbolsByPath = useMemo(
    () => new Map(symbol.shardSymbols.map((record) => [record.path, record])),
    [symbol.shardSymbols],
  );
  const contributionSubject = contributionSubjectOf(symbol);
  const generatedSections = symbol.record
    ? sectionsForRecord(symbol.record, {
        directory,
        symbolsByPath,
        overloads: symbol.overloads,
        source: manifest.source,
      })
    : overloadSetSections(symbol.overloads);
  const sections = [...generatedSections, ...noteSections];
  const showsContents = sections.length >= MINIMUM_SECTIONS_FOR_CONTENTS;
  const { openSectionIds, setSectionOpen } = useFragmentNavigation(sections);
  const metadata = symbolPageMetadataOf(symbol, manifest.source);
  useDocumentDescription(metadata.description);

  return (
    <div className={`${styles.layout} ${showsContents ? styles.withContents : ''}`}>
      <article className={styles.page}>
        <title>{metadata.title}</title>
        <link rel="canonical" href={canonicalUrl(symbolUrl(metadata.canonicalPath))} />
        <Breadcrumbs items={breadcrumbItemsFor(symbol.record?.path ?? symbol.entry.path, directory)} />
        <SymbolHeader entry={symbol.entry} record={symbol.record} source={manifest.source} />
        {contributionSubject ? (
          <ContributeNotesButton
            subject={contributionSubject}
            notesState={notesState}
            pageUrl={pageUrlOf(symbol.record?.path ?? symbol.entry.path)}
          />
        ) : null}
        {sections.map((pageSection) =>
          pageSection.collapsible ? (
            <CollapsibleSection
              key={pageSection.id}
              id={pageSection.id}
              title={pageSection.title}
              description={pageSection.description}
              count={pageSection.controlled ? pageSection.count : null}
              countLabel={pageSection.countLabel}
              {...(pageSection.controlled
                ? {
                    open: openSectionIds.has(pageSection.id),
                    onOpenChange: (isOpen) => setSectionOpen(pageSection.id, isOpen),
                  }
                : {})}
            >
              {pageSection.content}
            </CollapsibleSection>
          ) : (
            <PageSection key={pageSection.id} id={pageSection.id} title={pageSection.title}>
              {pageSection.content}
            </PageSection>
          ),
        )}
      </article>
      {showsContents ? (
        <aside className={styles.contents}>
          <TableOfContents sections={sections} />
        </aside>
      ) : null}
    </div>
  );
}

function SymbolContent({ symbolPath }) {
  const { directory } = useDataset();
  const symbol = useSymbolRecords(symbolPath);

  if (symbol.status === 'not-found') {
    return (
      <EmptyState title="Symbol not found" headingLevel={1}>
        <meta name="robots" content="noindex" />
        <p>
          <code>{symbolPath}</code> is not part of the dataset for this rippled commit.
        </p>
      </EmptyState>
    );
  }
  if (symbol.status === 'ready') {
    return <SymbolArticle symbol={symbol} />;
  }
  return (
    <>
      <Breadcrumbs items={breadcrumbItemsFor(symbolPath, directory)} />
      {symbol.status === 'loading' ? (
        <LoadingState label={`Loading ${symbol.entry.qualifiedName}…`} />
      ) : (
        <ErrorState title={`${symbol.entry.qualifiedName} could not be loaded`} error={symbol.error} />
      )}
    </>
  );
}

export function SymbolPage() {
  const location = useLocation();
  const symbolPath = symbolPathFromPathname(location.pathname);
  return <SymbolContent key={symbolPath} symbolPath={symbolPath} />;
}
