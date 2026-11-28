import { expect, test } from './support/test.js';
import { decodePng } from './support/png.js';
import { isCompactLayout, openPage, THEMES, useTheme } from './support/site.js';

const HEADER_COLOURS = Object.freeze({
  light: { background: [16, 35, 59], logo: [240, 244, 248] },
  dark: { background: [10, 22, 34], logo: [240, 244, 248] },
});
const LOGO_SIZE = 28;
const HEADER_HEIGHT = 56;

function logoOf(page) {
  return page
    .getByRole('link', { name: /^XRPLD C\+\+ Reference/ })
    .locator('[aria-hidden="true"]')
    .first();
}

function near(pixel, [red, green, blue], tolerance = 4) {
  return (
    Math.abs(pixel.red - red) <= tolerance &&
    Math.abs(pixel.green - green) <= tolerance &&
    Math.abs(pixel.blue - blue) <= tolerance
  );
}

function distance(pixel, target) {
  const [red, green, blue] = Array.isArray(target) ? target : [target.red, target.green, target.blue];
  return Math.hypot(pixel.red - red, pixel.green - green, pixel.blue - blue);
}

function allPixels(image) {
  const pixels = [];
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      pixels.push(image.pixelAt(x, y));
    }
  }
  return pixels;
}

async function iconHrefs(page) {
  return page
    .locator('link[rel="icon"]')
    .evaluateAll((links) =>
      links.map((link) => ({ type: link.getAttribute('type'), href: link.getAttribute('href') })),
    );
}

test.describe('site logo', () => {
  for (const theme of THEMES) {
    test(`renders the new logo on a transparent background in the ${theme} theme`, async ({ page }) => {
      await useTheme(page, theme);
      await openPage(page, '/');
      const logo = logoOf(page);
      await expect(logo).toBeVisible();
      const styles = await logo.evaluate((element) => {
        const computed = getComputedStyle(element);
        return {
          colour: computed.backgroundColor,
          headerText: getComputedStyle(element.closest('a')).color,
          mask: computed.maskImage,
        };
      });
      expect(styles.mask).toMatch(/xrpld-logo-[\w-]+\.svg/);
      expect(styles.colour).toBe(styles.headerText);
      expect(styles.colour).toBe(`rgb(${HEADER_COLOURS[theme].logo.join(', ')})`);

      const image = decodePng(await logo.screenshot());
      const corners = [
        image.pixelAt(0, 0),
        image.pixelAt(image.width - 1, 0),
        image.pixelAt(0, image.height - 1),
        image.pixelAt(image.width - 1, image.height - 1),
      ];
      for (const corner of corners) {
        expect(near(corner, HEADER_COLOURS[theme].background)).toBe(true);
      }
      const pixels = allPixels(image);
      const { background, logo: ink } = HEADER_COLOURS[theme];
      const closerToInk = pixels.filter(
        (pixel) =>
          distance(pixel, ink) <
          distance(pixel, { red: background[0], green: background[1], blue: background[2] }),
      );
      expect(closerToInk.length).toBeGreaterThan(pixels.length * 0.04);
      expect(pixels.filter((pixel) => near(pixel, ink, 12)).length).toBeGreaterThanOrEqual(10);
      expect(pixels.filter((pixel) => pixel.red > 245 && pixel.green > 245 && pixel.blue > 245)).toEqual([]);
      expect(pixels.filter((pixel) => pixel.red < 5 && pixel.green < 5 && pixel.blue < 5)).toEqual([]);
    });
  }

  test('keeps its size and position when the theme changes', async ({ page }) => {
    await useTheme(page, 'light');
    await openPage(page, '/');
    const logo = logoOf(page);
    const before = await logo.boundingBox();
    expect(before.width).toBe(LOGO_SIZE);
    expect(before.height).toBe(LOGO_SIZE);
    const header = await page.getByRole('banner').boundingBox();
    expect(header.height).toBe(HEADER_HEIGHT);
    expect(before.y + before.height / 2).toBeCloseTo(header.y + header.height / 2, 0);
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await logo.boundingBox()).toEqual(before);
    expect((await page.getByRole('banner').boundingBox()).height).toBe(HEADER_HEIGHT);
  });

  test('fits the header on every screen size', async ({ page }) => {
    await openPage(page, '/symbols/xrpl/ApplyContext');
    const logo = await logoOf(page).boundingBox();
    const viewport = page.viewportSize();
    expect(logo.width).toBe(LOGO_SIZE);
    expect(logo.x).toBeGreaterThanOrEqual(0);
    expect(logo.x + logo.width).toBeLessThanOrEqual(viewport.width);
    if (await isCompactLayout(page)) {
      const menu = await page.getByRole('button', { name: 'Open navigation' }).boundingBox();
      expect(logo.x).toBeGreaterThanOrEqual(menu.x + menu.width);
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('loads the logo once as a cached SVG file', async ({ page }) => {
    const logoRequests = [];
    page.on('request', (request) => {
      if (/\/assets\/xrpld-logo/.test(request.url())) {
        logoRequests.push(request.url());
      }
    });
    await openPage(page, '/');
    await openPage(page, '/symbols/xrpl/STTx');
    expect(logoRequests.filter((url) => url.endsWith('.svg')).length).toBeGreaterThanOrEqual(1);
    expect(logoRequests.filter((url) => url.endsWith('.png'))).toEqual([]);
  });
});

test.describe('favicon', () => {
  test('offers the theme-aware SVG and a transparent PNG fallback', async ({ page, request }) => {
    await openPage(page, '/');
    const icons = await iconHrefs(page);
    expect(icons.map((icon) => icon.type)).toEqual(['image/png', 'image/svg+xml']);
    const png = await request.get(icons[0].href);
    expect(png.headers()['content-type']).toBe('image/png');
    const image = decodePng(await png.body());
    expect(image.width).toBe(554);
    expect(image.pixelAt(0, 0).alpha).toBe(0);
    expect(image.pixelAt(553, 553).alpha).toBe(0);
    const svg = await request.get(icons[1].href);
    expect(svg.headers()['content-type']).toBe('image/svg+xml');
    const source = await svg.text();
    expect(source).not.toMatch(/<rect|background/);
  });

  for (const scheme of ['light', 'dark']) {
    test(`is drawn in ${scheme === 'light' ? 'black' : 'white'} for a ${scheme} colour scheme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await openPage(page, '/');
      const { href } = (await iconHrefs(page)).find((icon) => icon.type === 'image/svg+xml');
      await page.evaluate(async (source) => {
        const image = document.createElement('img');
        image.id = 'favicon-preview';
        image.src = source;
        image.width = 32;
        image.height = 32;
        image.style.cssText =
          'position: fixed; top: 0; left: 0; z-index: 9999; background: rgb(128, 128, 128)';
        document.body.append(image);
        await image.decode();
      }, href);
      const pixels = allPixels(decodePng(await page.locator('#favicon-preview').screenshot()));
      const nearBlack = pixels.filter(
        (pixel) => pixel.red < 40 && pixel.green < 40 && pixel.blue < 40,
      ).length;
      const nearWhite = pixels.filter(
        (pixel) => pixel.red > 215 && pixel.green > 215 && pixel.blue > 215,
      ).length;
      if (scheme === 'light') {
        expect(nearBlack).toBeGreaterThan(20);
        expect(nearWhite).toBe(0);
      } else {
        expect(nearWhite).toBeGreaterThan(20);
        expect(nearBlack).toBe(0);
      }
    });
  }
});
