import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';
import { SEARCH_INDEX_COLUMNS } from '../../contract/constants.js';
import { createSymbolDirectory } from '../../src/services/documentation/symbol-directory.js';
import { readPublishedDataset, robotsTxt, seoFiles, sitemapPathsOf, sitemapXml } from './seo-files.js';

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ORIGIN = 'https://xrpld.dev';

function row({ path, qualifiedName, kind, scope = null, role = null }) {
  const values = { path, name: path.split('/').pop(), qualifiedName, kind, role, scope };
  return SEARCH_INDEX_COLUMNS.map((column) => values[column] ?? null);
}

function record(path, status, extra = {}) {
  return { path, documentation: { status }, ...extra };
}

const FIXTURE = Object.freeze({
  searchIndex: {
    columns: SEARCH_INDEX_COLUMNS,
    rows: [
      row({ path: 'xrpl', qualifiedName: 'xrpl', kind: 'namespace' }),
      row({ path: 'xrpl/STTx', qualifiedName: 'xrpl::STTx', kind: 'class', scope: 'xrpl' }),
      row({ path: 'xrpl/TER', qualifiedName: 'xrpl::TER', kind: 'typeAlias', scope: 'xrpl' }),
      row({ path: 'xrpl/isXRP', qualifiedName: 'xrpl::isXRP', kind: 'function', scope: 'xrpl' }),
      row({ path: 'GlobalThing', qualifiedName: 'GlobalThing', kind: 'variable' }),
      row({ path: 'xrpl/STTx/Kind', qualifiedName: 'xrpl::STTx::Kind', kind: 'enum', scope: 'xrpl::STTx' }),
      row({
        path: 'xrpl/STTx/size',
        qualifiedName: 'xrpl::STTx::size',
        kind: 'function',
        scope: 'xrpl::STTx',
      }),
      row({
        path: 'xrpl/STTx/view',
        qualifiedName: 'xrpl::STTx::view',
        kind: 'function',
        scope: 'xrpl::STTx',
      }),
      row({
        path: 'xrpl/STTx/noted',
        qualifiedName: 'xrpl::STTx::noted',
        kind: 'function',
        scope: 'xrpl::STTx',
      }),
      row({
        path: 'xrpl/STTx/drafted',
        qualifiedName: 'xrpl::STTx::drafted',
        kind: 'function',
        scope: 'xrpl::STTx',
      }),
      row({
        path: 'xrpl/STTx/field_',
        qualifiedName: 'xrpl::STTx::field_',
        kind: 'variable',
        scope: 'xrpl::STTx',
      }),
      row({
        path: 'xrpl/STTx/hidden_',
        qualifiedName: 'xrpl::STTx::hidden_',
        kind: 'variable',
        scope: 'xrpl::STTx',
      }),
      row({
        path: 'std/hash%3Cxrpl%3A%3AAccountID%3E',
        qualifiedName: 'std::hash< xrpl::AccountID >',
        kind: 'struct',
        scope: 'std',
      }),
    ],
  },
  shards: [
    [
      record('xrpl/STTx/size/0a1b2c3d', 'absent', { overloadSet: 'xrpl/STTx/size' }),
      record('xrpl/STTx/size/1a1b2c3d', 'present', { overloadSet: 'xrpl/STTx/size' }),
      record('xrpl/STTx/view/2a1b2c3d', 'absent', { overloadSet: 'xrpl/STTx/view' }),
    ],
    [record('xrpl/STTx/field_', 'present'), record('xrpl/STTx/hidden_', 'suppressed')],
  ],
});

function sitemapLocations(xml) {
  const parsed = new XMLParser({ isArray: (name) => name === 'url' }).parse(xml);
  return parsed.urlset.url.map((url) => url.loc);
}

describe('sitemap paths', () => {
  const paths = sitemapPathsOf(FIXTURE, new Set(['xrpl::STTx::noted']));

  it('lists compounds, namespace-scope symbols, documented members and members with published notes', () => {
    expect(paths).toEqual([
      'GlobalThing',
      'std/hash%3Cxrpl%3A%3AAccountID%3E',
      'xrpl',
      'xrpl/STTx',
      'xrpl/STTx/Kind',
      'xrpl/STTx/field_',
      'xrpl/STTx/noted',
      'xrpl/STTx/size',
      'xrpl/TER',
      'xrpl/isXRP',
    ]);
  });

  it('leaves out undocumented and suppressed members and members whose only notes are drafts', () => {
    expect(paths).not.toContain('xrpl/STTx/view');
    expect(paths).not.toContain('xrpl/STTx/hidden_');
    expect(paths).not.toContain('xrpl/STTx/drafted');
  });

  it('never lists individual overloads, which share their set page', () => {
    expect(paths.some((path) => /\/[0-9a-f]{8}$/.test(path))).toBe(false);
  });

  it('refuses paths that are not URL-safe instead of publishing them', () => {
    const unsafe = {
      searchIndex: {
        columns: SEARCH_INDEX_COLUMNS,
        rows: [row({ path: 'xrpl/a b', qualifiedName: 'x', kind: 'class' })],
      },
      shards: [],
    };
    expect(() => sitemapPathsOf(unsafe, new Set())).toThrow(/not URL-safe/);
  });
});

describe('sitemap XML', () => {
  it('is valid XML listing the homepage and absolute production URLs without dates or priorities', () => {
    const xml = sitemapXml(['xrpl', 'std/hash%3Cxrpl%3A%3AAccountID%3E']);
    expect(XMLValidator.validate(xml)).toBe(true);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n')).toBe(true);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).not.toMatch(/lastmod|priority|changefreq/);
    expect(sitemapLocations(xml)).toEqual([
      `${ORIGIN}/`,
      `${ORIGIN}/symbols/xrpl`,
      `${ORIGIN}/symbols/std/hash%3Cxrpl%3A%3AAccountID%3E`,
    ]);
  });

  it('escapes XML special characters', () => {
    expect(sitemapXml(['a&b<c>\'"'])).toContain(`<loc>${ORIGIN}/symbols/a&amp;b&lt;c&gt;&apos;&quot;</loc>`);
  });

  it('refuses to exceed the 50,000 URL limit', () => {
    expect(() => sitemapXml(Array.from({ length: 50000 }, (_, index) => `s${index}`))).toThrow(/limit/);
  });
});

describe('robots.txt', () => {
  it('allows everything and points at the production sitemap', () => {
    expect(robotsTxt()).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
  });
});

describe('the published dataset', () => {
  const dataset = readPublishedDataset(join(PROJECT_ROOT, 'public', 'data'));
  const pointer = JSON.parse(readFileSync(join(PROJECT_ROOT, 'public', 'data', 'current.json'), 'utf8'));
  const directory = createSymbolDirectory(dataset.searchIndex);
  const paths = sitemapPathsOf(dataset, new Set());

  it('is found through the current dataset pointer', () => {
    expect(dataset.searchIndex.commitSha).toBe(pointer.commitSha);
    expect(dataset.shards).toHaveLength(dataset.searchIndex.shards.length);
  });

  it('produces unique, sorted paths that the application resolves to their own pages', () => {
    expect(new Set(paths).size).toBe(paths.length);
    expect([...paths].sort()).toEqual(paths);
    for (const path of paths) {
      expect(directory.resolve(path)).toEqual({ entry: directory.get(path), overloadPath: null });
    }
  });

  it('includes every namespace, class, struct, union, concept and enum', () => {
    const included = new Set(paths);
    const compounds = directory
      .entries()
      .filter((entry) => ['namespace', 'class', 'struct', 'union', 'concept', 'enum'].includes(entry.kind));
    expect(compounds.length).toBeGreaterThan(1000);
    expect(compounds.filter((entry) => !included.has(entry.path))).toEqual([]);
  });

  it('includes the homepage symbols', () => {
    for (const path of [
      'xrpl/Application',
      'xrpl/ApplicationImp',
      'xrpl/STObject',
      'xrpl/isXRP',
      'xrpl/keylet',
    ]) {
      expect(paths).toContain(path);
    }
  });
});

function notesDirectoryWith(files) {
  const directory = mkdtempSync(join(tmpdir(), 'xcr-seo-notes-'));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(directory, name)), { recursive: true });
    writeFileSync(join(directory, name), JSON.stringify(content));
  }
  return directory;
}

async function buildSite(plugins) {
  const outputDirectory = mkdtempSync(join(tmpdir(), 'xcr-seo-build-'));
  await build({
    root: PROJECT_ROOT,
    configFile: false,
    logLevel: 'silent',
    publicDir: join(PROJECT_ROOT, 'public'),
    plugins,
    build: { outDir: outputDirectory, emptyOutDir: true, copyPublicDir: false },
  });
  return outputDirectory;
}

describe('the build plugin', () => {
  it('writes the sitemap, robots.txt and social image, using only published notes', async () => {
    const draftOnlyMember = 'xrpl::ApplyContext::journal';
    const publishedMember = 'xrpl::ApplyContext::rawView';
    const notesDirectory = notesDirectoryWith({
      'draft.json': { schemaVersion: 2, symbol: draftOnlyMember, purpose: 'Draft.', draft: true },
      'published.json': { schemaVersion: 2, symbol: publishedMember, purpose: 'Published.' },
    });
    const output = await buildSite([seoFiles({ notesDirectory })]);
    const xml = readFileSync(join(output, 'sitemap.xml'), 'utf8');
    expect(XMLValidator.validate(xml)).toBe(true);
    const locations = sitemapLocations(xml);
    expect(locations[0]).toBe(`${ORIGIN}/`);
    expect(new Set(locations).size).toBe(locations.length);
    expect(locations).toContain(`${ORIGIN}/symbols/xrpl/ApplyContext/rawView`);
    expect(locations).not.toContain(`${ORIGIN}/symbols/xrpl/ApplyContext/journal`);
    expect(readFileSync(join(output, 'robots.txt'), 'utf8')).toBe(robotsTxt());
    expect(readFileSync(join(output, 'images', 'xrpld-logo-black.png'))).toEqual(
      readFileSync(join(PROJECT_ROOT, 'images', 'xrpld-logo-black.png')),
    );
  });

  it('writes nothing for builds that are not served from the production origin', async () => {
    const output = await buildSite([seoFiles({ enabled: false })]);
    expect(existsSync(join(output, 'sitemap.xml'))).toBe(false);
    expect(existsSync(join(output, 'robots.txt'))).toBe(false);
    expect(existsSync(join(output, 'images'))).toBe(false);
  });
});
