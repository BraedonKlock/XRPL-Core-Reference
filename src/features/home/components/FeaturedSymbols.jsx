import { Link } from 'react-router';
import { SymbolList } from '../../../components/navigation/SymbolList.jsx';
import { symbolUrl } from '../../../config/routes.js';
import { useDataset } from '../../../hooks/useDataset.js';
import { useDeveloperNotes } from '../../developer-notes/hooks/useDeveloperNotes.js';
import styles from './HomePage.module.css';

function NotesSummary({ entry, notes, directory }) {
  if (notes.status !== 'ready') {
    return null;
  }
  const { catalog, Markdown } = notes.value;
  const note = catalog.notesFor({ entry }).entry;
  if (note?.purpose) {
    return (
      <div className={styles.purpose}>
        <Markdown source={note.purpose} resolveReference={(target) => catalog.resolve(target, directory)} />
      </div>
    );
  }
  if (note) {
    return null;
  }
  return (
    <span className={styles.missing}>
      No Developer Notes yet ·{' '}
      <Link to={symbolUrl(entry.path)}>
        Add notes <span className="visually-hidden">for {entry.name}</span>
      </Link>
    </span>
  );
}

export function FeaturedSymbols({ qualifiedNames, label }) {
  const { directory } = useDataset();
  const notes = useDeveloperNotes();
  const entries = qualifiedNames.map((name) => directory.findByQualifiedName(name)).filter(Boolean);
  return (
    <SymbolList
      entries={entries}
      label={label}
      renderSummary={(entry) => <NotesSummary entry={entry} notes={notes} directory={directory} />}
    />
  );
}
