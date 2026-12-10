import * as z from 'zod/mini';

export const TRANSACTION_REFERENCE_DIRECTORY = 'transaction-reference';
export const TRANSACTION_REFERENCE_OUTPUT_DIRECTORY = 'reference-data/transactions';
export const TRANSACTION_REFERENCE_FILES = Object.freeze({
  source: 'source.json',
  transactionTypes: 'transaction-types.json',
  pseudoTransactions: 'pseudo-transactions.json',
  commonFields: 'common-fields.json',
  resultCodes: 'result-codes.json',
  index: 'index.json',
  typesDirectory: 'types',
  pseudoTransactionsDirectory: 'pseudo-transactions',
});
export const XRPL_DOCS_ORIGIN = 'https://xrpl.org';
export const RESULT_CODE_CATEGORIES = Object.freeze(['tes', 'tec', 'tem', 'tef', 'ter', 'tel']);
export const RESULT_CODE_STATUSES = Object.freeze(['deprecated', 'removed', 'internal']);
export const FIELD_REQUIREMENTS = Object.freeze(['required', 'optional', 'conditional', 'automatic']);

const COMMIT_SHA_PATTERN = /^[0-9a-f]{40}$/;
const TRANSACTION_NAME_PATTERN = /^[A-Z][A-Za-z0-9]*$/;
const FIELD_NAME_PATTERN = /^[A-Z][A-Za-z0-9]*$/;
const RESULT_CODE_PATTERN = /^(tes|tec|tem|tef|ter|tel)[A-Z0-9_]+$/;
const QUALIFIED_NAME_PATTERN = /^xrpl::[A-Za-z_][A-Za-z0-9_]*$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const nonEmptyString = () => z.string().check(z.minLength(1));
const xrplDocsUrl = () =>
  z.string().check(
    z.refine((url) => url.startsWith(`${XRPL_DOCS_ORIGIN}/docs/`), {
      error: `must be a page under ${XRPL_DOCS_ORIGIN}/docs/`,
    }),
  );
const commitSha = () => z.string().check(z.regex(COMMIT_SHA_PATTERN, { error: 'must be a full commit SHA' }));
const parsableJson = () =>
  z.string().check(
    z.refine(
      (text) => {
        try {
          const parsed = JSON.parse(text);
          return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed);
        } catch {
          return false;
        }
      },
      { error: 'must be a JSON object' },
    ),
  );

export const transactionReferenceSourceSchema = z.strictObject({
  xrplDocs: z.strictObject({
    repository: nonEmptyString(),
    commitSha: commitSha(),
    committedAt: nonEmptyString(),
    license: nonEmptyString(),
  }),
  rippled: z.strictObject({ tag: nonEmptyString(), commitSha: commitSha() }),
  importedOn: z.string().check(z.regex(DATE_PATTERN)),
});

export const jsonExampleSchema = z.strictObject({
  label: nonEmptyString(),
  json: parsableJson(),
  normalizations: z.array(nonEmptyString()),
});

const transactionName = () => z.string().check(z.regex(TRANSACTION_NAME_PATTERN));
const cppSymbol = () => z.nullable(z.string().check(z.regex(QUALIFIED_NAME_PATTERN)));

export const transactionTypeSchema = z.strictObject({
  name: transactionName(),
  description: nonEmptyString(),
  docUrl: xrplDocsUrl(),
  requiredAmendment: z.nullable(nonEmptyString()),
  examples: z.array(jsonExampleSchema).check(z.minLength(1)),
  cppSymbol: cppSymbol(),
});

export const pseudoTransactionSchema = z.strictObject({
  ...transactionTypeSchema.shape,
  cppAliasOf: cppSymbol(),
});

export const commonFieldSchema = z.strictObject({
  name: z.string().check(z.regex(FIELD_NAME_PATTERN)),
  jsonType: nonEmptyString(),
  internalType: nonEmptyString(),
  requirement: z.enum(FIELD_REQUIREMENTS),
  requirementLabel: nonEmptyString(),
  description: nonEmptyString(),
  docUrl: xrplDocsUrl(),
});

export const resultCodeCategorySchema = z.strictObject({
  prefix: z.enum(RESULT_CODE_CATEGORIES),
  title: nonEmptyString(),
  description: nonEmptyString(),
  docUrl: xrplDocsUrl(),
});

export const resultCodeSchema = z.strictObject({
  code: z.string().check(z.regex(RESULT_CODE_PATTERN)),
  category: z.enum(RESULT_CODE_CATEGORIES),
  description: nonEmptyString(),
  status: z.nullable(z.enum(RESULT_CODE_STATUSES)),
});

export const transactionTypesFileSchema = z.strictObject({ entries: z.array(transactionTypeSchema) });
export const pseudoTransactionsFileSchema = z.strictObject({ entries: z.array(pseudoTransactionSchema) });
export const commonFieldsFileSchema = z.strictObject({
  docUrl: xrplDocsUrl(),
  entries: z.array(commonFieldSchema),
});
export const resultCodesFileSchema = z.strictObject({
  docUrl: xrplDocsUrl(),
  categories: z.array(resultCodeCategorySchema),
  entries: z.array(resultCodeSchema),
});

const summarySchema = z.strictObject({
  name: transactionName(),
  description: nonEmptyString(),
  docUrl: xrplDocsUrl(),
  requiredAmendment: z.nullable(nonEmptyString()),
});

export const transactionReferenceIndexSchema = z.strictObject({
  source: transactionReferenceSourceSchema,
  transactionTypes: z.array(summarySchema),
  pseudoTransactions: z.array(summarySchema),
  commonFields: commonFieldsFileSchema,
  resultCodes: resultCodesFileSchema,
});

export const transactionEntryFileSchema = z.strictObject({
  source: transactionReferenceSourceSchema,
  entry: z.union([pseudoTransactionSchema, transactionTypeSchema]),
});
