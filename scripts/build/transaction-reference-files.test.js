import { describe, expect, it } from 'vitest';
import { TRANSACTION_REFERENCE_PATH } from '../../tests/helpers/transaction-reference.js';
import { transactionReferenceFiles } from './transaction-reference-files.js';

function devMiddleware(base) {
  const plugin = transactionReferenceFiles({ referenceDirectory: TRANSACTION_REFERENCE_PATH });
  let middleware = null;
  plugin.configureServer({ config: { base }, middlewares: { use: (handler) => (middleware = handler) } });
  return (url) =>
    new Promise((resolve) => {
      const response = {
        headers: {},
        statusCode: null,
        setHeader: (name, value) => (response.headers[name] = value),
        end: (body) => resolve({ ...response, body }),
      };
      middleware({ url }, response, () => resolve({ passedOn: true }));
    });
}

describe('transactionReferenceFiles', () => {
  it('emits the index, every entry file and the license notice into the build', () => {
    const plugin = transactionReferenceFiles({ referenceDirectory: TRANSACTION_REFERENCE_PATH });
    const emitted = [];
    plugin.generateBundle.call({ emitFile: (file) => emitted.push(file) });
    const names = emitted.map((file) => file.fileName);
    expect(names).toContain('reference-data/transactions/index.json');
    expect(names).toContain('reference-data/transactions/types/Payment.json');
    expect(names).toContain('reference-data/transactions/pseudo-transactions/UNLModify.json');
    expect(names).toContain('reference-data/transactions/LICENSE-xrpl-dev-portal.txt');
    expect(names).toHaveLength(84);
  });

  it('serves the same files from the development server under the base path', async () => {
    const request = devMiddleware('/XRPL-Core-Reference/');
    const index = await request('/XRPL-Core-Reference/reference-data/transactions/index.json');
    expect(index.statusCode).toBe(200);
    expect(index.headers['Content-Type']).toBe('application/json; charset=utf-8');
    expect(JSON.parse(index.body).transactionTypes).toHaveLength(79);
    expect(
      (await request('/XRPL-Core-Reference/reference-data/transactions/types/Nope.json')).statusCode,
    ).toBe(404);
    expect(await request('/XRPL-Core-Reference/data/current.json')).toEqual({ passedOn: true });
  });
});
