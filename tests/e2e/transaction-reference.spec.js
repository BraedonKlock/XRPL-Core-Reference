import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from './support/test.js';
import { isCompactLayout, openPage, THEMES, useTheme } from './support/site.js';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const REFERENCE_PAGES = Object.freeze([
  ['landing', '/transactions', 'Transaction Reference'],
  ['transaction types', '/transactions/types', 'Transaction Types'],
  ['transaction type', '/transactions/types/Payment', 'Payment'],
  ['pseudo-transactions', '/transactions/pseudo-transactions', 'Pseudo-Transactions'],
  ['pseudo-transaction', '/transactions/pseudo-transactions/SetFee', 'SetFee'],
  ['common fields', '/transactions/common-fields', 'Common Fields'],
  ['result codes', '/transactions/result-codes', 'Transaction Result Codes'],
]);

async function expectNoViolations(page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    violations.map(
      (violation) =>
        `${violation.id}: ${violation.nodes
          .map((node) => node.target.join(' '))
          .slice(0, 3)
          .join(', ')}`,
    ),
  ).toEqual([]);
}

function transactionTree(page) {
  return page.getByRole('navigation', { name: 'Transaction reference' });
}

async function openSidebar(page) {
  if (await isCompactLayout(page)) {
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await expect(page.getByRole('complementary', { name: 'Reference navigation' })).toBeVisible();
  }
}

async function horizontalOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test.describe('transaction reference', () => {
  test('the sidebar tree opens category pages, and breadcrumbs lead to the landing page', async ({
    page,
  }) => {
    await openPage(page, '/');
    await openSidebar(page);
    const tree = transactionTree(page);
    await expect(tree.getByRole('button')).toHaveText(['›', '›', '›', '›']);
    await tree.getByRole('link', { name: 'Common Fields' }).click();
    await expect(page).toHaveURL(/\/transactions\/common-fields$/);
    await page
      .getByRole('navigation', { name: 'Breadcrumb' })
      .getByRole('link', { name: 'Transaction Reference' })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: 'Transaction Reference' })).toBeVisible();
    const categories = page.getByRole('list', { name: 'Transaction reference categories' });
    await expect(categories.getByRole('link')).toHaveText([
      'Transaction Types',
      'Common Fields',
      'Pseudo-Transactions',
      'Transaction Result Codes',
    ]);
  });

  for (const [name, path, heading] of REFERENCE_PAGES) {
    test(`the ${name} page is served, titled and canonical`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await expect(page).toHaveTitle(/ – XRPLD C\+\+ Reference$/);
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', `https://xrpld.dev${path}`);
      await expect(page.locator('meta[name=description]')).not.toHaveAttribute('content', '');
      await expect(page.locator('meta[name=robots]')).toHaveCount(0);
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
    });
  }

  test('a transaction type page links to its official page and its C++ class', async ({ page }) => {
    await openPage(page, '/transactions/types/Payment');
    await expect(page.getByRole('link', { name: /Payment on xrpl\.org/ })).toHaveAttribute(
      'href',
      'https://xrpl.org/docs/references/protocol/transactions/types/payment',
    );
    await expect(page.getByLabel('Payment JSON example: Example Payment JSON')).toContainText(
      '"TransactionType" : "Payment"',
    );
    await page.getByRole('link', { name: 'xrpl::Payment' }).click();
    await expect(page).toHaveURL(/\/symbols\/xrpl\/Payment$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Payment');
  });

  test('a pseudo-transaction page links to its alias and the Change transactor', async ({ page }) => {
    await openPage(page, '/transactions/pseudo-transactions/EnableAmendment');
    await expect(page.getByRole('link', { name: 'xrpl::EnableAmendment' })).toHaveAttribute(
      'href',
      '/symbols/xrpl/EnableAmendment',
    );
    await expect(page.getByRole('link', { name: 'xrpl::Change' })).toHaveAttribute(
      'href',
      '/symbols/xrpl/Change',
    );
  });

  test('unknown transaction pages answer 404 and are not indexed', async ({ page }) => {
    const response = await page.goto('/transactions/types/NoSuchTransaction');
    expect(response.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'Transaction type not found' })).toBeVisible();
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
  });

  test('global search lists both references and opens a result code at its row', async ({ page }) => {
    await openPage(page, '/');
    const search = page.getByRole('combobox', { name: 'Search the reference' });
    await search.fill('Payment');
    const cppOptions = page.getByRole('group', { name: 'C++ Reference' }).getByRole('option');
    const transactionOptions = page.getByRole('group', { name: 'Transaction Reference' }).getByRole('option');
    await expect(cppOptions.first()).toContainText('Payment');
    await expect(transactionOptions.first()).toContainText('transaction type');
    await expect(cppOptions).toHaveCount(5);
    await expect(transactionOptions).toHaveCount(3);
    await expect(cppOptions.first()).toBeInViewport();
    await expect(transactionOptions.first()).toBeInViewport();
    await expect(page.getByRole('link', { name: /^See all \d+ results$/ })).toBeAttached();
    await search.fill('tecNO_DST');
    await page.getByRole('group', { name: 'Transaction Reference' }).getByRole('option').first().click();
    await expect(page).toHaveURL(/\/transactions\/result-codes#tecNO_DST$/);
    await expect(page.locator('#tecNO_DST')).toBeInViewport();
  });

  test('the C++ search still ranks symbols first and links to symbol pages', async ({ page }) => {
    await openPage(page, '/search?q=ApplyContext');
    const results = page.getByRole('list', { name: 'Search results' });
    await expect(results.getByRole('link').first()).toHaveAttribute('href', '/symbols/xrpl/ApplyContext');
    await expect(page.getByRole('heading', { level: 2, name: 'Transaction Reference' })).toHaveCount(0);
  });

  test('the sitemap lists every transaction reference page', async ({ request }) => {
    const sitemap = await (await request.get('/sitemap.xml')).text();
    const locations = [...sitemap.matchAll(/<loc>https:\/\/xrpld\.dev(\/transactions[^<]*)<\/loc>/g)].map(
      (match) => match[1],
    );
    expect(locations).toHaveLength(87);
    for (const path of locations) {
      expect((await request.get(path)).status(), path).toBe(200);
    }
  });

  test('the sidebar moves from one transaction type to another and keeps the category open', async ({
    page,
  }) => {
    await openPage(page, '/transactions/types/Payment');
    await openSidebar(page);
    const tree = transactionTree(page);
    await expect(tree.getByRole('button', { name: 'Collapse Transaction Types' })).toBeVisible();
    await expect(tree.getByRole('link', { name: 'Payment', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(tree.getByRole('link', { name: 'Payment', exact: true })).toBeInViewport();
    await tree.getByRole('link', { name: 'TrustSet' }).click();
    await expect(page).toHaveURL(/\/transactions\/types\/TrustSet$/);
    await expect(page.getByRole('heading', { level: 1, name: 'TrustSet' })).toBeVisible();
    await openSidebar(page);
    await expect(tree.getByRole('button', { name: 'Collapse Transaction Types' })).toBeVisible();
    await expect(tree.getByRole('link', { name: 'TrustSet' })).toHaveAttribute('aria-current', 'page');
    const namespaceBox = await page.getByRole('navigation', { name: 'Namespaces and classes' }).boundingBox();
    const treeBox = await tree.boundingBox();
    expect(namespaceBox.y + namespaceBox.height).toBeLessThanOrEqual(treeBox.y);
  });

  test('a result code link opens its prefix, highlights it and closes the drawer', async ({ page }) => {
    await openPage(page, '/transactions/types/Payment');
    await openSidebar(page);
    const tree = transactionTree(page);
    await tree.getByRole('button', { name: 'Expand Transaction Result Codes' }).click();
    await tree.getByRole('button', { name: 'Expand tec – Claimed cost' }).click();
    await tree.getByRole('link', { name: 'tecNO_DST', exact: true }).click();
    await expect(page).toHaveURL(/\/transactions\/result-codes#tecNO_DST$/);
    await expect(page.locator('#tecNO_DST')).toBeInViewport();
    if (await isCompactLayout(page)) {
      await expect(page.getByRole('complementary', { name: 'Reference navigation' })).toBeHidden();
      await openSidebar(page);
    }
    await expect(tree.getByRole('link', { name: 'tecNO_DST', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await tree.getByRole('link', { name: 'tecPATH_DRY' }).click();
    await expect(page).toHaveURL(/#tecPATH_DRY$/);
    await expect(page.locator('#tecPATH_DRY')).toBeInViewport();
    if (await isCompactLayout(page)) {
      await expect(page.getByRole('complementary', { name: 'Reference navigation' })).toBeHidden();
    }
  });

  test('opening a result code directly expands its category and prefix', async ({ page }) => {
    await openPage(page, '/transactions/result-codes#temMALFORMED');
    await openSidebar(page);
    const tree = transactionTree(page);
    await expect(tree.getByRole('button', { name: 'Collapse Transaction Result Codes' })).toBeVisible();
    await expect(tree.getByRole('button', { name: 'Collapse tem – Malformed' })).toBeVisible();
    await expect(tree.getByRole('button', { name: 'Expand tec – Claimed cost' })).toBeVisible();
    await expect(tree.getByRole('link', { name: 'temMALFORMED' })).toHaveAttribute('aria-current', 'page');
    await expect(tree.getByRole('link', { name: 'temMALFORMED' })).toBeInViewport();
  });

  test('the active transaction is scrolled into view below a large expanded namespace', async ({ page }) => {
    await openPage(page, '/');
    test.skip(await isCompactLayout(page), 'The mobile drawer is closed while the page changes');
    await page.getByRole('button', { name: 'Expand xrpl' }).click();
    await expect(page.getByRole('button', { name: 'Collapse xrpl' })).toBeVisible();
    const search = page.getByRole('combobox', { name: 'Search the reference' });
    await search.fill('TrustSet');
    await page.getByRole('group', { name: 'Transaction Reference' }).getByRole('option').first().click();
    await expect(page).toHaveURL(/\/transactions\/types\/TrustSet$/);
    await expect(page.getByRole('button', { name: 'Collapse xrpl' })).toBeAttached();
    await expect(transactionTree(page).getByRole('link', { name: 'TrustSet' })).toBeInViewport();
  });

  test('the header has no extra navigation', async ({ page }) => {
    await openPage(page, '/');
    await expect(page.getByRole('banner').getByRole('link', { name: /Transaction/ })).toHaveCount(0);
  });
});

test.describe('@a11y transaction reference audit', () => {
  test.skip(({ browserName }) => browserName === 'webkit', 'axe results are audited in Chromium and Firefox');

  for (const theme of THEMES) {
    for (const [name, path] of REFERENCE_PAGES) {
      test(`${name} page has no WCAG violations in the ${theme} theme`, async ({ page }) => {
        await useTheme(page, theme);
        await openPage(page, path);
        await expectNoViolations(page);
      });
    }

    test(`the expanded sidebar tree has no WCAG violations in the ${theme} theme`, async ({ page }) => {
      await useTheme(page, theme);
      await openPage(page, '/transactions/result-codes#tecNO_DST');
      await openSidebar(page);
      await transactionTree(page).getByRole('link', { name: 'tecNO_DST', exact: true }).waitFor();
      await expectNoViolations(page);
    });

    test(`grouped search suggestions have no WCAG violations in the ${theme} theme`, async ({ page }) => {
      await useTheme(page, theme);
      await openPage(page, '/');
      await page.getByRole('combobox', { name: 'Search the reference' }).fill('Payment');
      await page.getByRole('group', { name: 'Transaction Reference' }).waitFor();
      await expectNoViolations(page);
    });
  }
});
