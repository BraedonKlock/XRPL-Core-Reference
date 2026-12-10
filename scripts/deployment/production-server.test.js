import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  classifyRequestPath,
  classifyRoute,
  createProductionServer,
  loadSite,
  SiteLoadError,
} from './production-server.js';

const COMMIT_SHA = 'c2534ff9c84422e00711da31629a76f3f59feb98';
const THEME_SCRIPT = "document.documentElement.dataset.theme = 'light';";
const INDEX_HTML = `<!doctype html><html><head><script>${THEME_SCRIPT}</script></head><body><div id="root"></div></body></html>`;
const SCRIPT_BODY = `console.log(${JSON.stringify('x'.repeat(4000))});`;
const OUTSIDE_SECRET = 'outside-the-site-root';
const SYMBOL_PATHS = Object.freeze({
  xrpl: 'namespace',
  'xrpl/ApplyContext': 'class',
  'xrpl/detail/ApplyViewBase/open': 'function',
  'std/hash%3Cxrpl%3A%3AAccountID%3E': 'struct',
  'xrpl/detail/IsContiguousContainer%3CContainer%2Cstd%3A%3Avoid_t%3Cdecltype%28std%3A%3Adeclval%3CContainer_const%3E%28%29.size%28%29%29%3E%3E':
    'struct',
  'beast/IsUniquelyRepresented%3Cstd%3A%3Atuple%3CT...%3E%3E': 'struct',
});
const SEARCH_INDEX = JSON.stringify({
  columns: ['path', 'kind'],
  rows: Object.entries(SYMBOL_PATHS),
});
const SITEMAP_URLS = Object.keys(SYMBOL_PATHS).map(
  (path) => `<url><loc>https://xrpld.dev/symbols/${path}</loc></url>`,
);
const SITEMAP_XML = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  '<url><loc>https://xrpld.dev/</loc></url>',
  ...SITEMAP_URLS,
  ...SITEMAP_URLS.map((url) => url.replace('</loc>', '/</loc>')),
  '</urlset>',
  '',
].join('\n');
const TRANSACTION_INDEX = JSON.stringify({
  transactionTypes: [{ name: 'Payment' }, { name: 'TrustSet' }],
  pseudoTransactions: [{ name: 'EnableAmendment' }],
});
const ROBOTS_TXT = 'User-agent: *\nAllow: /\n\nSitemap: https://xrpld.dev/sitemap.xml\n';

function writeFiles(root, files) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}

function createSiteDirectory() {
  const parent = mkdtempSync(join(tmpdir(), 'xcr-server-'));
  const root = join(parent, 'dist');
  writeFiles(parent, { 'secret.txt': OUTSIDE_SECRET, 'package.json': '{"private":true}' });
  writeFiles(root, {
    'index.html': INDEX_HTML,
    '404.html': INDEX_HTML,
    '.nojekyll': '',
    '.env': 'NOT_A_REAL_VALUE=placeholder',
    '.git/config': '[core]',
    'assets/.hidden.js': 'hidden',
    'assets/index-abc123.js': SCRIPT_BODY,
    'assets/index-abc123.css': 'body{margin:0}',
    'assets/logo-abc123.png': Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    'data/current.json': JSON.stringify({
      schemaVersion: '1.0.0',
      commitSha: COMMIT_SHA,
      manifest: `${COMMIT_SHA}/manifest.json`,
    }),
    [`data/${COMMIT_SHA}/manifest.json`]: JSON.stringify({
      commitSha: COMMIT_SHA,
      files: { searchIndex: { path: 'search-index.json' } },
    }),
    [`data/${COMMIT_SHA}/search-index.json`]: SEARCH_INDEX,
    [`data/${COMMIT_SHA}/symbols/a1b2.json`]: JSON.stringify({ symbols: [] }),
    'sitemap.xml': SITEMAP_XML,
    'robots.txt': ROBOTS_TXT,
    'reference-data/transactions/index.json': TRANSACTION_INDEX,
    'reference-data/transactions/types/Payment.json': JSON.stringify({ entry: { name: 'Payment' } }),
  });
  symlinkSync(join(parent, 'secret.txt'), join(root, 'linked-secret.txt'));
  return { parent, root };
}

function rawRequest(port, path, { method = 'GET', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const request = httpRequest({ host: '127.0.0.1', port, path, method, headers }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () =>
        resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) }),
      );
    });
    request.on('error', reject);
    request.end();
  });
}

function socketRequest(port, requestLine) {
  return new Promise((resolve, reject) => {
    const socket = connect(port, '127.0.0.1', () => {
      socket.write(`${requestLine}\r\nHost: localhost\r\nConnection: close\r\n\r\n`);
    });
    let received = '';
    socket.on('data', (chunk) => {
      received += chunk.toString('latin1');
    });
    socket.on('end', () => resolve(received));
    socket.on('error', reject);
  });
}

describe('production server', () => {
  let directories;
  let server;
  let port;
  const get = (path, options) => rawRequest(port, path, options);

  beforeAll(async () => {
    directories = createSiteDirectory();
    server = createProductionServer(loadSite(directories.root));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = server.address().port;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    rmSync(directories.parent, { recursive: true, force: true });
  });

  describe('application routes', () => {
    it('serves the application shell at the root without long-term caching', async () => {
      const response = await get('/');
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toBe('text/html; charset=utf-8');
      expect(response.headers['cache-control']).toBe('no-cache');
      expect(response.body.toString()).toBe(INDEX_HTML);
    });

    it.each([
      '/symbols/xrpl',
      '/symbols/xrpl/ApplyContext',
      '/symbols/xrpl/ApplyContext/',
      '/symbols/xrpl/ApplyContext?tab=members',
      '/symbols/xrpl/detail/ApplyViewBase/open',
      '/symbols/xrpl/detail/ApplyViewBase/open/3d5a0786',
      '/symbols/std/hash%3Cxrpl%3A%3AAccountID%3E',
      '/symbols/xrpl/detail/IsContiguousContainer%3CContainer%2Cstd%3A%3Avoid_t%3Cdecltype%28std%3A%3Adeclval%3CContainer_const%3E%28%29.size%28%29%29%3E%3E',
      '/symbols/beast/IsUniquelyRepresented%3Cstd%3A%3Atuple%3CT...%3E%3E',
    ])('serves the application shell for the documented symbol page %s', async (path) => {
      const response = await get(path);
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toBe('text/html; charset=utf-8');
      expect(response.headers['cache-control']).toBe('no-cache');
      expect(response.headers['x-robots-tag']).toBeUndefined();
      expect(response.body.toString()).toBe(INDEX_HTML);
    });

    it.each([
      '/transactions',
      '/transactions/',
      '/transactions/types',
      '/transactions/types/Payment',
      '/transactions/types/Payment/',
      '/transactions/types/TrustSet?ref=search',
      '/transactions/pseudo-transactions',
      '/transactions/pseudo-transactions/EnableAmendment',
      '/transactions/common-fields',
      '/transactions/result-codes',
    ])('serves the application shell for the transaction reference page %s', async (path) => {
      const response = await get(path);
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toBe('text/html; charset=utf-8');
      expect(response.headers['x-robots-tag']).toBeUndefined();
      expect(response.body.toString()).toBe(INDEX_HTML);
    });

    it.each([
      '/transactions/types/NoSuchTransaction',
      '/transactions/types/payment',
      '/transactions/pseudo-transactions/Payment',
      '/transactions/types/EnableAmendment',
      '/transactions/result-codes/tecNO_DST',
      '/Transactions',
    ])('answers the unknown transaction reference page %s with 404', async (path) => {
      const response = await get(path);
      expect(response.status).toBe(404);
      expect(response.body.toString()).toBe(INDEX_HTML);
    });

    it('serves transaction reference data as JSON and 404s missing entries', async () => {
      const found = await get('/reference-data/transactions/types/Payment.json');
      expect(found.status).toBe(200);
      expect(found.headers['content-type']).toBe('application/json; charset=utf-8');
      const missing = await get('/reference-data/transactions/types/NoSuchTransaction.json');
      expect(missing.status).toBe(404);
    });

    it.each(['/search', '/search?q=ApplyContext&kind=class', '/search/', '/Search?q=x'])(
      'serves search results at %s but asks search engines not to index them',
      async (path) => {
        const response = await get(path);
        expect(response.status).toBe(200);
        expect(response.headers['x-robots-tag']).toBe('noindex');
        expect(response.body.toString()).toBe(INDEX_HTML);
      },
    );

    it.each([
      '/no-such-page',
      '/symbols',
      '/symbols/',
      '/symbols/xrpl/NoSuchSymbol',
      '/symbols/xrpl/ApplyContext/3d5a0786',
      '/symbols/xrpl/detail/ApplyViewBase/open/not-a-hash',
      '/symbols/xrpl/detail/ApplyViewBase/open/3D5A0786',
      '/symbols/std/hash%3cxrpl%3a%3aAccountID%3e',
      '/symbols/std/hash<xrpl::AccountID>',
      '/Symbols/xrpl/ApplyContext',
      '/searching',
    ])('answers the unknown page %s with 404 and the application shell', async (path) => {
      const response = await get(path, { headers: { 'Accept-Encoding': 'gzip' } });
      expect(response.status).toBe(404);
      expect(response.headers['content-type']).toBe('text/html; charset=utf-8');
      expect(response.headers['cache-control']).toBe('no-cache');
      expect(response.body.toString()).toBe(INDEX_HTML);
    });

    it('never answers an unknown page with 304, even when its ETag matches', async () => {
      const { headers } = await get('/');
      const response = await get('/no-such-page', { headers: { 'If-None-Match': headers.etag } });
      expect(response.status).toBe(404);
      expect(response.body.toString()).toBe(INDEX_HTML);
    });

    it('sends the 404 status without a body for HEAD requests', async () => {
      const response = await get('/no-such-page', { method: 'HEAD' });
      expect(response.status).toBe(404);
      expect(Number(response.headers['content-length'])).toBe(Buffer.byteLength(INDEX_HTML));
      expect(response.body.length).toBe(0);
    });
  });

  describe('search engine files', () => {
    it('serves the sitemap as cacheable XML', async () => {
      const response = await get('/sitemap.xml');
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toBe('application/xml; charset=utf-8');
      expect(response.headers['cache-control']).toBe('public, max-age=3600');
      expect(response.headers.etag).toMatch(/^"[0-9a-f]{32}"$/);
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.body.toString()).toBe(SITEMAP_XML);
    });

    it('compresses the sitemap with a matching Content-Length', async () => {
      const response = await get('/sitemap.xml', { headers: { 'Accept-Encoding': 'gzip' } });
      expect(response.headers['content-encoding']).toBe('gzip');
      expect(response.headers.vary).toBe('Accept-Encoding');
      expect(Number(response.headers['content-length'])).toBe(response.body.length);
      expect(gunzipSync(response.body).toString()).toBe(SITEMAP_XML);
    });

    it('revalidates the sitemap with its ETag and answers HEAD without a body', async () => {
      const { headers } = await get('/sitemap.xml');
      expect((await get('/sitemap.xml', { headers: { 'If-None-Match': headers.etag } })).status).toBe(304);
      const head = await get('/sitemap.xml', { method: 'HEAD' });
      expect(head.status).toBe(200);
      expect(Number(head.headers['content-length'])).toBe(Buffer.byteLength(SITEMAP_XML));
      expect(head.body.length).toBe(0);
    });

    it('serves robots.txt as plain text', async () => {
      const response = await get('/robots.txt');
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toBe('text/plain; charset=utf-8');
      expect(response.headers['cache-control']).toBe('public, max-age=3600');
      expect(response.body.toString()).toBe(ROBOTS_TXT);
    });
  });

  describe('static files', () => {
    it('serves hashed assets with their MIME type and immutable caching', async () => {
      const script = await get('/assets/index-abc123.js');
      expect(script.status).toBe(200);
      expect(script.headers['content-type']).toBe('text/javascript; charset=utf-8');
      expect(script.headers['cache-control']).toBe('public, max-age=31536000, immutable');
      expect(script.body.toString()).toBe(SCRIPT_BODY);
      expect((await get('/assets/index-abc123.css')).headers['content-type']).toBe('text/css; charset=utf-8');
      expect((await get('/assets/logo-abc123.png')).headers['content-type']).toBe('image/png');
    });

    it('serves the dataset pointer for revalidation and dataset files with short caching', async () => {
      const pointer = await get('/data/current.json');
      expect(pointer.headers['content-type']).toBe('application/json; charset=utf-8');
      expect(pointer.headers['cache-control']).toBe('no-cache');
      expect(JSON.parse(pointer.body).commitSha).toBe(COMMIT_SHA);
      const shard = await get(`/data/${COMMIT_SHA}/symbols/a1b2.json`);
      expect(shard.status).toBe(200);
      expect(shard.headers['cache-control']).toBe('public, max-age=3600');
    });

    it('compresses text when the client accepts gzip', async () => {
      const response = await get('/assets/index-abc123.js', { headers: { 'Accept-Encoding': 'gzip, br' } });
      expect(response.headers['content-encoding']).toBe('gzip');
      expect(response.headers.vary).toBe('Accept-Encoding');
      expect(gunzipSync(response.body).toString()).toBe(SCRIPT_BODY);
    });

    it('answers conditional requests with 304 Not Modified', async () => {
      const { headers } = await get('/assets/index-abc123.js');
      const revalidated = await get('/assets/index-abc123.js', {
        headers: { 'If-None-Match': headers.etag },
      });
      expect(revalidated.status).toBe(304);
      expect(revalidated.body.length).toBe(0);
    });

    it('sends headers without a body for HEAD requests', async () => {
      const response = await get('/assets/index-abc123.js', { method: 'HEAD' });
      expect(response.status).toBe(200);
      expect(Number(response.headers['content-length'])).toBe(Buffer.byteLength(SCRIPT_BODY));
      expect(response.body.length).toBe(0);
    });
  });

  describe('missing files', () => {
    it.each([
      '/assets/missing-abc123.js',
      '/assets/missing.css',
      '/data/missing.json',
      `/data/${COMMIT_SHA}/symbols/missing.json`,
      '/favicon.ico',
      '/sitemap-index.xml',
      '/humans.txt',
      '/symbols/xrpl/source.js.map',
      '/404.html',
      '/src/main.jsx',
      '/package.json',
      '/package-lock.json',
      '/README.md',
      '/railpack.json',
      '/scripts/deployment/serve.js',
    ])('returns a plain-text 404, never the application shell, for %s', async (path) => {
      const response = await get(path);
      expect(response.status).toBe(404);
      expect(response.headers['content-type']).toBe('text/plain; charset=utf-8');
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body.toString()).toBe('Not found\n');
    });
  });

  describe('request hardening', () => {
    it.each([
      '/.env',
      '/.git/config',
      '/.nojekyll',
      '/assets/.hidden.js',
      '/.well-known/anything',
      '/%2Eenv',
    ])('does not serve hidden files such as %s', async (path) => {
      const response = await get(path);
      expect(response.status).toBe(404);
      expect(response.body.toString()).toBe('Not found\n');
    });

    it('does not follow symbolic links out of the site', async () => {
      const response = await get('/linked-secret.txt');
      expect(response.status).toBe(404);
      expect(response.body.toString()).not.toContain(OUTSIDE_SECRET);
    });

    it.each([
      '/../secret.txt',
      '/../package.json',
      '/assets/../../secret.txt',
      '/%2e%2e/secret.txt',
      '/%2E%2E%2Fsecret.txt',
      '/assets/%2e%2e%2f%2e%2e%2fsecret.txt',
      '/symbols/..%2F..%2Fsecret.txt',
      '/./index.html',
      '/assets/..%5C..%5Csecret.txt',
      '/%5C..%5Csecret.txt',
      '/index.html%00.js',
      '/%E0%A4%A',
      '/%zz',
      '//evil.example/path',
    ])('rejects the malformed or traversal path %s with 400', async (path) => {
      const response = await get(path);
      expect(response.status).toBe(400);
      expect(response.headers['content-type']).toBe('text/plain; charset=utf-8');
      expect(response.body.toString()).toBe('Bad request\n');
      expect(response.body.toString()).not.toContain(OUTSIDE_SECRET);
    });

    it('rejects absolute-form and asterisk request targets', async () => {
      expect(await socketRequest(port, 'GET http://evil.example/../secret.txt HTTP/1.1')).toMatch(
        /^HTTP\/1\.1 400/,
      );
      expect(await socketRequest(port, 'OPTIONS * HTTP/1.1')).toMatch(/^HTTP\/1\.1 405/);
    });

    it('answers garbage on the socket with 400 and no details', async () => {
      const response = await socketRequest(port, 'NOT AN HTTP REQUEST');
      expect(response).toMatch(/^HTTP\/1\.1 400 Bad Request/);
      expect(response).not.toMatch(/Error|at |node:/);
    });

    it.each(['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'TRACE'])('refuses %s with 405', async (method) => {
      const response = await get('/', { method });
      expect(response.status).toBe(405);
      expect(response.headers.allow).toBe('GET, HEAD');
    });
  });

  describe('security headers', () => {
    it('sends the security headers on pages, assets and errors', async () => {
      for (const path of ['/', '/assets/index-abc123.js', '/assets/missing.js', '/..%2F']) {
        const { headers } = await get(path);
        expect(headers['x-content-type-options']).toBe('nosniff');
        expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
        expect(headers['x-frame-options']).toBe('DENY');
        expect(headers['cross-origin-opener-policy']).toBe('same-origin');
        expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
        expect(headers['x-powered-by']).toBeUndefined();
      }
    });

    it('allows only the inline theme script by its hash', async () => {
      const policy = (await get('/')).headers['content-security-policy'];
      const hash = createHash('sha256').update(THEME_SCRIPT).digest('base64');
      expect(policy).toContain(`script-src 'self' 'sha256-${hash}'`);
      expect(policy).not.toContain('unsafe-inline');
      expect(policy).not.toContain('unsafe-eval');
      expect(policy).toContain("default-src 'self'");
      expect(policy).toContain("object-src 'none'");
    });

    it('allows only the Cloudflare Web Analytics beacon and its reporting origin as external sources', async () => {
      const directives = Object.fromEntries(
        (await get('/')).headers['content-security-policy'].split('; ').map((directive) => {
          const [name, ...sources] = directive.split(' ');
          return [name, sources];
        }),
      );
      const external = (sources) => sources.filter((source) => source.startsWith('https:'));
      expect(external(directives['script-src'])).toEqual([
        'https://static.cloudflareinsights.com/beacon.min.js',
      ]);
      expect(directives['connect-src']).toEqual(["'self'", 'https://cloudflareinsights.com']);
      for (const name of ['default-src', 'style-src', 'img-src', 'font-src']) {
        expect(external(directives[name]), name).toEqual([]);
      }
    });

    it('sends HSTS only for requests that arrived over HTTPS', async () => {
      expect((await get('/')).headers['strict-transport-security']).toBeUndefined();
      const secure = await get('/', { headers: { 'X-Forwarded-Proto': 'https' } });
      expect(secure.headers['strict-transport-security']).toBe('max-age=31536000');
    });
  });
});

describe('loadSite', () => {
  it('refuses a directory without a production build', () => {
    const root = mkdtempSync(join(tmpdir(), 'xcr-empty-'));
    expect(() => loadSite(root)).toThrow(SiteLoadError);
    rmSync(root, { recursive: true, force: true });
  });

  it('refuses a build without the documentation dataset', () => {
    const root = mkdtempSync(join(tmpdir(), 'xcr-no-data-'));
    writeFiles(root, { 'index.html': INDEX_HTML });
    expect(() => loadSite(root)).toThrow(/data\/current\.json is missing/);
    rmSync(root, { recursive: true, force: true });
  });

  it('refuses a build whose dataset manifest is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'xcr-no-manifest-'));
    writeFiles(root, {
      'index.html': INDEX_HTML,
      'data/current.json': JSON.stringify({ commitSha: COMMIT_SHA, manifest: `${COMMIT_SHA}/manifest.json` }),
    });
    expect(() => loadSite(root)).toThrow(/manifest\.json is missing/);
    rmSync(root, { recursive: true, force: true });
  });

  it('refuses a build whose search index is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'xcr-no-search-index-'));
    writeFiles(root, {
      'index.html': INDEX_HTML,
      'data/current.json': JSON.stringify({ commitSha: COMMIT_SHA, manifest: `${COMMIT_SHA}/manifest.json` }),
      [`data/${COMMIT_SHA}/manifest.json`]: JSON.stringify({
        commitSha: COMMIT_SHA,
        files: { searchIndex: { path: 'search-index.json' } },
      }),
    });
    expect(() => loadSite(root)).toThrow(/search-index\.json is missing/);
    rmSync(root, { recursive: true, force: true });
  });

  it('refuses a build whose transaction reference index is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'xcr-no-transaction-index-'));
    writeFiles(root, {
      'index.html': INDEX_HTML,
      'data/current.json': JSON.stringify({ commitSha: COMMIT_SHA, manifest: `${COMMIT_SHA}/manifest.json` }),
      [`data/${COMMIT_SHA}/manifest.json`]: JSON.stringify({
        commitSha: COMMIT_SHA,
        files: { searchIndex: { path: 'search-index.json' } },
      }),
      [`data/${COMMIT_SHA}/search-index.json`]: JSON.stringify({ columns: ['path', 'kind'], rows: [] }),
    });
    expect(() => loadSite(root)).toThrow(/reference-data\/transactions\/index\.json is missing/);
    rmSync(root, { recursive: true, force: true });
  });
});

describe('classifyRoute', () => {
  const symbols = { resolve: (path) => (path === 'xrpl/STTx' ? { entry: {}, overloadPath: null } : null) };

  it('separates indexable pages, unindexed search results and missing pages', () => {
    expect(classifyRoute('/', symbols)).toBe('page');
    expect(classifyRoute('/symbols/xrpl/STTx', symbols)).toBe('page');
    expect(classifyRoute('/symbols/xrpl/STTx/', symbols)).toBe('page');
    expect(classifyRoute('/search', symbols)).toBe('unindexed');
    expect(classifyRoute('/symbols/xrpl/STObject', symbols)).toBe('missing');
    expect(classifyRoute('/about', symbols)).toBe('missing');
  });

  it('recognises only the published transaction reference routes', () => {
    const transactionRoutes = new Set(['/transactions', '/transactions/types/Payment']);
    expect(classifyRoute('/transactions', symbols, transactionRoutes)).toBe('page');
    expect(classifyRoute('/transactions/types/Payment/', symbols, transactionRoutes)).toBe('page');
    expect(classifyRoute('/transactions/types/Paymen', symbols, transactionRoutes)).toBe('missing');
    expect(classifyRoute('/transactions', symbols)).toBe('missing');
  });
});

describe('classifyRequestPath', () => {
  it('treats paths under the asset directories or with file extensions as assets', () => {
    expect(classifyRequestPath('/assets/x').kind).toBe('asset');
    expect(classifyRequestPath('/data/x').kind).toBe('asset');
    expect(classifyRequestPath('/logo.png').kind).toBe('asset');
    expect(classifyRequestPath('/symbols/xrpl/STTx').kind).toBe('route');
  });
});
