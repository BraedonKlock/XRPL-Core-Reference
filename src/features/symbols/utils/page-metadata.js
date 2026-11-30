import { SITE_NAME } from '../../../config/site.js';
import { expressionText } from '../../../utils/expressions.js';
import { kindLabelOf } from '../../../utils/symbol-kinds.js';
import { memberSignatureText } from './member-signature.js';

export function symbolPageMetadataOf({ entry, record, overloads }, source) {
  const subject = record ?? entry;
  const isOverloadPage = Boolean(record) && overloads.length > 1;
  const { qualifiedName, name } = subject;
  const displayName =
    isOverloadPage && qualifiedName.endsWith(name)
      ? qualifiedName.slice(0, -name.length) + memberSignatureText(subject)
      : qualifiedName;
  const heading = `${displayName} ${kindLabelOf(subject)}`;
  const brief = record && expressionText(record.documentation.brief);
  const location = record?.location?.declaration ?? record?.location?.definition;
  const description = [
    `${heading} in rippled ${source.tag ?? source.commitSha.slice(0, 7)}.`,
    brief && (/[.!?]$/.test(brief) ? brief : `${brief}.`),
    location && `Declared in ${location.file}.`,
  ]
    .filter(Boolean)
    .join(' ');
  return {
    title: `${heading} – ${SITE_NAME}`,
    description,
    canonicalPath: isOverloadPage ? record.path : entry.path,
  };
}
