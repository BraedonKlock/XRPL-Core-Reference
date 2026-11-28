import { useId, useMemo, useRef, useState } from 'react';
import { createMemberFilter } from '../utils/member-filter.js';
import styles from './FilterableMemberTable.module.css';
import { MemberTable, typeOf } from './MemberTable.jsx';

function shownMessage(shown, total, query) {
  if (!query) {
    return '';
  }
  return shown === 0 ? `No members match ${query}` : `${shown} of ${total} members shown`;
}

export function FilterableMemberTable({ members, label, showsKind = false, rowIdOf = null }) {
  const [query, setQuery] = useState('');
  const inputId = useId();
  const inputReference = useRef(null);
  const filterMembers = useMemo(() => createMemberFilter(members), [members]);
  const visibleMembers = useMemo(() => filterMembers(query), [filterMembers, query]);
  const showsTypeColumn = useMemo(() => members.some((record) => typeOf(record)), [members]);
  const trimmedQuery = query.trim();

  const clear = () => {
    setQuery('');
    inputReference.current?.focus();
  };

  return (
    <div className={styles.filterable}>
      <div className={styles.filter}>
        <label htmlFor={inputId} className="visually-hidden">
          Filter {label}
        </label>
        <input
          ref={inputReference}
          id={inputId}
          type="search"
          className={styles.input}
          value={query}
          placeholder="Filter by name or signature"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && query) {
              event.preventDefault();
              setQuery('');
            }
          }}
        />
        {query ? (
          <button type="button" className={styles.clear} aria-label={`Clear ${label} filter`} onClick={clear}>
            <span aria-hidden="true">×</span>
          </button>
        ) : null}
      </div>
      <p role="status" className="visually-hidden">
        {shownMessage(visibleMembers.length, members.length, trimmedQuery)}
      </p>
      {visibleMembers.length > 0 ? (
        <MemberTable
          members={visibleMembers}
          label={label}
          showsKind={showsKind}
          rowIdOf={rowIdOf}
          showsTypeColumn={showsTypeColumn}
        />
      ) : (
        <p className={styles.empty}>No members match “{trimmedQuery}”.</p>
      )}
    </div>
  );
}
