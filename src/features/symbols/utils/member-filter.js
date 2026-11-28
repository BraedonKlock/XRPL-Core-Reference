import { expressionText } from '../../../utils/expressions.js';
import { memberSignatureText, memberTagsOf } from './member-signature.js';

function normalized(text) {
  return text.toLowerCase().replace(/\s+/g, '');
}

function typeTextOf(record) {
  if (record.kind === 'function') {
    return expressionText(record.returnType);
  }
  return record.kind === 'variable' || record.kind === 'typeAlias' ? expressionText(record.type) : '';
}

export function memberSearchTexts(record) {
  return [
    record.name,
    memberSignatureText(record),
    typeTextOf(record),
    record.signatureKey ?? '',
    ...memberTagsOf(record),
  ]
    .filter(Boolean)
    .map(normalized);
}

export function createMemberFilter(members) {
  const indexed = members.map((record) => ({ record, texts: memberSearchTexts(record) }));
  return (query) => {
    const needle = normalized(query);
    if (!needle) {
      return members;
    }
    return indexed
      .filter(({ texts }) => texts.some((text) => text.includes(needle)))
      .map(({ record }) => record);
  };
}
