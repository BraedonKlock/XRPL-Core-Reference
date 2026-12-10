import { describe, expect, it } from 'vitest';
import { normalizeJsonExample, withTransactionType } from './import-docs.js';

describe('normalizeJsonExample', () => {
  it('leaves valid JSON byte for byte unchanged', () => {
    const text = '{\n  "TransactionType": "Payment",\n  "Fee": "12"\n}';
    expect(normalizeJsonExample(text)).toEqual({ json: text, normalizations: [] });
  });

  it('removes trailing commas before closing braces and brackets, keeping the layout', () => {
    const { json, normalizations } = normalizeJsonExample('{\n  "Paths": [\n    1,\n  ],\n  "Fee": "12",\n}');
    expect(json).toBe('{\n  "Paths": [\n    1\n  ],\n  "Fee": "12"\n}');
    expect(normalizations).toEqual(['Removed a trailing comma, which JSON does not allow.']);
  });

  it('removes line comments and the spaces before them', () => {
    const { json, normalizations } = normalizeJsonExample(
      '{\n  "SponsorFlags": 2,    // spfSponsorReserve\n  "Flags": 0\n}',
    );
    expect(json).toBe('{\n  "SponsorFlags": 2,\n  "Flags": 0\n}');
    expect(normalizations).toEqual(['Removed the comment `// spfSponsorReserve`.']);
  });

  it('does not touch commas, slashes or quotes inside strings', () => {
    const text = '{\n  "URI": "https://example.com/a,}",\n  "Memo": "say \\"hi\\", //ok"\n}';
    expect(normalizeJsonExample(text)).toEqual({ json: text, normalizations: [] });
  });

  it('rejects text that is still not JSON after normalization', () => {
    expect(() => normalizeJsonExample('{ "Fee": 12 "Flags": 0 }')).toThrow(SyntaxError);
  });
});

describe('withTransactionType', () => {
  it('leaves an example that already names its transaction type unchanged', () => {
    const json = '{\n  "TransactionType": "Payment"\n}';
    expect(withTransactionType(json, [], 'Payment')).toEqual({ json, normalizations: [] });
  });

  it('adds the missing field as the first line, in the example indentation, and records it', () => {
    const json = '{\n   "Account": "r1",\n   "Fee": "12"\n}';
    expect(
      withTransactionType(json, ['Removed a trailing comma, which JSON does not allow.'], 'Payment'),
    ).toEqual({
      json: '{\n   "TransactionType": "Payment",\n   "Account": "r1",\n   "Fee": "12"\n}',
      normalizations: [
        'Removed a trailing comma, which JSON does not allow.',
        'Added the required TransactionType field, which the official example omits.',
      ],
    });
  });
});
