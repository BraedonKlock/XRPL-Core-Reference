export const MAXIMUM_ISSUE_URL_LENGTH = 8000;
export const CATEGORY_LABELS = Object.freeze({
  purpose: 'Purpose',
  importantNotes: 'Important notes',
  examples: 'Code examples',
});
export const CATEGORY_ORDER = Object.freeze(['purpose', 'importantNotes', 'examples']);

const FOOTER =
  '_Suggested with the Developer Notes contribution form on xrpld.dev. Developer Notes are reviewed before they are published._';

function longestRun(text, character) {
  let longest = 0;
  let current = 0;
  for (const next of text) {
    current = next === character ? current + 1 : 0;
    longest = Math.max(longest, current);
  }
  return longest;
}

export function inlineCode(text) {
  const fence = '`'.repeat(longestRun(text, '`') + 1);
  const padding = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return `${fence}${padding}${text}${padding}${fence}`;
}

export function codeBlock(code, language = 'cpp') {
  const fence = '`'.repeat(Math.max(3, longestRun(code, '`') + 1));
  const body = code.replace(/^(?:[ \t]*\r?\n)+/, '').replace(/\s+$/, '');
  return `${fence}${language}\n${body}\n${fence}`;
}

function singleLine(text) {
  return text.replace(/\s+/g, ' ').trim();
}

function overloadLine(overload) {
  return `${inlineCode(overload.label)} (signature key ${inlineCode(overload.signatureKey)})`;
}

export function selectedCategories(contribution) {
  return CATEGORY_ORDER.filter((category) => contribution.categories[category]);
}

function headerLines(subject, pageUrl, categories) {
  return [
    `**Symbol:** ${inlineCode(subject.qualifiedName)}`,
    ...(subject.fixedOverload ? [`**Overload:** ${overloadLine(subject.fixedOverload)}`] : []),
    `**Page:** ${pageUrl}`,
    `**Contributing:** ${categories.map((category) => CATEGORY_LABELS[category]).join(', ')}`,
  ];
}

function overloadFor(subject, example) {
  if (subject.fixedOverload) {
    return null;
  }
  return subject.overloads.find((overload) => overload.signatureKey === example.signatureKey) ?? null;
}

function exampleSection(subject, example, position) {
  const overload = overloadFor(subject, example);
  return [
    `#### Example ${position + 1}: ${singleLine(example.title)}`,
    ...(overload ? [`**Overload:** ${overloadLine(overload)}`] : []),
    ...(example.explanation.trim() ? [example.explanation.trim()] : []),
    codeBlock(example.code),
  ].join('\n\n');
}

export function issueTitle(subject) {
  return `Developer Notes: ${subject.qualifiedName}`;
}

export function issueBody(subject, contribution, pageUrl) {
  const categories = selectedCategories(contribution);
  const sections = [headerLines(subject, pageUrl, categories).join('  \n')];
  if (contribution.categories.purpose) {
    sections.push(`### Purpose\n\n${contribution.purpose.trim()}`);
  }
  if (contribution.categories.importantNotes) {
    sections.push(`### Important notes\n\n${contribution.importantNotes.trim()}`);
  }
  if (contribution.categories.examples) {
    sections.push(
      [
        '### Code examples',
        ...contribution.examples.map((example, position) => exampleSection(subject, example, position)),
      ].join('\n\n'),
    );
  }
  sections.push(`---\n${FOOTER}`);
  return `${sections.join('\n\n')}\n`;
}

export function pasteBody(subject, pageUrl) {
  return [
    `**Symbol:** ${inlineCode(subject.qualifiedName)}`,
    `**Page:** ${pageUrl}`,
    '',
    'The full contribution was too long for a link and was copied to the clipboard. Replace this text by pasting it here.',
  ].join('  \n');
}

export function issueUrl(repositoryUrl, title, body) {
  return `${repositoryUrl}/issues/new?${new URLSearchParams({ title, body }).toString()}`;
}

export function prepareIssue({ repositoryUrl, subject, contribution, pageUrl }) {
  const title = issueTitle(subject);
  const body = issueBody(subject, contribution, pageUrl);
  const fullUrl = issueUrl(repositoryUrl, title, body);
  if (fullUrl.length <= MAXIMUM_ISSUE_URL_LENGTH) {
    return { title, body, url: fullUrl, fitsInUrl: true };
  }
  return { title, body, url: issueUrl(repositoryUrl, title, pasteBody(subject, pageUrl)), fitsInUrl: false };
}
