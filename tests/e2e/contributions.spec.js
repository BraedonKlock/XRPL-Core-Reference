import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from './support/test.js';
import { openPage, THEMES, useTheme } from './support/site.js';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const OVERLOAD_PAGE = '/symbols/xrpl/isXRP/6b2a4439';
const OVERLOAD_SET_PAGE = '/symbols/xrpl/isXRP';
const ISSUES_URL = 'https://github.com/BraedonKlock/XRPL-Core-Reference/issues/new';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.openedUrls = [];
    window.open = (url, target, features) => {
      window.openedUrls.push({ url, target, features });
      return null;
    };
  });
});

async function openForm(page, path) {
  await openPage(page, path);
  await page.getByRole('button', { name: 'Improve Developer Notes' }).click();
  const dialog = page.getByRole('dialog', { name: 'Contribute Developer Notes' });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function openedIssue(page) {
  const opened = await page.evaluate(() => window.openedUrls);
  expect(opened).toHaveLength(1);
  expect(opened[0].target).toBe('_blank');
  expect(opened[0].features).toBe('noopener,noreferrer');
  const url = new URL(opened[0].url);
  expect(`${url.origin}${url.pathname}`).toBe(ISSUES_URL);
  return { title: url.searchParams.get('title'), body: url.searchParams.get('body') };
}

test.describe('contribution form', () => {
  for (const theme of THEMES) {
    test(`@a11y the open form has no WCAG violations in the ${theme} theme`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName === 'webkit', 'axe results are audited in Chromium and Firefox');
      await useTheme(page, theme);
      const dialog = await openForm(page, OVERLOAD_SET_PAGE);
      for (const name of ['Purpose', 'Important notes', 'Code examples']) {
        await dialog.getByRole('checkbox', { name }).check();
      }
      await dialog.getByRole('button', { name: 'Submit Contribution' }).click();
      await expect(dialog.getByRole('alert')).toBeVisible();
      await dialog.evaluate((element) => element.scrollTo(0, 0));
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(violations.map((violation) => violation.id)).toEqual([]);
    });

    test(`@a11y the finish step has no WCAG violations in the ${theme} theme`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName === 'webkit', 'axe results are audited in Chromium and Firefox');
      await useTheme(page, theme);
      const dialog = await openForm(page, OVERLOAD_PAGE);
      await dialog.getByRole('checkbox', { name: 'Purpose' }).check();
      await dialog.getByRole('textbox', { name: 'Purpose' }).fill('A purpose.');
      await dialog.getByRole('button', { name: 'Submit Contribution' }).click();
      await expect(dialog.getByRole('heading', { name: 'Finish on GitHub' })).toBeFocused();
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(violations.map((violation) => violation.id)).toEqual([]);
    });
  }

  test('submits a complete contribution as a prefilled GitHub issue', async ({ page }) => {
    const dialog = await openForm(page, OVERLOAD_PAGE);
    await expect(dialog).toContainText('for xrpl::isXRP · isXRP(Asset const&)');
    await dialog.getByRole('checkbox', { name: 'Purpose' }).check();
    await dialog.getByRole('checkbox', { name: 'Code examples' }).check();
    await dialog.getByRole('textbox', { name: 'Purpose' }).fill('Checks for **XRP**.');
    await dialog.getByRole('textbox', { name: 'Title' }).fill('Branching');
    await dialog.getByRole('textbox', { name: 'C++ code' }).fill('if (isXRP(asset))\n{\n    return;\n}');
    await dialog.getByRole('button', { name: 'Submit Contribution' }).click();
    const { title, body } = await openedIssue(page);
    expect(title).toBe('Developer Notes: xrpl::isXRP');
    expect(body).toContain('**Overload:** `isXRP(Asset const&)` (signature key `xrpl::isXRP(Asset const&)`)');
    expect(body).toContain(`**Page:** ${new URL(page.url()).origin}${OVERLOAD_PAGE}`);
    expect(body).toContain('```cpp\nif (isXRP(asset))\n{\n    return;\n}\n```');
    await expect(dialog.getByRole('link', { name: 'Open GitHub again' })).toHaveAttribute('target', '_blank');
  });

  test('asks for the overload of each example on an overload-set page', async ({ page }) => {
    const dialog = await openForm(page, OVERLOAD_SET_PAGE);
    await dialog.getByRole('checkbox', { name: 'Code examples' }).check();
    const overload = dialog.getByRole('combobox', { name: 'Overload' });
    await expect(overload.getByRole('option')).toHaveCount(8);
    await dialog.getByRole('textbox', { name: 'Title' }).fill('Currency');
    await dialog.getByRole('textbox', { name: 'C++ code' }).fill('isXRP(currency);');
    await dialog.getByRole('button', { name: 'Submit Contribution' }).click();
    await expect(overload).toBeFocused();
    await expect(overload).toHaveAttribute('aria-invalid', 'true');
    await overload.selectOption({ label: 'isXRP(Currency const&)' });
    await dialog.getByRole('button', { name: 'Submit Contribution' }).click();
    const { body } = await openedIssue(page);
    expect(body).toContain(
      '**Overload:** `isXRP(Currency const&)` (signature key `xrpl::isXRP(Currency const&)`)',
    );
  });

  test('works with the keyboard, keeps focus inside and returns it on Escape', async ({ page }) => {
    await openPage(page, OVERLOAD_PAGE);
    const button = page.getByRole('button', { name: 'Improve Developer Notes' });
    await button.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Contribute Developer Notes' });
    await expect(dialog).toBeVisible();
    for (let step = 0; step < 12; step += 1) {
      await page.keyboard.press('Tab');
      const outside = await page.evaluate(
        () => document.activeElement !== document.body && !document.activeElement.closest('dialog'),
      );
      expect(outside).toBe(false);
    }
    await dialog.getByRole('checkbox', { name: 'Purpose' }).focus();
    await page.keyboard.press('Space');
    await expect(dialog.getByRole('checkbox', { name: 'Purpose' })).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
    await button.press('Enter');
    await expect(dialog.getByRole('checkbox', { name: 'Purpose' })).toBeChecked();
  });

  test('cancelling sends nothing', async ({ page }) => {
    const dialog = await openForm(page, OVERLOAD_PAGE);
    await dialog.getByRole('checkbox', { name: 'Important notes' }).check();
    await dialog.getByRole('textbox', { name: 'Important notes' }).fill('Not sent');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    expect(await page.evaluate(() => window.openedUrls)).toEqual([]);
  });

  test('copies long contributions to the clipboard before opening GitHub', async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Clipboard permissions can be granted only in Chromium');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const dialog = await openForm(page, OVERLOAD_PAGE);
    await dialog.getByRole('checkbox', { name: 'Purpose' }).check();
    await dialog.getByRole('textbox', { name: 'Purpose' }).fill('A long line of purpose text.\n'.repeat(500));
    await dialog.getByRole('button', { name: 'Submit Contribution' }).click();
    await expect(dialog).toContainText('copied to your clipboard');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain('### Purpose');
    expect(copied.match(/A long line of purpose text\./g)).toHaveLength(500);
    const { body } = await openedIssue(page);
    expect(body).toContain('copied to the clipboard');
    await expect(dialog.getByRole('textbox', { name: 'Contribution text' })).toHaveValue(copied);
  });

  test('fits small screens and scrolls within the dialog', async ({ page }) => {
    const dialog = await openForm(page, OVERLOAD_SET_PAGE);
    for (const name of ['Purpose', 'Important notes', 'Code examples']) {
      await dialog.getByRole('checkbox', { name }).check();
    }
    await dialog.getByRole('button', { name: 'Add another example' }).click();
    const viewport = page.viewportSize();
    const box = await dialog.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.height).toBeLessThanOrEqual(viewport.height);
    const overflow = await dialog.evaluate((element) => ({
      horizontal: element.scrollWidth - element.clientWidth,
      vertical: element.scrollHeight > element.clientHeight,
    }));
    expect(overflow.horizontal).toBeLessThanOrEqual(1);
    expect(overflow.vertical).toBe(true);
    const submit = dialog.getByRole('button', { name: 'Submit Contribution' });
    await submit.scrollIntoViewIfNeeded();
    await expect(submit).toBeInViewport();
  });

  test('shows one contextual label from the first render, without flickering', async ({ page }) => {
    await page.addInitScript(() => {
      window.contributionLabels = [];
      const record = () => {
        for (const button of document.querySelectorAll('button')) {
          const label = button.textContent.trim();
          if (/Developer Notes$/.test(label) && window.contributionLabels.at(-1) !== label) {
            window.contributionLabels.push(label);
          }
        }
      };
      new MutationObserver(record).observe(document, { subtree: true, childList: true, characterData: true });
    });
    await openPage(page, OVERLOAD_PAGE);
    await expect(page.getByRole('button', { name: 'Improve Developer Notes' })).toBeVisible();
    expect(await page.evaluate(() => window.contributionLabels)).toEqual(['Improve Developer Notes']);

    await page.goto('/symbols/xrpl/ApplyContext');
    await expect(page.getByRole('button', { name: 'Add Developer Notes' })).toBeVisible();
    expect(await page.evaluate(() => window.contributionLabels)).toEqual(['Add Developer Notes']);
  });

  test('is not offered on namespace pages', async ({ page }) => {
    await openPage(page, '/symbols/xrpl');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: /Developer Notes$/ })).toHaveCount(0);
  });
});
