import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { expect, test } from './support/test.js';

const ORIGIN = 'https://xrpld.dev';
const SITEMAP_SAMPLE_INTERVAL = 20;
const SITEMAP_CHECK_BATCH = 50;
const HOME_TITLE = 'XRPLD C++ Reference | XRP Ledger Core (formerly rippled)';
const SITE_DESCRIPTION =
  "Explore the XRPLD C++ reference for the XRP Ledger's core implementation, formerly known as rippled. An unofficial guide to its classes, functions, namespaces and source code.";

function headMetadata(page) {
  return page.evaluate(() => ({
    title: document.title,
    canonicals: [...document.querySelectorAll('link[rel="canonical"]')].map((element) => element.href),
    descriptions: [...document.querySelectorAll('meta[name="description"]')].map(
      (element) => element.content,
    ),
    robots: [...document.querySelectorAll('meta[name="robots"]')].map((element) => element.content),
  }));
}

async function openAndWait(page, path, heading) {
  const response = await page.goto(path);
  await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible();
  return response;
}

async function expectMetadata(page, expected) {
  await expect.poll(() => headMetadata(page)).toEqual(expected);
}

test.describe('search engine files', () => {
  test.beforeEach(() => {
    test.skip(
      test.info().project.name !== 'desktop-chromium',
      'Server responses do not depend on the browser',
    );
  });

  test('robots.txt allows crawling and names the sitemap', async ({ request }) => {
    const response = await request.get('/robots.txt');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('text/plain; charset=utf-8');
    expect(await response.text()).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
  });

  test('the sitemap is valid XML whose URLs open as documented pages', async ({ request }) => {
    const response = await request.get('/sitemap.xml');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('application/xml; charset=utf-8');
    expect(response.headers()['content-encoding']).toBe('gzip');
    const xml = await response.text();
    expect(XMLValidator.validate(xml)).toBe(true);
    const locations = new XMLParser({ isArray: (name) => name === 'url' })
      .parse(xml)
      .urlset.url.map((url) => url.loc);
    expect(locations[0]).toBe(`${ORIGIN}/`);
    expect(new Set(locations).size).toBe(locations.length);
    expect(locations.length).toBeGreaterThan(5000);
    expect(locations.every((url) => url.startsWith(`${ORIGIN}/`) && !/[?#]/.test(url))).toBe(true);
    const sampled = locations
      .map((location) => location.slice(ORIGIN.length))
      .filter((path, position) => position % SITEMAP_SAMPLE_INTERVAL === 0 || path.includes('%'));
    for (let start = 0; start < sampled.length; start += SITEMAP_CHECK_BATCH) {
      const batch = sampled.slice(start, start + SITEMAP_CHECK_BATCH);
      const pages = await Promise.all(batch.map((path) => request.head(path)));
      pages.forEach((page, position) => {
        expect(page.status(), batch[position]).toBe(200);
        expect(page.headers()['x-robots-tag'], batch[position]).toBeUndefined();
      });
    }
  });

  test('unknown pages are 404s and search results are not indexed', async ({ request }) => {
    for (const path of [
      '/no-such-page',
      '/symbols/xrpl/NoSuchSymbol',
      '/symbols/xrpl/ApplyContext/00000000',
    ]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(404);
      expect(response.headers()['content-type'], path).toBe('text/html; charset=utf-8');
    }
    const search = await request.get('/search?q=Payment');
    expect(search.status()).toBe(200);
    expect(search.headers()['x-robots-tag']).toBe('noindex');
  });
});

test.describe('page metadata', () => {
  test('the homepage has its title, canonical URL and the site description', async ({ page }) => {
    await openAndWait(page, '/', 'XRPLD C++ Reference');
    await expectMetadata(page, {
      title: HOME_TITLE,
      canonicals: [`${ORIGIN}/`],
      descriptions: [SITE_DESCRIPTION],
      robots: [],
    });
  });

  test('a class page has a unique title, description and canonical URL', async ({ page }) => {
    await openAndWait(page, '/symbols/xrpl/Application/', 'Application');
    await expectMetadata(page, {
      title: 'xrpl::Application class – XRPLD C++ Reference',
      canonicals: [`${ORIGIN}/symbols/xrpl/Application`],
      descriptions: [
        'xrpl::Application class in rippled 3.5.0. Declared in src/xrpld/app/main/Application.h.',
      ],
      robots: [],
    });
  });

  test('percent-encoded symbol paths keep their encoding in the canonical URL', async ({ page }) => {
    const path = '/symbols/beast/detail/AgedAssociativeContainerExtractT%3Cfalse%3E';
    const response = await openAndWait(page, path, 'AgedAssociativeContainerExtractT< false >');
    expect(response.status()).toBe(200);
    await expect.poll(async () => (await headMetadata(page)).canonicals).toEqual([`${ORIGIN}${path}`]);
  });

  test('overload pages are canonical on their own, single overloads point at their set', async ({ page }) => {
    await openAndWait(page, '/symbols/xrpl/isXRP', 'isXRP');
    await expect
      .poll(async () => (await headMetadata(page)).canonicals)
      .toEqual([`${ORIGIN}/symbols/xrpl/isXRP`]);
    await page
      .getByRole('table', { name: 'Overloads' })
      .getByRole('link', { name: 'isXRP(AccountID const&)' })
      .click();
    await expect(page).toHaveURL(/\/symbols\/xrpl\/isXRP\/[0-9a-f]{8}$/);
    const overloadUrl = new URL(page.url());
    await expect
      .poll(async () => (await headMetadata(page)).canonicals)
      .toEqual([`${ORIGIN}${overloadUrl.pathname}`]);
    await expect(page).toHaveTitle('xrpl::isXRP(AccountID const&) function – XRPLD C++ Reference');

    await openAndWait(page, '/symbols/xrpl/Application', 'Application');
    await page
      .locator('a[href^="/symbols/xrpl/Application/getMasterMutex/"]')
      .first()
      .evaluate((link) => link.click());
    await expect(page).toHaveURL(/\/symbols\/xrpl\/Application\/getMasterMutex\/[0-9a-f]{8}$/);
    await expect
      .poll(async () => (await headMetadata(page)).canonicals)
      .toEqual([`${ORIGIN}/symbols/xrpl/Application/getMasterMutex`]);
  });

  test('member fragments do not change the canonical URL', async ({ page }) => {
    await page.goto('/symbols/xrpl/ApplyContext#member-view/3d5a0786');
    await expect(page.getByRole('heading', { level: 1, name: 'ApplyContext' })).toBeVisible();
    await expect
      .poll(async () => (await headMetadata(page)).canonicals)
      .toEqual([`${ORIGIN}/symbols/xrpl/ApplyContext`]);
  });

  test('search and missing pages ask not to be indexed and carry no canonical URL', async ({ page }) => {
    await openAndWait(page, '/search?q=Payment', 'Search');
    await expectMetadata(page, {
      title: 'Search: Payment – XRPLD C++ Reference',
      canonicals: [],
      descriptions: [SITE_DESCRIPTION],
      robots: ['noindex'],
    });
    await openAndWait(page, '/no-such-page', 'Page not found');
    await expect.poll(async () => (await headMetadata(page)).robots).toEqual(['noindex']);
    await openAndWait(page, '/symbols/xrpl/NoSuchSymbol', 'Symbol not found');
    await expect.poll(async () => (await headMetadata(page)).robots).toEqual(['noindex']);
    expect((await headMetadata(page)).canonicals).toEqual([]);
  });

  test('metadata follows client-side navigation and history without duplicates', async ({ page }) => {
    await openAndWait(page, '/', 'XRPLD C++ Reference');
    await page.getByRole('main').locator('a[href="/symbols/xrpl/Application"]').first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Application' })).toBeVisible();
    const application = {
      title: 'xrpl::Application class – XRPLD C++ Reference',
      canonicals: [`${ORIGIN}/symbols/xrpl/Application`],
      descriptions: [
        'xrpl::Application class in rippled 3.5.0. Declared in src/xrpld/app/main/Application.h.',
      ],
      robots: [],
    };
    await expectMetadata(page, application);
    await page
      .getByRole('navigation', { name: 'Breadcrumb' })
      .getByRole('link', { name: 'xrpl', exact: true })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: 'xrpl' })).toBeVisible();
    await expect.poll(async () => (await headMetadata(page)).canonicals).toEqual([`${ORIGIN}/symbols/xrpl`]);
    await page.goBack();
    await expectMetadata(page, application);
    await page.goBack();
    await expectMetadata(page, {
      title: HOME_TITLE,
      canonicals: [`${ORIGIN}/`],
      descriptions: [SITE_DESCRIPTION],
      robots: [],
    });
    await page.goForward();
    await expectMetadata(page, application);
  });

  test('the shell carries WebSite structured data and social metadata without CSP violations', async ({
    page,
  }) => {
    const violations = [];
    page.on('console', (message) => {
      if (/Content Security Policy/i.test(message.text())) {
        violations.push(message.text());
      }
    });
    await openAndWait(page, '/', 'XRPLD C++ Reference');
    const structured = await page.evaluate(() =>
      [...document.querySelectorAll('script[type="application/ld+json"]')].map((element) =>
        JSON.parse(element.textContent),
      ),
    );
    expect(structured).toEqual([
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'XRPLD C++ Reference',
        alternateName: 'xrpld.dev',
        url: `${ORIGIN}/`,
      },
    ]);
    const image = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(image).toBe(`${ORIGIN}/images/xrpld-logo-black.png`);
    const imageResponse = await page.request.get(new URL(image).pathname);
    expect(imageResponse.status()).toBe(200);
    expect(imageResponse.headers()['content-type']).toBe('image/png');
    expect(violations).toEqual([]);
  });
});
