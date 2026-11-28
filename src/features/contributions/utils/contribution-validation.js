function isBlank(text) {
  return text.trim().length === 0;
}

export function validateContribution(contribution, subject, fieldIds) {
  const { categories } = contribution;
  const problems = [];
  if (!categories.purpose && !categories.importantNotes && !categories.examples) {
    problems.push({ fieldId: fieldIds.categories, message: 'Choose at least one thing to contribute.' });
    return problems;
  }
  if (categories.purpose && isBlank(contribution.purpose)) {
    problems.push({ fieldId: fieldIds.purpose, message: 'Enter the purpose, or untick Purpose.' });
  }
  if (categories.importantNotes && isBlank(contribution.importantNotes)) {
    problems.push({
      fieldId: fieldIds.importantNotes,
      message: 'Enter the important notes, or untick Important notes.',
    });
  }
  if (categories.examples) {
    if (contribution.examples.length === 0) {
      problems.push({
        fieldId: fieldIds.addExample,
        message: 'Add a code example, or untick Code examples.',
      });
    }
    contribution.examples.forEach((example, position) => {
      const number = position + 1;
      const ids = fieldIds.example(example.id);
      if (
        subject.overloads.length > 0 &&
        !subject.overloads.some((overload) => overload.signatureKey === example.signatureKey)
      ) {
        problems.push({ fieldId: ids.overload, message: `Choose the overload for example ${number}.` });
      }
      if (isBlank(example.title)) {
        problems.push({ fieldId: ids.title, message: `Enter a title for example ${number}.` });
      }
      if (isBlank(example.code)) {
        problems.push({ fieldId: ids.code, message: `Enter the code for example ${number}.` });
      }
    });
  }
  return problems;
}
