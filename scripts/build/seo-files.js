import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DATASET_FILES } from '../../contract/constants.js';
import { currentDatasetPointerSchema, manifestSchema, searchIndexSchema } from '../../contract/schema.js';
import { TRANSACTION_REFERENCE_DIRECTORY } from '../../contract/transaction-reference.js';
import { canonicalUrl, HOME_ROUTE, symbolUrl, transactionReferenceRoutes } from '../../src/config/routes.js';
import {
  readTransactionReference,
  transactionReferenceIndex,
} from '../transaction-reference/reference-files.js';
import { DEVELOPER_NOTES_DIRECTORY, publishedNoteSources } from './exclude-draft-notes.js';

export const SITEMAP_FILE = 'sitemap.xml';
export const ROBOTS_FILE = 'robots.txt';
export const SOCIAL_IMAGE_SOURCE = join('images', 'xrpld-logo-black.png');
export const SOCIAL_IMAGE_FILE = 'images/xrpld-logo-black.png';
const DATA_DIRECTORY = 'data';
const MAXIMUM_SITEMAP_URLS = 50000;
const MAXIMUM_SITEMAP_BYTES = 50 * 1024 * 1024;
const STANDALONE_KINDS = new Set(['namespace', 'class', 'struct', 'union', 'concept', 'enum']);
const PUBLISHED_PATH = /^(?:[A-Za-z0-9_~.-]|%[0-9A-F]{2})+(?:\/(?:[A-Za-z0-9_~.-]|%[0-9A-F]{2})+)*$/;
const XML_ESCAPES = Object.freeze({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' });

function readJson(path, schema) {
  if (!existsSync(path)) {
    throw new Error(`SEO files need ${path}, which does not exist.`);
  }
  const result = schema.safeParse(JSON.parse(readFileSync(path, 'utf8')));
  if (!result.success) {
    throw new Error(`${path} does not match the data contract.`);
  }
  return result.data;
}

export function readPublishedDataset(dataDirectory) {
  const pointer = readJson(join(dataDirectory, DATASET_FILES.currentPointer), currentDatasetPointerSchema);
  const manifest = readJson(join(dataDirectory, pointer.manifest), manifestSchema);
  if (manifest.source.commitSha !== pointer.commitSha) {
    throw new Error(`The manifest describes ${manifest.source.commitSha}, expected ${pointer.commitSha}.`);
  }
  const datasetDirectory = join(dataDirectory, pointer.commitSha);
  const searchIndex = readJson(join(datasetDirectory, manifest.files.searchIndex.path), searchIndexSchema);
  const shardDirectory = join(datasetDirectory, manifest.files.shards.directory);
  const shards = searchIndex.shards.map(
    (shard) => JSON.parse(readFileSync(join(shardDirectory, `${shard}.json`), 'utf8')).symbols,
  );
  return { searchIndex, shards };
}

function documentedPathsOf(shards) {
  const documented = new Set();
  for (const records of shards) {
    for (const record of records) {
      if (record.documentation.status === 'present') {
        documented.add(record.overloadSet ?? record.path);
      }
    }
  }
  return documented;
}

export function sitemapPathsOf({ searchIndex, shards }, noteSymbols) {
  const column = Object.fromEntries(searchIndex.columns.map((name, position) => [name, position]));
  const entries = searchIndex.rows.map((row) => ({
    path: row[column.path],
    qualifiedName: row[column.qualifiedName],
    kind: row[column.kind],
    scope: row[column.scope],
  }));
  const namespaces = new Set(
    entries.filter((entry) => entry.kind === 'namespace').map((entry) => entry.qualifiedName),
  );
  const documented = documentedPathsOf(shards);
  const paths = entries
    .filter(
      (entry) =>
        STANDALONE_KINDS.has(entry.kind) ||
        entry.scope === null ||
        namespaces.has(entry.scope) ||
        documented.has(entry.path) ||
        noteSymbols.has(entry.qualifiedName),
    )
    .map((entry) => entry.path);
  for (const path of paths) {
    if (!PUBLISHED_PATH.test(path)) {
      throw new Error(`The dataset contains a symbol path that is not URL-safe: ${JSON.stringify(path)}`);
    }
  }
  return [...new Set(paths)].sort();
}

function escapeXml(text) {
  return text.replace(/[&<>"']/g, (character) => XML_ESCAPES[character]);
}

export function sitemapXml(symbolPaths, additionalRoutes = []) {
  const urls = [
    canonicalUrl(HOME_ROUTE),
    ...symbolPaths.map((path) => canonicalUrl(symbolUrl(path))),
    ...additionalRoutes.map((route) => canonicalUrl(route)),
  ];
  if (urls.length > MAXIMUM_SITEMAP_URLS) {
    throw new Error(`The sitemap would list ${urls.length} URLs; the limit is ${MAXIMUM_SITEMAP_URLS}.`);
  }
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((url) => `<url><loc>${escapeXml(url)}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');
  if (Buffer.byteLength(xml) > MAXIMUM_SITEMAP_BYTES) {
    throw new Error(`The sitemap exceeds ${MAXIMUM_SITEMAP_BYTES} bytes.`);
  }
  return xml;
}

export function robotsTxt() {
  return `User-agent: *\nAllow: /\n\nSitemap: ${canonicalUrl(`/${SITEMAP_FILE}`)}\n`;
}

function publishedNoteSymbols(notesDirectory) {
  return new Set(Object.values(publishedNoteSources(notesDirectory)).map((note) => note.symbol));
}

export function transactionReferenceSitemapRoutes(referenceDirectory) {
  return transactionReferenceRoutes(transactionReferenceIndex(readTransactionReference(referenceDirectory)));
}

export function seoFiles({ enabled = true, notesDirectory = null, referenceDirectory = null } = {}) {
  let root = null;
  let dataDirectory = null;
  let resolvedNotesDirectory = null;
  let resolvedReferenceDirectory = null;
  return {
    name: 'xcr-seo-files',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      dataDirectory = config.publicDir ? join(config.publicDir, DATA_DIRECTORY) : null;
      resolvedNotesDirectory = notesDirectory ?? resolve(config.root, DEVELOPER_NOTES_DIRECTORY);
      resolvedReferenceDirectory =
        referenceDirectory ?? resolve(config.root, TRANSACTION_REFERENCE_DIRECTORY);
    },
    generateBundle() {
      if (!enabled || !dataDirectory) {
        return;
      }
      const paths = sitemapPathsOf(
        readPublishedDataset(dataDirectory),
        publishedNoteSymbols(resolvedNotesDirectory),
      );
      this.emitFile({
        type: 'asset',
        fileName: SITEMAP_FILE,
        source: sitemapXml(paths, transactionReferenceSitemapRoutes(resolvedReferenceDirectory)),
      });
      this.emitFile({ type: 'asset', fileName: ROBOTS_FILE, source: robotsTxt() });
      this.emitFile({
        type: 'asset',
        fileName: SOCIAL_IMAGE_FILE,
        source: readFileSync(join(root, SOCIAL_IMAGE_SOURCE)),
      });
    },
  };
}
