import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PROJECT_PATHS } from '../../scripts/documentation/config/pipeline-config.js';
import {
  ARCHITECTURE_SYMBOLS,
  ESSENTIAL_TYPES,
  FEATURED_NAMESPACES,
  START_SYMBOL,
} from '../../src/config/site.js';

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function publishedRows() {
  const dataDirectory = PROJECT_PATHS.datasetOutputDirectory;
  const pointer = readJson(join(dataDirectory, 'current.json'));
  const index = readJson(join(dataDirectory, pointer.commitSha, 'search-index.json'));
  return index.rows.map((row) =>
    Object.fromEntries(index.columns.map((column, position) => [column, row[position]])),
  );
}

describe('homepage symbols', () => {
  const rows = publishedRows();
  const rowsNamed = (name) => rows.filter((row) => row.qualifiedName === name);

  it.each([...ARCHITECTURE_SYMBOLS, ...ESSENTIAL_TYPES, START_SYMBOL])(
    '%s resolves to exactly one documented class, struct or type alias',
    (name) => {
      const matches = rowsNamed(name);
      expect(matches).toHaveLength(1);
      expect(['class', 'struct', 'typeAlias']).toContain(matches[0].kind);
    },
  );

  it.each(FEATURED_NAMESPACES)('%s resolves to exactly one documented namespace', (name) => {
    const matches = rowsNamed(name);
    expect(matches).toHaveLength(1);
    expect(matches[0].kind).toBe('namespace');
  });

  it('features each symbol once', () => {
    const featured = [...ARCHITECTURE_SYMBOLS, ...ESSENTIAL_TYPES, ...FEATURED_NAMESPACES];
    expect(new Set(featured).size).toBe(featured.length);
  });
});
