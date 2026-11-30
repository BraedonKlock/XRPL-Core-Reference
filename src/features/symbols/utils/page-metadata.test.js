import { describe, expect, it } from 'vitest';
import {
  classRecord,
  documented,
  functionRecord,
  namespaceRecord,
  TEST_COMMIT_SHA,
} from '../../../../tests/helpers/public-records.js';
import { symbolPageMetadataOf } from './page-metadata.js';

const RELEASE = Object.freeze({ tag: '3.4.1', commitSha: TEST_COMMIT_SHA });
const DEVELOP = Object.freeze({ tag: null, commitSha: TEST_COMMIT_SHA });

function entryOf(record, overrides = {}) {
  const path = record.overloadSet ?? record.path;
  return {
    path,
    name: record.name,
    qualifiedName: record.qualifiedName,
    kind: record.kind,
    role: record.role ?? null,
    brief: null,
    ...overrides,
  };
}

function page(record, overloads = []) {
  return { entry: entryOf(record), record, overloads };
}

function parameter(type) {
  return { name: 'value', type: [{ text: type }], array: null, defaultValue: null, description: [] };
}

const accountOverload = functionRecord('xrpl/isXRP', 'e049e68b', {
  parameters: [parameter('AccountID const&')],
});
const assetOverload = functionRecord('xrpl/isXRP', '0a1b2c3d', {
  parameters: [parameter('Asset const&')],
  documentation: documented('True when the asset is XRP'),
});

describe('symbol page metadata', () => {
  it('keeps the existing title format and describes the symbol from its own data', () => {
    const record = classRecord('xrpl/STObject', { documentation: documented('A serialized object.') });
    expect(symbolPageMetadataOf(page(record), RELEASE)).toEqual({
      title: 'xrpl::STObject class – XRPLD C++ Reference',
      description:
        'xrpl::STObject class in rippled 3.4.1. A serialized object. Declared in include/xrpl/Example.h.',
      canonicalPath: 'xrpl/STObject',
    });
  });

  it('falls back to factual data when the symbol has no brief', () => {
    const record = classRecord('xrpl/Application', {
      location: { declaration: { file: 'src/xrpld/app/main/Application.h', line: 93 }, definition: null },
    });
    expect(symbolPageMetadataOf(page(record), RELEASE).description).toBe(
      'xrpl::Application class in rippled 3.4.1. Declared in src/xrpld/app/main/Application.h.',
    );
  });

  it('uses the definition when there is no separate declaration', () => {
    const record = namespaceRecord('xrpl', {
      location: { declaration: null, definition: { file: 'include/xrpl/basics/algorithm.h', line: 5 } },
    });
    expect(symbolPageMetadataOf(page(record), RELEASE).description).toBe(
      'xrpl namespace in rippled 3.4.1. Declared in include/xrpl/basics/algorithm.h.',
    );
  });

  it('ends a brief without punctuation as a sentence', () => {
    const record = classRecord('xrpl/X', { documentation: documented('different ways to accept') });
    expect(symbolPageMetadataOf(page(record), RELEASE).description).toContain(
      'different ways to accept. Declared',
    );
  });

  it('names the commit when the dataset is not a tagged release', () => {
    expect(symbolPageMetadataOf(page(classRecord('xrpl/X')), DEVELOP).description).toMatch(
      /^xrpl::X class in rippled c2534ff\./,
    );
  });

  it('describes an overload set without borrowing one overload brief', () => {
    const symbol = {
      entry: entryOf(accountOverload, { brief: 'True when the asset is XRP' }),
      record: null,
      overloads: [accountOverload, assetOverload],
    };
    expect(symbolPageMetadataOf(symbol, RELEASE)).toEqual({
      title: 'xrpl::isXRP function – XRPLD C++ Reference',
      description: 'xrpl::isXRP function in rippled 3.4.1.',
      canonicalPath: 'xrpl/isXRP',
    });
  });

  it('gives each overload of a set its own title, description and canonical URL', () => {
    const metadata = symbolPageMetadataOf(page(assetOverload, [accountOverload, assetOverload]), RELEASE);
    expect(metadata).toEqual({
      title: 'xrpl::isXRP(Asset const&) function – XRPLD C++ Reference',
      description:
        'xrpl::isXRP(Asset const&) function in rippled 3.4.1. True when the asset is XRP. Declared in include/xrpl/Example.h.',
      canonicalPath: 'xrpl/isXRP/0a1b2c3d',
    });
  });

  it('points the only overload of a function at its set page', () => {
    const metadata = symbolPageMetadataOf(page(accountOverload, [accountOverload]), RELEASE);
    expect(metadata.canonicalPath).toBe('xrpl/isXRP');
    expect(metadata.title).toBe('xrpl::isXRP function – XRPLD C++ Reference');
  });

  it('keeps the qualified name for overloads whose name is not its suffix', () => {
    const conversion = functionRecord('xrpl/STVector256/operator-conversion-std%3A%3Avector', 'aaaaaaaa', {
      name: 'operator std::vector< uint256 >',
      qualifiedName: 'xrpl::STVector256::vector< uint256 >',
      role: 'conversion',
    });
    const other = functionRecord('xrpl/STVector256/operator-conversion-std%3A%3Avector', 'bbbbbbbb');
    expect(symbolPageMetadataOf(page(conversion, [conversion, other]), RELEASE).title).toBe(
      'xrpl::STVector256::vector< uint256 > conversion operator – XRPLD C++ Reference',
    );
  });
});
