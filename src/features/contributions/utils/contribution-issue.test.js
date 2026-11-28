import { describe, expect, it } from 'vitest';
import {
  codeBlock,
  inlineCode,
  issueBody,
  issueTitle,
  issueUrl,
  MAXIMUM_ISSUE_URL_LENGTH,
  prepareIssue,
} from './contribution-issue.js';
import { validateContribution } from './contribution-validation.js';

const REPOSITORY = 'https://github.com/BraedonKlock/XRPL-Core-Reference';
const PAGE = 'https://xrpld.dev/symbols/xrpl/isXRP/6b2a4439';
const ASSET = Object.freeze({ signatureKey: 'xrpl::isXRP(Asset const&)', label: 'isXRP(Asset const&)' });
const ISSUE = Object.freeze({ signatureKey: 'xrpl::isXRP(Issue const&)', label: 'isXRP(Issue const&)' });
const OVERLOAD_PAGE = Object.freeze({ qualifiedName: 'xrpl::isXRP', fixedOverload: ASSET, overloads: [] });
const OVERLOAD_SET = Object.freeze({
  qualifiedName: 'xrpl::isXRP',
  fixedOverload: null,
  overloads: [ASSET, ISSUE],
});
const CLASS = Object.freeze({ qualifiedName: 'xrpl::STTx', fixedOverload: null, overloads: [] });

function contribution({ categories = {}, ...rest } = {}) {
  return {
    purpose: '',
    importantNotes: '',
    examples: [],
    ...rest,
    categories: { purpose: false, importantNotes: false, examples: false, ...categories },
  };
}

function example(overrides = {}) {
  return { id: 1, signatureKey: '', title: 'Example', explanation: '', code: 'f();', ...overrides };
}

function decoded(url) {
  const parsed = new URL(url);
  return { origin: `${parsed.origin}${parsed.pathname}`, params: Object.fromEntries(parsed.searchParams) };
}

describe('contribution issues', () => {
  it('titles the issue with the qualified name only', () => {
    expect(issueTitle(OVERLOAD_PAGE)).toBe('Developer Notes: xrpl::isXRP');
  });

  it('writes a readable body for every category on an overload page', () => {
    const body = issueBody(
      OVERLOAD_PAGE,
      contribution({
        categories: { purpose: true, importantNotes: true, examples: true },
        purpose: '  Checks for **XRP**.\n',
        importantNotes: '- Uses `native()`.',
        examples: [
          example({
            signatureKey: ASSET.signatureKey,
            title: '  Basic\n check ',
            explanation: 'Explained.',
            code: 'bool x = isXRP(asset);',
          }),
        ],
      }),
      PAGE,
    );
    expect(body).toBe(
      [
        '**Symbol:** `xrpl::isXRP`  ',
        '**Overload:** `isXRP(Asset const&)` (signature key `xrpl::isXRP(Asset const&)`)  ',
        `**Page:** ${PAGE}  `,
        '**Contributing:** Purpose, Important notes, Code examples',
        '',
        '### Purpose',
        '',
        'Checks for **XRP**.',
        '',
        '### Important notes',
        '',
        '- Uses `native()`.',
        '',
        '### Code examples',
        '',
        '#### Example 1: Basic check',
        '',
        'Explained.',
        '',
        '```cpp',
        'bool x = isXRP(asset);',
        '```',
        '',
        '---',
        '_Suggested with the Developer Notes contribution form on xrpld.dev. Developer Notes are reviewed before they are published._',
        '',
      ].join('\n'),
    );
  });

  it('includes only the ticked categories even when other fields have text', () => {
    const body = issueBody(
      CLASS,
      contribution({
        categories: { importantNotes: true },
        purpose: 'Hidden purpose',
        importantNotes: 'Shown note',
        examples: [example({ code: 'hidden();' })],
      }),
      PAGE,
    );
    expect(body).toContain('**Contributing:** Important notes');
    expect(body).toContain('Shown note');
    expect(body).not.toContain('Hidden purpose');
    expect(body).not.toContain('hidden();');
    expect(body).not.toContain('**Overload:**');
  });

  it('names the chosen overload of each example on an overload-set page', () => {
    const body = issueBody(
      OVERLOAD_SET,
      contribution({
        categories: { examples: true },
        examples: [
          example({ id: 1, signatureKey: ISSUE.signatureKey, title: 'Issue' }),
          example({ id: 2, signatureKey: ASSET.signatureKey, title: 'Asset' }),
        ],
      }),
      PAGE,
    );
    expect(body).toContain(
      '#### Example 1: Issue\n\n**Overload:** `isXRP(Issue const&)` (signature key `xrpl::isXRP(Issue const&)`)',
    );
    expect(body).toContain(
      '#### Example 2: Asset\n\n**Overload:** `isXRP(Asset const&)` (signature key `xrpl::isXRP(Asset const&)`)',
    );
  });

  it('preserves C++ indentation, tabs and blank lines inside code blocks', () => {
    const code = '\n\ntemplate <class T>\nvoid f(T value)\n{\n\tif (value)\n\n        return;\n}\n\n';
    expect(codeBlock(code)).toBe(
      '```cpp\ntemplate <class T>\nvoid f(T value)\n{\n\tif (value)\n\n        return;\n}\n```',
    );
    expect(codeBlock('    indented();')).toBe('```cpp\n    indented();\n```');
  });

  it('lengthens fences so code containing backticks cannot escape its block', () => {
    expect(codeBlock('auto s = R"(```)";')).toBe('````cpp\nauto s = R"(```)";\n````');
    expect(codeBlock('`````')).toBe('``````cpp\n`````\n``````');
    expect(inlineCode('a`b')).toBe('``a`b``');
    expect(inlineCode('`edge')).toBe('`` `edge ``');
  });

  it('encodes the title and body into a GitHub new-issue URL without labels', () => {
    const body = 'Line one & two\n# heading + 100% <tag> ✓ ?x=y';
    const url = issueUrl(REPOSITORY, 'Developer Notes: xrpl::operator<', body);
    expect(url.startsWith(`${REPOSITORY}/issues/new?`)).toBe(true);
    expect(url).not.toMatch(/[\n <>#]/);
    expect(decoded(url)).toEqual({
      origin: `${REPOSITORY}/issues/new`,
      params: { title: 'Developer Notes: xrpl::operator<', body },
    });
    expect(url).not.toContain('labels');
  });

  it('keeps short contributions in the URL', () => {
    const issue = prepareIssue({
      repositoryUrl: REPOSITORY,
      subject: CLASS,
      contribution: contribution({ categories: { purpose: true }, purpose: 'Short.' }),
      pageUrl: PAGE,
    });
    expect(issue.fitsInUrl).toBe(true);
    expect(decoded(issue.url).params.body).toBe(issue.body);
  });

  it('moves long contributions to the clipboard text and keeps the URL short', () => {
    const longCode = 'x();\n'.repeat(3000);
    const issue = prepareIssue({
      repositoryUrl: REPOSITORY,
      subject: CLASS,
      contribution: contribution({ categories: { examples: true }, examples: [example({ code: longCode })] }),
      pageUrl: PAGE,
    });
    expect(issue.fitsInUrl).toBe(false);
    expect(issue.url.length).toBeLessThanOrEqual(MAXIMUM_ISSUE_URL_LENGTH);
    expect(issue.body).toContain(longCode.trimEnd());
    const { params } = decoded(issue.url);
    expect(params.title).toBe('Developer Notes: xrpl::STTx');
    expect(params.body).toContain('copied to the clipboard');
    expect(params.body).toContain(PAGE);
  });
});

describe('contribution validation', () => {
  const ids = {
    categories: 'categories',
    purpose: 'purpose',
    importantNotes: 'notes',
    addExample: 'add',
    example: (id) => ({ overload: `o${id}`, title: `t${id}`, code: `c${id}`, explanation: `e${id}` }),
  };
  const messages = (subject, value) =>
    validateContribution(value, subject, ids).map((problem) => `${problem.fieldId}: ${problem.message}`);

  it('requires at least one category', () => {
    expect(messages(CLASS, contribution({ purpose: 'Text but not ticked' }))).toEqual([
      'categories: Choose at least one thing to contribute.',
    ]);
  });

  it('requires meaningful content in every ticked category', () => {
    expect(
      messages(
        CLASS,
        contribution({
          categories: { purpose: true, importantNotes: true },
          purpose: '   \n',
          importantNotes: '',
        }),
      ),
    ).toEqual([
      'purpose: Enter the purpose, or untick Purpose.',
      'notes: Enter the important notes, or untick Important notes.',
    ]);
  });

  it('requires a title and code for each example, and at least one example', () => {
    expect(messages(CLASS, contribution({ categories: { examples: true }, examples: [] }))).toEqual([
      'add: Add a code example, or untick Code examples.',
    ]);
    expect(
      messages(
        CLASS,
        contribution({
          categories: { examples: true },
          examples: [example({ id: 3, title: ' ', code: '\n' })],
        }),
      ),
    ).toEqual(['t3: Enter a title for example 1.', 'c3: Enter the code for example 1.']);
  });

  it('requires an overload for examples on an overload-set page only', () => {
    const value = contribution({ categories: { examples: true }, examples: [example({ id: 4 })] });
    expect(messages(OVERLOAD_SET, value)).toEqual(['o4: Choose the overload for example 1.']);
    expect(messages(CLASS, value)).toEqual([]);
    expect(messages(OVERLOAD_PAGE, value)).toEqual([]);
    expect(
      messages(
        OVERLOAD_SET,
        contribution({
          categories: { examples: true },
          examples: [example({ id: 4, signatureKey: 'xrpl::isXRP(Fake)' })],
        }),
      ),
    ).toEqual(['o4: Choose the overload for example 1.']);
  });

  it('accepts a complete contribution', () => {
    expect(
      messages(
        OVERLOAD_SET,
        contribution({
          categories: { purpose: true, examples: true },
          purpose: 'Purpose.',
          examples: [example({ id: 5, signatureKey: ISSUE.signatureKey })],
        }),
      ),
    ).toEqual([]);
  });
});
