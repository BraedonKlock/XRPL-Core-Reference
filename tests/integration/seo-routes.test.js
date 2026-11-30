import { describe, expect, it } from 'vitest';
import { readPublishedDataset, sitemapPathsOf } from '../../scripts/build/seo-files.js';
import { PROJECT_PATHS } from '../../scripts/documentation/config/pipeline-config.js';
import { classifyRoute, createSymbolResolver } from '../../scripts/deployment/production-server.js';
import { symbolUrl } from '../../src/config/routes.js';
import { selectSymbolRecords } from '../../src/features/symbols/utils/select-symbol-records.js';
import { symbolPageMetadataOf } from '../../src/features/symbols/utils/page-metadata.js';
import { createSymbolDirectory } from '../../src/services/documentation/symbol-directory.js';

const SOURCE = Object.freeze({ tag: '3.4.1', commitSha: '00e640751460c137636fdb6dae6b4280de355d81' });

describe('published symbol URLs', () => {
  const dataset = readPublishedDataset(PROJECT_PATHS.datasetOutputDirectory);
  const directory = createSymbolDirectory(dataset.searchIndex);
  const server = createSymbolResolver(dataset.searchIndex);
  const records = dataset.shards.flat();
  const recordsByShard = new Map(
    dataset.searchIndex.shards.map((shard, position) => [shard, dataset.shards[position]]),
  );
  const entryPaths = directory.entries().map((entry) => entry.path);
  const overloadPaths = records.filter((record) => record.overloadSet).map((record) => record.path);

  function pageFor(symbolPath) {
    const resolution = directory.resolve(symbolPath);
    if (!resolution) {
      return null;
    }
    const selection = selectSymbolRecords(recordsByShard.get(resolution.entry.shard), resolution);
    return selection && { entry: resolution.entry, ...selection };
  }

  it('covers every symbol and every overload, including percent-encoded paths', () => {
    expect(entryPaths.length).toBe(dataset.searchIndex.rows.length);
    expect(overloadPaths.length).toBeGreaterThan(10000);
    expect([...entryPaths, ...overloadPaths].filter((path) => path.includes('%')).length).toBeGreaterThan(
      200,
    );
  });

  it('serves every symbol and overload URL that the application renders, with or without a trailing slash', () => {
    const disagreements = [];
    for (const symbolPath of [...entryPaths, ...overloadPaths]) {
      const renders = pageFor(symbolPath) !== null;
      for (const route of [symbolUrl(symbolPath), `${symbolUrl(symbolPath)}/`]) {
        const served = classifyRoute(route, server) === 'page';
        if (!renders || !served) {
          disagreements.push({ route, renders, served });
        }
      }
    }
    expect(disagreements).toEqual([]);
  });

  it('agrees with the application about paths that do not exist', () => {
    const missing = [
      'xrpl/NoSuchSymbol',
      'xrpl/Application/00000000',
      'xrpl/isXRP/not-a-hash',
      'xrpl/isXRP/E049E68B',
      'beast/detail/AgedAssociativeContainerExtractT%3cfalse%3e',
      'beast/detail/AgedAssociativeContainerExtractT<false>',
      'xrpl//Application',
    ];
    for (const symbolPath of missing) {
      expect(directory.resolve(symbolPath), symbolPath).toBeNull();
      expect(classifyRoute(symbolUrl(symbolPath), server), symbolPath).toBe('missing');
    }
  });

  it('makes every sitemap URL the canonical URL of its own page', () => {
    const mismatches = sitemapPathsOf(dataset, new Set())
      .map((symbolPath) => [symbolPath, symbolPageMetadataOf(pageFor(symbolPath), SOURCE).canonicalPath])
      .filter(([symbolPath, canonicalPath]) => symbolPath !== canonicalPath);
    expect(mismatches).toEqual([]);
  });

  it('gives each overload page a canonical URL that is itself or its single-overload set', () => {
    for (const symbolPath of overloadPaths) {
      const page = pageFor(symbolPath);
      const { canonicalPath } = symbolPageMetadataOf(page, SOURCE);
      expect(canonicalPath).toBe(page.overloads.length > 1 ? symbolPath : page.entry.path);
    }
  });

  it('gives every sitemap page a unique title and description', () => {
    const metadata = sitemapPathsOf(dataset, new Set()).map((symbolPath) =>
      symbolPageMetadataOf(pageFor(symbolPath), SOURCE),
    );
    expect(new Set(metadata.map(({ title }) => title)).size).toBe(metadata.length);
    expect(new Set(metadata.map(({ description }) => description)).size).toBe(metadata.length);
  });
});
