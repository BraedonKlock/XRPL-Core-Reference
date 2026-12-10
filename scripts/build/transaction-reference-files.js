import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  TRANSACTION_REFERENCE_DIRECTORY,
  TRANSACTION_REFERENCE_OUTPUT_DIRECTORY,
} from '../../contract/transaction-reference.js';
import {
  readTransactionReference,
  transactionReferenceOutputs,
} from '../transaction-reference/reference-files.js';

export const TRANSACTION_REFERENCE_LICENSE_FILE = 'LICENSE-xrpl-dev-portal.txt';

export function transactionReferenceAssets(referenceDirectory) {
  const assets = new Map();
  for (const [file, value] of transactionReferenceOutputs(readTransactionReference(referenceDirectory))) {
    assets.set(`${TRANSACTION_REFERENCE_OUTPUT_DIRECTORY}/${file}`, {
      contentType: 'application/json; charset=utf-8',
      source: JSON.stringify(value),
    });
  }
  assets.set(`${TRANSACTION_REFERENCE_OUTPUT_DIRECTORY}/${TRANSACTION_REFERENCE_LICENSE_FILE}`, {
    contentType: 'text/plain; charset=utf-8',
    source: readFileSync(join(referenceDirectory, TRANSACTION_REFERENCE_LICENSE_FILE), 'utf8'),
  });
  return assets;
}

export function transactionReferenceFiles({ referenceDirectory = null } = {}) {
  let resolvedDirectory = referenceDirectory;
  return {
    name: 'xcr-transaction-reference-files',
    configResolved(config) {
      resolvedDirectory = referenceDirectory ?? resolve(config.root, TRANSACTION_REFERENCE_DIRECTORY);
    },
    configureServer(server) {
      const prefix = `${server.config.base}${TRANSACTION_REFERENCE_OUTPUT_DIRECTORY}/`;
      server.middlewares.use((request, response, next) => {
        const pathname = decodeURIComponent((request.url ?? '').split('?')[0]);
        if (!pathname.startsWith(prefix)) {
          next();
          return;
        }
        const asset = transactionReferenceAssets(resolvedDirectory).get(
          pathname.slice(server.config.base.length),
        );
        response.statusCode = asset ? 200 : 404;
        response.setHeader('Content-Type', asset?.contentType ?? 'text/plain; charset=utf-8');
        response.end(asset?.source ?? 'Not found');
      });
    },
    generateBundle() {
      for (const [fileName, asset] of transactionReferenceAssets(resolvedDirectory)) {
        this.emitFile({ type: 'asset', fileName, source: asset.source });
      }
    },
  };
}
