import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { SOURCE_RELEASE } from '../../contract/constants.js';
import { transactionReferenceAssets } from '../../scripts/build/transaction-reference-files.js';
import { sitemapXml, transactionReferenceSitemapRoutes } from '../../scripts/build/seo-files.js';
import { PROJECT_PATHS } from '../../scripts/documentation/config/pipeline-config.js';
import { transactionReferenceIndex } from '../../scripts/transaction-reference/reference-files.js';
import { transactionReferenceRoutes } from '../../src/config/routes.js';
import { groupedSearch } from '../../src/features/search/services/grouped-search.js';
import { createSearchEngine } from '../../src/features/search/services/search-engine.js';
import { transactionSearchEntriesOf } from '../../src/features/transactions/services/transaction-search-entries.js';
import { createSymbolDirectory } from '../../src/services/documentation/symbol-directory.js';
import {
  readProjectTransactionReference,
  TRANSACTION_REFERENCE_PATH,
} from '../helpers/transaction-reference.js';

const RIPPLED_MACRO = join(
  process.cwd(),
  '.cache',
  'rippled',
  'include/xrpl/protocol/detail/transactions.macro',
);
const POINTER = join(PROJECT_PATHS.datasetOutputDirectory, 'current.json');

const reference = readProjectTransactionReference();
const index = transactionReferenceIndex(reference);

describe('transaction reference data', () => {
  it('is pinned to the documented rippled release and a docs commit', () => {
    expect(reference.source.rippled).toEqual({
      tag: SOURCE_RELEASE.tag,
      commitSha: SOURCE_RELEASE.commitSha,
    });
    expect(reference.source.xrplDocs.commitSha).toMatch(/^[0-9a-f]{40}$/);
    expect(reference.source.xrplDocs.license).toBe('MIT');
  });

  it('holds every result code category with its documented number of codes', () => {
    const counts = Object.fromEntries(
      reference.resultCodes.categories.map((category) => [category.prefix, 0]),
    );
    reference.resultCodes.entries.forEach((entry) => (counts[entry.category] += 1));
    expect(counts).toEqual({ tes: 1, tec: 60, tem: 39, tef: 23, ter: 17, tel: 16 });
  });

  it('distinguishes required, optional, conditional and automatic common fields', () => {
    const requirement = Object.fromEntries(
      reference.commonFields.entries.map((entry) => [entry.name, entry.requirement]),
    );
    expect(requirement).toMatchObject({
      Account: 'required',
      TransactionType: 'required',
      Fee: 'required',
      Sequence: 'required',
      LastLedgerSequence: 'optional',
      Flags: 'optional',
      NetworkID: 'conditional',
      SigningPubKey: 'automatic',
      TxnSignature: 'automatic',
    });
  });

  it('links each transaction to its own official page', () => {
    const urls = [...index.transactionTypes, ...index.pseudoTransactions].map((entry) => entry.docUrl);
    expect(new Set(urls).size).toBe(urls.length);
    expect(index.transactionTypes.find((entry) => entry.name === 'Payment').docUrl).toBe(
      'https://xrpl.org/docs/references/protocol/transactions/types/payment',
    );
  });

  it('records which official examples were normalized, including the completed MPT Payment', () => {
    const examples = [...reference.transactionTypes.entries, ...reference.pseudoTransactions.entries].flatMap(
      (entry) => entry.examples.map((example) => ({ name: entry.name, ...example })),
    );
    expect(
      examples.filter((example) => example.normalizations.length > 0).map((example) => example.name),
    ).toEqual([
      'AMMCreate',
      'Payment',
      'Payment',
      'SponsorshipTransfer',
      'VaultWithdraw',
      'SetFee',
      'UNLModify',
    ]);
    const mpt = examples.find((example) => example.label === 'Sample MPT Payment transaction');
    expect(JSON.parse(mpt.json).TransactionType).toBe('Payment');
    expect(mpt.json.split('\n')[1]).toBe('   "TransactionType": "Payment",');
    expect(mpt.normalizations).toEqual([
      'Removed a trailing comma, which JSON does not allow.',
      'Added the required TransactionType field, which the official example omits.',
    ]);
  });

  it('builds one index, one file per transaction and the license notice', () => {
    const assets = transactionReferenceAssets(TRANSACTION_REFERENCE_PATH);
    expect(assets.size).toBe(1 + 79 + 3 + 1);
    const payment = JSON.parse(assets.get('reference-data/transactions/types/Payment.json').source);
    expect(payment.entry.cppSymbol).toBe('xrpl::Payment');
    expect(JSON.parse(payment.entry.examples[0].json).TransactionType).toBe('Payment');
  });

  it('publishes 87 unique routes and appends them to the sitemap after the C++ pages', () => {
    const routes = transactionReferenceRoutes(index);
    expect(routes).toHaveLength(87);
    expect(new Set(routes).size).toBe(87);
    expect(transactionReferenceSitemapRoutes(TRANSACTION_REFERENCE_PATH)).toEqual(routes);
    const locations = [...sitemapXml(['xrpl'], routes).matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => match[1],
    );
    expect(locations.slice(0, 3)).toEqual([
      'https://xrpld.dev/',
      'https://xrpld.dev/symbols/xrpl',
      'https://xrpld.dev/transactions',
    ]);
    expect(locations).toContain('https://xrpld.dev/transactions/types/Payment');
    expect(locations).toHaveLength(89);
  });
});

describe.skipIf(!existsSync(RIPPLED_MACRO))('transaction reference against the pinned rippled source', () => {
  it('only maps transactions that rippled defines, and lists the undocumented ones', () => {
    const macro = readFileSync(RIPPLED_MACRO, 'utf8');
    const rippledNames = [...macro.matchAll(/^TRANSACTION\(tt\w+,\s*\d+,\s*(\w+)/gm)].map(
      (match) => match[1],
    );
    const documented = [...reference.transactionTypes.entries, ...reference.pseudoTransactions.entries];
    for (const entry of documented) {
      expect(rippledNames).toContain(entry.name);
      expect(entry.cppSymbol).toBe(`xrpl::${entry.name}`);
    }
    expect(rippledNames.filter((name) => !documented.some((entry) => entry.name === name))).toEqual([
      'ConfidentialMPTMirrorUpdate',
      'ConfidentialMPTHolderKeyUpdate',
      'TransactionProposalCreate',
      'TransactionProposalCancel',
    ]);
  });
});

describe.skipIf(!existsSync(POINTER))('global search across both references', () => {
  let cppEngine;
  let transactionEngine;

  beforeAll(() => {
    const { commitSha } = JSON.parse(readFileSync(POINTER, 'utf8'));
    const searchIndex = JSON.parse(
      readFileSync(join(PROJECT_PATHS.datasetOutputDirectory, commitSha, 'search-index.json'), 'utf8'),
    );
    cppEngine = createSearchEngine(createSymbolDirectory(searchIndex).entries());
    transactionEngine = createSearchEngine(transactionSearchEntriesOf(index));
  });

  const search = (query, options = { limit: 10 }) =>
    groupedSearch({ cppEngine, transactionEngine, query, options, transactionLimit: 5 });

  it('returns the Payment class and the Payment transaction type in separate groups', () => {
    const { groups } = search('Payment');
    expect(groups.map((group) => group.label)).toEqual(['C++ Reference', 'Transaction Reference']);
    expect(groups[0].results[0].entry.qualifiedName).toBe('xrpl::Payment');
    expect(groups[1].results[0].entry).toMatchObject({
      name: 'Payment',
      kind: 'transactionType',
      kindLabel: 'transaction type',
      path: '/transactions/types/Payment',
    });
  });

  it('leaves the C++ results exactly as the C++ engine alone ranks them', () => {
    for (const query of ['Payment', 'a', 'Apply', 'xrpl::STTx', 'TER']) {
      expect(search(query).groups[0].results).toEqual(cppEngine.search(query, { limit: 10 }).results);
    }
  });

  it.each([
    ['tecNO_DST', 'resultCode', '/transactions/result-codes#tecNO_DST'],
    ['LastLedgerSequence', 'commonField', '/transactions/common-fields#LastLedgerSequence'],
    ['EnableAmendment', 'pseudoTransaction', '/transactions/pseudo-transactions/EnableAmendment'],
    ['TrustSet', 'transactionType', '/transactions/types/TrustSet'],
  ])('finds %s as a %s', (query, kind, path) => {
    const transactions = search(query).groups.find((group) => group.id === 'transactions');
    expect(transactions.results[0].entry).toMatchObject({ name: query, kind, path });
  });

  it('shows fewer, still top-ranked, suggestions per group when both references match', () => {
    const limitsWhenBothMatch = { cpp: 5, transactions: 3 };
    const both = groupedSearch({
      cppEngine,
      transactionEngine,
      query: 'Payment',
      options: { limit: 10 },
      transactionLimit: 5,
      limitsWhenBothMatch,
    });
    expect(both.groups.map((group) => group.results.length)).toEqual([5, 3]);
    expect(both.groups[0].results).toEqual(cppEngine.search('Payment', { limit: 10 }).results.slice(0, 5));
    expect(both.groups[1].results).toEqual(
      transactionEngine.search('Payment', { limit: 5 }).results.slice(0, 3),
    );
    const cppOnly = groupedSearch({
      cppEngine,
      transactionEngine,
      query: 'ApplyContext',
      options: { limit: 10 },
      transactionLimit: 5,
      limitsWhenBothMatch,
    });
    expect(cppOnly.groups.map((group) => group.id)).toEqual(['cpp']);
    expect(cppOnly.groups[0].results).toEqual(cppEngine.search('ApplyContext', { limit: 10 }).results);
  });

  it('applies the transaction kind filters to the transaction results only', () => {
    const { groups } = search('Payment', { kindFilter: 'transactionTypes', limit: 10 });
    expect(groups.map((group) => group.id)).toEqual(['transactions']);
    expect(groups[0].results.every((result) => result.entry.kind === 'transactionType')).toBe(true);
    const cppOnly = search('Payment', { kindFilter: 'types', limit: 10 });
    expect(cppOnly.groups.map((group) => group.id)).toEqual(['cpp']);
    const scoped = search('Payment', { scopePath: 'xrpl', limit: 10 });
    expect(scoped.groups.map((group) => group.id)).toEqual(['cpp']);
  });
});
