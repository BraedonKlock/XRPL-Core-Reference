import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from './support/test.js';
import { expandSection, openPage, sectionToggle, THEMES, useTheme } from './support/site.js';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const CLASS_PAGE = '/symbols/xrpl/ApplyContext';
const LARGE_CLASS_PAGE = '/symbols/xrpl/STObject';
const MEMBER_SECTIONS = Object.freeze([
  'Constructors and destructor',
  'Methods',
  'Fields',
  'Private members',
]);

function filterInput(page, title) {
  return page.getByRole('searchbox', { name: `Filter ${title}` });
}

test.describe('member sections', () => {
  for (const theme of THEMES) {
    test(`@a11y expanded and filtered sections have no WCAG violations in the ${theme} theme`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName === 'webkit', 'axe results are audited in Chromium and Firefox');
      await useTheme(page, theme);
      await openPage(page, CLASS_PAGE);
      for (const title of MEMBER_SECTIONS) {
        await expandSection(page, title);
      }
      await filterInput(page, 'Methods').fill('view');
      await filterInput(page, 'Fields').fill('nothing matches this');
      await expect(page.getByText('No members match “nothing matches this”.')).toBeVisible();
      const clearBox = await page.getByRole('button', { name: 'Clear Methods filter' }).boundingBox();
      expect(clearBox.width).toBeGreaterThanOrEqual(24);
      expect(clearBox.height).toBeGreaterThanOrEqual(24);
      await page.evaluate(() => window.scrollTo(0, 0));
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(violations.map((violation) => violation.id)).toEqual([]);
    });

    test(`collapsed sections have no WCAG violations in the ${theme} theme`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName === 'webkit', 'axe results are audited in Chromium and Firefox');
      await useTheme(page, theme);
      await openPage(page, LARGE_CLASS_PAGE);
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(violations.map((violation) => violation.id)).toEqual([]);
    });
  }

  test('sections start collapsed with counts and the overview stays visible', async ({ page }) => {
    await openPage(page, CLASS_PAGE);
    await expect(page.getByRole('region', { name: 'Description' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Declaration' })).toBeVisible();
    for (const title of MEMBER_SECTIONS) {
      await expect(sectionToggle(page, title)).toHaveAttribute('aria-expanded', 'false');
    }
    await expect(page.getByRole('table')).toHaveCount(0);
    await expect(sectionToggle(page, 'Fields')).toHaveAccessibleName('Fields 5 members');
  });

  test('sections and filters work with the keyboard alone', async ({ page }) => {
    await openPage(page, CLASS_PAGE);
    const methods = sectionToggle(page, 'Methods');
    await methods.focus();
    await page.keyboard.press('Enter');
    await expect(methods).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab');
    const filter = filterInput(page, 'Methods');
    await expect(filter).toBeFocused();
    await page.keyboard.type('STAmount');
    const table = page.getByRole('table', { name: 'Methods' });
    await expect(table.getByRole('row')).toHaveCount(2);
    await expect(table.getByRole('link', { name: 'deliver(STAmount const&)' })).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Clear Methods filter' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(filter).toBeFocused();
    await expect(filter).toHaveValue('');
    await page.keyboard.type('view');
    await page.keyboard.press('Escape');
    await expect(filter).toHaveValue('');
    await methods.focus();
    await page.keyboard.press('Space');
    await expect(methods).toHaveAttribute('aria-expanded', 'false');
  });

  test('a member fragment expands its section and scrolls the member into view', async ({ page }) => {
    await openPage(page, `${CLASS_PAGE}#member-view/8ca9df3f`);
    await expect(sectionToggle(page, 'Methods')).toHaveAttribute('aria-expanded', 'true');
    const row = page.locator('[id="member-view/8ca9df3f"]');
    await expect(row).toBeVisible();
    await expect(row).toBeInViewport();
    await expect(row.getByRole('link', { name: 'view() const' })).toBeVisible();
    await expect(sectionToggle(page, 'Fields')).toHaveAttribute('aria-expanded', 'false');
  });

  test('member fragments survive a reload and existing section fragments still work', async ({ page }) => {
    await openPage(page, `${CLASS_PAGE}#member-flags_`);
    await page.reload();
    await page.getByRole('main').waitFor();
    await expect(sectionToggle(page, 'Private members')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('[id="member-flags_"]')).toBeInViewport();

    await openPage(page, `${CLASS_PAGE}#fields`);
    await expect(sectionToggle(page, 'Fields')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#fields')).toBeInViewport();
  });

  test('following an On this page link opens the section', async ({ page }) => {
    await openPage(page, CLASS_PAGE);
    const contents = page.getByRole('navigation', { name: 'On this page' });
    test.skip(!(await contents.isVisible()), 'The contents panel only appears on wide screens');
    await contents.getByRole('link', { name: 'Private members' }).click();
    await expect(page).toHaveURL(/#private-members$/);
    await expect(sectionToggle(page, 'Private members')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#private-members')).toBeInViewport();
  });

  test('member links inside an expanded section still open member pages', async ({ page }) => {
    await openPage(page, CLASS_PAGE);
    await expandSection(page, 'Methods');
    await filterInput(page, 'Methods').fill('view() const');
    await page.getByRole('table', { name: 'Methods' }).getByRole('link', { name: 'view() const' }).click();
    await expect(page).toHaveURL(/\/symbols\/xrpl\/ApplyContext\/view\/8ca9df3f$/);
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'ApplyContext' })).toBeVisible();
  });

  test('expanded sections with filters fit the viewport', async ({ page }) => {
    await openPage(page, LARGE_CLASS_PAGE);
    await expandSection(page, 'Methods');
    await filterInput(page, 'Methods').fill('get');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
    const box = await filterInput(page, 'Methods').boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
  });
});
