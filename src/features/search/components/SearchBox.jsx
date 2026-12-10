import { useDeferredValue, useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { searchUrl } from '../../../config/routes.js';
import { useTransactionSearchEngine } from '../../transactions/hooks/useTransactionSearchEngine.js';
import { useSearchEngine } from '../hooks/useSearchEngine.js';
import { groupedSearch } from '../services/grouped-search.js';
import styles from './SearchBox.module.css';
import { SearchResultContent, searchResultClassName } from './SearchResultItem.jsx';

const SUGGESTION_LIMIT = 10;
const TRANSACTION_SUGGESTION_LIMIT = 5;
const SUGGESTION_LIMITS_WHEN_BOTH_MATCH = Object.freeze({ cpp: 5, transactions: 3 });
const SHORTCUT_KEY = '/';

function isTypingTarget(element) {
  return (
    element instanceof HTMLElement &&
    (element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName))
  );
}

export function SearchBox() {
  const engine = useSearchEngine();
  const transactionEngine = useTransactionSearchEngine();
  const navigate = useNavigate();
  const inputReference = useRef(null);
  const listboxId = useId();
  const [query, setQuery] = useState('');
  const [isOpen, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const deferredQuery = useDeferredValue(query);
  const { groups, hasTransactionResults, total, options } = groupedSearch({
    cppEngine: engine,
    transactionEngine,
    query: deferredQuery,
    options: { limit: SUGGESTION_LIMIT },
    transactionLimit: TRANSACTION_SUGGESTION_LIMIT,
    limitsWhenBothMatch: SUGGESTION_LIMITS_WHEN_BOTH_MATCH,
  });
  const hasQuery = deferredQuery.trim().length > 0;
  const isExpanded = isOpen && hasQuery;

  useEffect(() => {
    const focusOnShortcut = (event) => {
      if (event.key === SHORTCUT_KEY && !event.ctrlKey && !event.metaKey && !isTypingTarget(event.target)) {
        event.preventDefault();
        inputReference.current?.focus();
      }
    };
    window.addEventListener('keydown', focusOnShortcut);
    return () => window.removeEventListener('keydown', focusOnShortcut);
  }, []);

  const reset = () => {
    setQuery('');
    setOpen(false);
    setActiveIndex(-1);
    inputReference.current?.blur();
  };

  const goTo = (url) => {
    reset();
    navigate(url);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown' && options.length > 0) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => (index + 1) % options.length);
    } else if (event.key === 'ArrowUp' && options.length > 0) {
      event.preventDefault();
      setActiveIndex((index) => (index <= 0 ? options.length - 1 : index - 1));
    } else if (event.key === 'Enter' && query.trim()) {
      event.preventDefault();
      const active = options[activeIndex];
      goTo(active ? active.url : searchUrl(query.trim()));
    } else if (event.key === 'Escape') {
      reset();
    }
  };

  const optionId = (index) => `${listboxId}-option-${index}`;

  const renderOption = (option, index) => (
    <li
      key={option.url}
      id={optionId(index)}
      className={styles.option}
      role="option"
      aria-selected={index === activeIndex}
      onClick={() => goTo(option.url)}
    >
      <div className={searchResultClassName}>
        <SearchResultContent result={option.result} />
      </div>
    </li>
  );

  return (
    <div className={styles.search} role="search" aria-label="Site search">
      <span className={styles.icon} aria-hidden="true">
        {'⌕'}
      </span>
      <input
        ref={inputReference}
        className={styles.input}
        type="search"
        placeholder="Search classes, methods, types…  ( / )"
        aria-label="Search the reference"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isExpanded}
        aria-controls={listboxId}
        aria-activedescendant={isExpanded && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
      />
      {isExpanded ? (
        <div className={styles.panel} onMouseDown={(event) => event.preventDefault()}>
          {options.length === 0 ? (
            <p className={styles.empty}>No symbols match “{deferredQuery.trim()}”.</p>
          ) : hasTransactionResults ? (
            <div id={listboxId} role="listbox" aria-label="Search suggestions">
              {groups.map((group) => (
                <ul
                  key={group.id}
                  className={styles.options}
                  role="group"
                  aria-labelledby={`${listboxId}-${group.id}`}
                >
                  <li id={`${listboxId}-${group.id}`} role="presentation" className={styles.groupLabel}>
                    {group.label}
                  </li>
                  {options.map((option, index) =>
                    option.groupId === group.id ? renderOption(option, index) : null,
                  )}
                </ul>
              ))}
            </div>
          ) : (
            <ul id={listboxId} className={styles.options} role="listbox" aria-label="Search suggestions">
              {options.map(renderOption)}
            </ul>
          )}
          {total > options.length ? (
            <Link
              className={styles.footer}
              to={searchUrl(deferredQuery.trim())}
              tabIndex={-1}
              onClick={reset}
            >
              See all {total.toLocaleString('en-US')} results
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
