import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import {
  commonFieldUrl,
  pseudoTransactionUrl,
  resultCodeUrl,
  TRANSACTION_REFERENCE_ROUTES,
  transactionTypeUrl,
} from '../../../config/routes.js';
import styles from '../../navigation/components/NamespaceTree.module.css';
import { toggledExpansion } from '../../navigation/utils/tree-expansion.js';

const CATEGORY_TITLES = Object.freeze({
  transactionTypes: 'Transaction Types',
  commonFields: 'Common Fields',
  pseudoTransactions: 'Pseudo-Transactions',
  resultCodes: 'Transaction Result Codes',
});
const RESULT_CODE_PREFIX = /^(tes|tec|tem|tef|ter|tel)/;

const categoryKey = (category) => `category:${category}`;

function itemKey(category, name) {
  return `${category}:${name}`;
}

function childPathOf(pathname, route) {
  return pathname.startsWith(`${route}/`) ? decodeURIComponent(pathname.slice(route.length + 1)) : null;
}

function resultCodeKeys(anchor) {
  const prefix = anchor.match(RESULT_CODE_PREFIX)?.[1];
  if (!prefix) {
    return { activeKey: categoryKey('resultCodes'), ancestors: [categoryKey('resultCodes')] };
  }
  const prefixKey = itemKey('resultPrefix', prefix);
  const ancestors = [categoryKey('resultCodes'), prefixKey];
  return anchor === prefix
    ? { activeKey: prefixKey, ancestors }
    : { activeKey: itemKey('resultCode', anchor), ancestors };
}

export function activeTransactionTreeKeys(pathname, hash) {
  const path = pathname.replace(/\/+$/, '');
  const anchor = hash.length > 1 ? decodeURIComponent(hash.slice(1)) : '';
  const routes = TRANSACTION_REFERENCE_ROUTES;
  for (const [category, kind] of [
    ['transactionTypes', 'transactionType'],
    ['pseudoTransactions', 'pseudoTransaction'],
  ]) {
    const name = childPathOf(path, routes[category]);
    if (path === routes[category] || name) {
      return {
        activeKey: name ? itemKey(kind, name) : categoryKey(category),
        ancestors: [categoryKey(category)],
      };
    }
  }
  if (path === routes.commonFields) {
    return {
      activeKey: anchor ? itemKey('commonField', anchor) : categoryKey('commonFields'),
      ancestors: [categoryKey('commonFields')],
    };
  }
  if (path === routes.resultCodes) {
    return resultCodeKeys(anchor);
  }
  return { activeKey: null, ancestors: [] };
}

function withKeysExpanded(expandedKeys, keys) {
  const missing = keys.filter((key) => !expandedKeys.has(key));
  return missing.length === 0 ? expandedKeys : new Set([...expandedKeys, ...missing]);
}

function leaf(key, label, to) {
  return { key, label, to, children: [] };
}

function treeOf(index) {
  const resultCategories = index.resultCodes.categories.map((category) => ({
    key: itemKey('resultPrefix', category.prefix),
    label: `${category.prefix} – ${category.title}`,
    to: `${TRANSACTION_REFERENCE_ROUTES.resultCodes}#${category.prefix}`,
    children: index.resultCodes.entries
      .filter((entry) => entry.category === category.prefix)
      .map((entry) => leaf(itemKey('resultCode', entry.code), entry.code, resultCodeUrl(entry.code))),
  }));
  return [
    {
      key: categoryKey('transactionTypes'),
      label: CATEGORY_TITLES.transactionTypes,
      to: TRANSACTION_REFERENCE_ROUTES.transactionTypes,
      children: index.transactionTypes.map((entry) =>
        leaf(itemKey('transactionType', entry.name), entry.name, transactionTypeUrl(entry.name)),
      ),
    },
    {
      key: categoryKey('commonFields'),
      label: CATEGORY_TITLES.commonFields,
      to: TRANSACTION_REFERENCE_ROUTES.commonFields,
      children: index.commonFields.entries.map((entry) =>
        leaf(itemKey('commonField', entry.name), entry.name, commonFieldUrl(entry.name)),
      ),
    },
    {
      key: categoryKey('pseudoTransactions'),
      label: CATEGORY_TITLES.pseudoTransactions,
      to: TRANSACTION_REFERENCE_ROUTES.pseudoTransactions,
      children: index.pseudoTransactions.map((entry) =>
        leaf(itemKey('pseudoTransaction', entry.name), entry.name, pseudoTransactionUrl(entry.name)),
      ),
    },
    {
      key: categoryKey('resultCodes'),
      label: CATEGORY_TITLES.resultCodes,
      to: TRANSACTION_REFERENCE_ROUTES.resultCodes,
      children: resultCategories,
    },
  ];
}

function scrollableAncestorOf(element) {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const { overflowY } = getComputedStyle(parent);
    if (overflowY === 'auto' || overflowY === 'scroll') {
      return parent;
    }
  }
  return null;
}

function revealInSidebar(element) {
  const container = scrollableAncestorOf(element);
  if (!container) {
    return;
  }
  const containerBox = container.getBoundingClientRect();
  const elementBox = element.getBoundingClientRect();
  const offset = elementBox.top - containerBox.top - (container.clientHeight - elementBox.height) / 2;
  container.scrollTop += offset;
}

function TreeRow({ node, activeKey, expandedKeys, onToggle }) {
  const rowReference = useRef(null);
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedKeys.has(node.key);
  const isActive = node.key === activeKey;

  useEffect(() => {
    if (isActive && rowReference.current) {
      revealInSidebar(rowReference.current);
    }
  }, [isActive]);

  const rowClassName = [styles.row, isActive && styles.active, isExpanded && styles.expanded]
    .filter(Boolean)
    .join(' ');

  return (
    <li>
      <div className={rowClassName} ref={rowReference}>
        {hasChildren ? (
          <button
            type="button"
            className={styles.toggle}
            aria-expanded={isExpanded}
            aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${node.label}`}
            onClick={() => onToggle(node.key)}
          >
            <span className={styles.chevron} aria-hidden="true">
              {'›'}
            </span>
          </button>
        ) : (
          <span className={styles.spacer} aria-hidden="true" />
        )}
        <Link to={node.to} className={styles.link} aria-current={isActive ? 'page' : undefined}>
          <span className={styles.name} title={node.label}>
            {node.label}
          </span>
        </Link>
      </div>
      {hasChildren && isExpanded ? (
        <ul className={styles.group}>
          {node.children.map((child) => (
            <TreeRow
              key={child.key}
              node={child}
              activeKey={activeKey}
              expandedKeys={expandedKeys}
              onToggle={onToggle}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function TransactionReferenceTree({ index }) {
  const { pathname, hash } = useLocation();
  const { activeKey, ancestors } = activeTransactionTreeKeys(pathname, hash);
  const [expandedKeys, setExpandedKeys] = useState(() => withKeysExpanded(new Set(), ancestors));
  const [revealedKey, setRevealedKey] = useState(activeKey);
  const tree = useMemo(() => (index ? treeOf(index) : null), [index]);

  if (activeKey !== revealedKey) {
    setRevealedKey(activeKey);
    setExpandedKeys((current) => withKeysExpanded(current, ancestors));
  }

  const handleToggle = useCallback((key) => setExpandedKeys((current) => toggledExpansion(current, key)), []);

  if (!tree) {
    return null;
  }
  return (
    <ul className={styles.tree}>
      {tree.map((node) => (
        <TreeRow
          key={node.key}
          node={node}
          activeKey={activeKey}
          expandedKeys={expandedKeys}
          onToggle={handleToggle}
        />
      ))}
    </ul>
  );
}
