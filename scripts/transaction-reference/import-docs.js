import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { XRPL_DOCS_ORIGIN } from '../../contract/transaction-reference.js';

const TRANSACTIONS_PATH = 'docs/references/protocol/transactions';
const TRANSACTIONS_URL = `${XRPL_DOCS_ORIGIN}/${TRANSACTIONS_PATH}`;
const TRANSACTIONS_MACRO = 'include/xrpl/protocol/detail/transactions.macro';
const TRANSACTORS_DIRECTORY = 'include/xrpl/tx/transactors';
const PSEUDO_TRANSACTION_TAGS = new Set(['ttAMENDMENT', 'ttFEE', 'ttUNL_MODIFY']);
const RESULT_CODE_PAGES = Object.freeze([
  ['tes', 'tes-success'],
  ['tec', 'tec-codes'],
  ['tem', 'tem-codes'],
  ['tef', 'tef-codes'],
  ['ter', 'ter-codes'],
  ['tel', 'tel-codes'],
]);
const RESULT_CODE_TITLES = Object.freeze({
  tes: 'Success',
  tec: 'Claimed cost',
  tem: 'Malformed',
  tef: 'Failure',
  ter: 'Retry',
  tel: 'Local error',
});
const REQUIREMENTS = Object.freeze([
  [/^Yes/, 'required'],
  [/^No/, 'optional'],
  [/^Network-specific$/, 'conditional'],
  [/^Automatically added when signing$/, 'automatic'],
]);

function readText(path) {
  if (!existsSync(path)) {
    throw new Error(`${path} does not exist`);
  }
  return readFileSync(path, 'utf8');
}

function markdownFiles(directory) {
  return readdirSync(directory)
    .filter((name) => name.endsWith('.md') && name !== 'index.md')
    .sort();
}

function withoutMarkup(text) {
  return text
    .replace(/\{%[^%]*%\}/g, '')
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(^|\s)_([^_]+)_(?=\s|$)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
}

function frontmatterValue(markdown, key) {
  const frontmatter = markdown.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
  return frontmatter.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'))?.[1].trim() ?? null;
}

function pageTitle(markdown, path) {
  const title = markdown.match(/^# ([A-Za-z0-9]+)\b/m)?.[1];
  if (!title) {
    throw new Error(`${path} has no transaction name heading`);
  }
  return title;
}

function skipString(text, start) {
  let position = start + 1;
  while (position < text.length && text[position] !== '"') {
    position += text[position] === '\\' ? 2 : 1;
  }
  return position;
}

function nextSignificantCharacter(text, start) {
  let position = start;
  while (position < text.length && /\s/.test(text[position])) {
    position += 1;
  }
  return text[position];
}

export function normalizeJsonExample(rawText) {
  const normalizations = [];
  let output = '';
  let position = 0;
  while (position < rawText.length) {
    const character = rawText[position];
    if (character === '"') {
      const end = skipString(rawText, position);
      output += rawText.slice(position, end + 1);
      position = end + 1;
    } else if (character === '/' && rawText[position + 1] === '/') {
      const lineEnd = rawText.indexOf('\n', position);
      const end = lineEnd === -1 ? rawText.length : lineEnd;
      normalizations.push(`Removed the comment \`${rawText.slice(position, end).trim()}\`.`);
      output = output.replace(/[ \t]+$/, '');
      position = end;
    } else if (character === ',' && ['}', ']'].includes(nextSignificantCharacter(rawText, position + 1))) {
      normalizations.push('Removed a trailing comma, which JSON does not allow.');
      position += 1;
    } else {
      output += character;
      position += 1;
    }
  }
  JSON.parse(output);
  return { json: output, normalizations: [...new Set(normalizations)] };
}

export function withTransactionType(json, normalizations, name) {
  if ('TransactionType' in JSON.parse(json)) {
    return { json, normalizations };
  }
  const lines = json.split('\n');
  const indentation = lines[1]?.match(/^\s*/)[0] || '  ';
  const field = `${indentation}"TransactionType": ${JSON.stringify(name)},`;
  const completed = [lines[0], field, ...lines.slice(1)].join('\n');
  JSON.parse(completed);
  return {
    json: completed,
    normalizations: [
      ...normalizations,
      `Added the required TransactionType field, which the official example omits.`,
    ],
  };
}

function examplesOf(markdown, name, path) {
  const lines = markdown.split('\n');
  const examples = [];
  let label = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const heading = line.match(/^#{2,4}\s+(.*)$/);
    const tab = line.match(/\{%\s*tab\s+label="([^"]+)"/);
    if (heading) {
      label = withoutMarkup(heading[1].replace(/\{%\s*\$frontmatter\.seo\.title\s*%\}/g, name));
    }
    if (tab) {
      label = tab[1];
    }
    if (/^```json\b/.test(line)) {
      const end = lines.indexOf('```', index + 1);
      if (end === -1) {
        throw new Error(`${path} has an unterminated JSON block`);
      }
      const { json, normalizations } = normalizeJsonExample(lines.slice(index + 1, end).join('\n'));
      examples.push({
        label: label ?? `Example ${name} JSON`,
        ...withTransactionType(json, normalizations, name),
      });
      index = end;
    }
  }
  if (examples.length === 0) {
    throw new Error(`${path} has no JSON example`);
  }
  return examples;
}

function rippledTransactions(rippledDirectory) {
  const macro = readText(join(rippledDirectory, TRANSACTIONS_MACRO));
  return [...macro.matchAll(/^TRANSACTION\((tt\w+),\s*\d+,\s*(\w+)/gm)].map(([, tag, name]) => ({
    name,
    isPseudo: PSEUDO_TRANSACTION_TAGS.has(tag),
  }));
}

function transactorHeaders(rippledDirectory) {
  const root = join(rippledDirectory, TRANSACTORS_DIRECTORY);
  const collect = (directory) =>
    readdirSync(directory, { withFileTypes: true }).flatMap((item) => {
      const path = join(directory, item.name);
      if (item.isDirectory()) {
        return collect(path);
      }
      return item.name.endsWith('.h') ? [readFileSync(path, 'utf8')] : [];
    });
  return collect(root).join('\n');
}

function cppMapping(name, rippled, headers) {
  const transaction = rippled.find((candidate) => candidate.name === name);
  if (!transaction) {
    return { cppSymbol: null, cppAliasOf: null };
  }
  const alias = headers.match(new RegExp(`^using ${name} = (\\w+);`, 'm'));
  if (alias) {
    return { cppSymbol: `xrpl::${name}`, cppAliasOf: `xrpl::${alias[1]}` };
  }
  if (new RegExp(`^class ${name}\\b`, 'm').test(headers)) {
    return { cppSymbol: `xrpl::${name}`, cppAliasOf: null };
  }
  throw new Error(`rippled lists ${name} in transactions.macro but no transactor class or alias was found`);
}

function descriptionsOf(existing) {
  return new Map((existing?.entries ?? []).map((entry) => [entry.name ?? entry.code, entry.description]));
}

function transactionEntries({ directory, urlDirectory, rippled, headers, existing, isPseudo }) {
  const descriptions = descriptionsOf(existing);
  return markdownFiles(directory).map((file) => {
    const path = join(directory, file);
    const markdown = readText(path);
    const name = pageTitle(markdown, path);
    const { cppSymbol, cppAliasOf } = cppMapping(name, rippled, headers);
    const entry = {
      name,
      description: descriptions.get(name) ?? '',
      docUrl: `${TRANSACTIONS_URL}/${urlDirectory}/${basename(file, '.md')}`,
      requiredAmendment: frontmatterValue(markdown, 'requiredAmendment'),
      examples: examplesOf(markdown, name, path),
      cppSymbol,
    };
    return isPseudo ? { ...entry, cppAliasOf } : entry;
  });
}

function tableRows(markdown, headerPattern) {
  const lines = markdown.split('\n');
  const start = lines.findIndex((line) => headerPattern.test(line));
  if (start === -1) {
    throw new Error(`No table matches ${headerPattern}`);
  }
  const rows = [];
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith('|')) {
      break;
    }
    rows.push(
      line
        .slice(1, line.lastIndexOf('|'))
        .split(/(?<!\\)\|/)
        .map((cell) => cell.trim()),
    );
  }
  return rows;
}

function headingAnchor(markdown, fieldName) {
  const heading = markdown
    .split('\n')
    .map((line) => line.match(/^##\s+(.+?)\s*$/)?.[1])
    .find((text) => text === fieldName || text === `${fieldName} Field`);
  return heading ? `#${heading.toLowerCase().replace(/\s+/g, '-')}` : '';
}

function commonFields(transactionsDirectory, existing) {
  const markdown = readText(join(transactionsDirectory, 'common-fields.md'));
  const descriptions = descriptionsOf(existing);
  const pageUrl = `${TRANSACTIONS_URL}/common-fields`;
  const entries = tableRows(markdown, /^\|\s*Field\s*\|\s*JSON Type\s*\|/).map(
    ([name, jsonType, internalType, required]) => {
      const fieldName = withoutMarkup(name).replace(/`/g, '');
      const requirementLabel = withoutMarkup(required);
      const requirement = REQUIREMENTS.find(([pattern]) => pattern.test(requirementLabel))?.[1];
      if (!requirement) {
        throw new Error(`Unrecognized requirement for ${fieldName}: ${requirementLabel}`);
      }
      return {
        name: fieldName,
        jsonType: withoutMarkup(jsonType),
        internalType: withoutMarkup(internalType),
        requirement,
        requirementLabel,
        description: descriptions.get(fieldName) ?? '',
        docUrl: `${pageUrl}${headingAnchor(markdown, fieldName)}`,
      };
    },
  );
  return { docUrl: pageUrl, entries };
}

function resultCodeStatus(description) {
  if (/^\*\*DEPRECATED/.test(description)) {
    return 'deprecated';
  }
  if (/Removed in:/.test(description)) {
    return 'removed';
  }
  return /Used internally only/.test(description) ? 'internal' : null;
}

function resultCodes(transactionsDirectory, existing) {
  const descriptions = descriptionsOf(existing);
  const categoryDescriptions = new Map(
    (existing?.categories ?? []).map((category) => [category.prefix, category.description]),
  );
  const resultsDirectory = join(transactionsDirectory, 'transaction-results');
  const categories = [];
  const entries = [];
  for (const [prefix, page] of RESULT_CODE_PAGES) {
    const markdown = readText(join(resultsDirectory, `${page}.md`));
    categories.push({
      prefix,
      title: RESULT_CODE_TITLES[prefix],
      description: categoryDescriptions.get(prefix) ?? '',
      docUrl: `${TRANSACTIONS_URL}/transaction-results/${page}`,
    });
    for (const line of markdown.split('\n')) {
      const row = line.match(new RegExp(`^\\|\\s*\`(${prefix}[A-Z0-9_]+)\`\\s*\\|(.*)\\|\\s*$`));
      if (row) {
        const cells = row[2].split('|').map((cell) => cell.trim());
        const code = row[1];
        entries.push({
          code,
          category: prefix,
          description: descriptions.get(code) ?? '',
          status: resultCodeStatus(cells.at(-1)),
        });
      }
    }
  }
  return { docUrl: `${TRANSACTIONS_URL}/transaction-results`, categories, entries };
}

function gitValue(directory, args) {
  try {
    return execFileSync('git', ['-C', directory, ...args], { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

function docsRevision(docsDirectory, overrides) {
  const commitSha = overrides.commitSha ?? gitValue(docsDirectory, ['rev-parse', 'HEAD']);
  const committedAt =
    overrides.committedAt ?? gitValue(docsDirectory, ['show', '-s', '--format=%cI', 'HEAD']);
  if (!commitSha || !committedAt) {
    throw new Error('Pass --docs-commit and --docs-committed-at, or point --docs at a git checkout');
  }
  return { commitSha, committedAt };
}

function licenseLine(docsDirectory) {
  const license = readText(join(docsDirectory, 'LICENSE'));
  if (!/provided under the MIT License/.test(license)) {
    throw new Error('The xrpl-dev-portal license is no longer the MIT License; review it before importing');
  }
  return 'MIT';
}

export function importTransactionReference({
  docsDirectory,
  rippledDirectory,
  rippledRelease,
  docsOverrides = {},
  existing = {},
  importedOn,
}) {
  const transactionsDirectory = join(docsDirectory, TRANSACTIONS_PATH);
  const rippled = rippledTransactions(rippledDirectory);
  const headers = transactorHeaders(rippledDirectory);
  const revision = docsRevision(docsDirectory, docsOverrides);
  const transactionTypes = transactionEntries({
    directory: join(transactionsDirectory, 'types'),
    urlDirectory: 'types',
    rippled,
    headers,
    existing: existing.transactionTypes,
    isPseudo: false,
  });
  const pseudoTransactions = transactionEntries({
    directory: join(transactionsDirectory, 'pseudo-transaction-types'),
    urlDirectory: 'pseudo-transaction-types',
    rippled,
    headers,
    existing: existing.pseudoTransactions,
    isPseudo: true,
  });
  const documented = new Set([...transactionTypes, ...pseudoTransactions].map((entry) => entry.name));
  return {
    source: {
      xrplDocs: {
        repository: 'https://github.com/XRPLF/xrpl-dev-portal',
        commitSha: revision.commitSha,
        committedAt: revision.committedAt,
        license: licenseLine(docsDirectory),
      },
      rippled: { tag: rippledRelease.tag, commitSha: rippledRelease.commitSha },
      importedOn,
    },
    transactionTypes: { entries: transactionTypes },
    pseudoTransactions: { entries: pseudoTransactions },
    commonFields: commonFields(transactionsDirectory, existing.commonFields),
    resultCodes: resultCodes(transactionsDirectory, existing.resultCodes),
    undocumentedRippledTransactions: rippled
      .filter((transaction) => !documented.has(transaction.name))
      .map((transaction) => transaction.name),
  };
}
