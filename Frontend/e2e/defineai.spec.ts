import { expect, test, type Page } from '@playwright/test';

const REQUIRED_PALETTE_HEX = [
  '#ece5eb',
  '#f03737',
  '#eb7b5c',
  '#bb8dc1',
  '#ffffff',
];

const REQUIRED_PALETTE_RGB = [
  'rgb(236, 229, 235)',
  'rgb(240, 55, 55)',
  'rgb(235, 123, 92)',
  'rgb(187, 141, 193)',
  'rgb(255, 255, 255)',
];

async function verifyRouteVisualIntegrity(page: Page, routePath: string) {
  await page.goto(routePath, { waitUntil: 'networkidle' });

  // Wait for bundled @fontsource/* fonts across the full multi-font system
  const fontChecks = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      plusJakartaSans: document.fonts.check('16px "Plus Jakarta Sans"'),
      spaceGrotesk: document.fonts.check('700 24px "Space Grotesk"'),
      josefinSans: document.fonts.check('700 18px "Josefin Sans"'),
    };
  });
  expect(
    fontChecks.plusJakartaSans,
    `Plus Jakarta Sans font loaded on ${routePath}`
  ).toBe(true);
  expect(
    fontChecks.spaceGrotesk,
    `Space Grotesk font loaded on ${routePath}`
  ).toBe(true);
  expect(
    fontChecks.josefinSans,
    `Josefin Sans font loaded on ${routePath}`
  ).toBe(true);

  const styles = await page.evaluate(() => {
    const bodyStyle = window.getComputedStyle(document.body);
    const h1 = document.querySelector('h1');
    const h1Style = h1 ? window.getComputedStyle(h1) : null;
    const rootStyle = window.getComputedStyle(document.documentElement);

    return {
      bodyFont: bodyStyle.fontFamily,
      h1Font: h1Style?.fontFamily ?? '',
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      cssVars: {
        bgCanvas: rootStyle.getPropertyValue('--bg-canvas').trim().toLowerCase(),
        surfaceWhite: rootStyle.getPropertyValue('--surface-white').trim().toLowerCase(),
        accentCrimson: rootStyle.getPropertyValue('--accent-crimson').trim().toLowerCase(),
        gradCoral: rootStyle.getPropertyValue('--grad-coral').trim().toLowerCase(),
        gradOrchid: rootStyle.getPropertyValue('--grad-orchid').trim().toLowerCase(),
      },
      renderedPaletteMatches: (() => {
        const found = new Set<string>();
        const allEls = Array.from(document.querySelectorAll('*'));
        for (const el of allEls) {
          const cs = window.getComputedStyle(el);
          for (const val of [
            cs.backgroundColor,
            cs.color,
            cs.borderTopColor,
            cs.backgroundImage,
            cs.fill,
          ]) {
            if (val) found.add(val.toLowerCase());
          }
        }
        return Array.from(found).join(' | ');
      })(),
    };
  });

  expect(styles.bodyFont.toLowerCase()).toContain('plus jakarta sans');
  if (styles.h1Font) {
    expect(styles.h1Font.toLowerCase()).toContain('space grotesk');
  }

  const brandWordmark = page
    .getByTestId('brand-wordmark')
    .locator('visible=true')
    .first();
  await expect(
    brandWordmark,
    `Brand wordmark visible on ${routePath}`
  ).toBeVisible();
  const brandFont = await brandWordmark.evaluate(
    (el) => window.getComputedStyle(el).fontFamily
  );
  expect(brandFont.toLowerCase()).toContain('josefin sans');
  expect(
    styles.scrollWidth,
    `No horizontal overflow on ${routePath}`
  ).toBeLessThanOrEqual(styles.innerWidth + 1);

  const varValues = Object.values(styles.cssVars).map((v) =>
    v === '#fff' ? '#ffffff' : v
  );
  for (const hex of REQUIRED_PALETTE_HEX) {
    expect(varValues, `CSS token for ${hex} on ${routePath}`).toContain(hex);
  }
  for (const rgb of REQUIRED_PALETTE_RGB) {
    expect(
      styles.renderedPaletteMatches,
      `Rendered styles contain ${rgb} on ${routePath}`
    ).toContain(rgb);
  }

  // Verify every visible <img> loads cleanly with naturalWidth > 0
  const imageReport = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('img'));
    return imgs
      .filter((img) => {
        const rect = img.getBoundingClientRect();
        const cs = window.getComputedStyle(img);
        return (
          cs.display !== 'none' &&
          cs.visibility !== 'hidden' &&
          rect.width > 0 &&
          rect.height > 0
        );
      })
      .map((img) => ({
        alt: img.alt,
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      }));
  });

  expect(
    imageReport.length,
    `Expected at least 1 visible image on ${routePath}`
  ).toBeGreaterThan(0);
  for (const img of imageReport) {
    expect(img.complete, `Image "${img.alt}" complete on ${routePath}`).toBe(true);
    expect(img.naturalWidth, `Image "${img.alt}" naturalWidth > 0 on ${routePath}`).toBeGreaterThan(0);
  }
}

test.describe('Define.ai Full E2E & Visual Verification Suite', () => {
  test('renders /, /how-it-works, /about, /contact, and 404 cleanly with typography, brand palette, images, and zero console/page errors', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await verifyRouteVisualIntegrity(page, '/');
    await verifyRouteVisualIntegrity(page, '/how-it-works');
    await verifyRouteVisualIntegrity(page, '/about');
    await verifyRouteVisualIntegrity(page, '/contact');
    await verifyRouteVisualIntegrity(page, '/login');
    await verifyRouteVisualIntegrity(page, '/signup');
    await verifyRouteVisualIntegrity(page, '/nonexistent-route-check');

    await expect(page.getByText('404 · Studio Route Not Found')).toBeVisible();

    expect(consoleErrors, 'Zero console.error across all routes').toEqual([]);
    expect(pageErrors, 'Zero uncaught pageerror across all routes').toEqual([]);
  });

  test('Marketing flow (/): Hero TTS preview, interactive workspace preview, FAQ accordion, secondary pages, and AuthModal', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedUrls: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400) failedUrls.push(`${res.status()} ${res.url()}`);
    });

    await page.goto('/', { waitUntil: 'networkidle' });

    // Hero TTS preview button
    const heroAiBtn = page.getByRole('button', { name: /Preview AI Voice/i });
    await heroAiBtn.click();
    await expect(
      page.getByRole('button', { name: /Stop AI Voice/i })
    ).toBeVisible();
    await page.getByRole('button', { name: /Stop AI Voice/i }).click();

    // Public overview previews are separate from the live workspaces.
    await expect(page.getByText('A better process, by design.')).toBeVisible();
    const workspace = page.locator('#workspace-preview');
    const recruiter = workspace.getByRole('region', { name: 'Recruiter overview' });
    await expect(recruiter.getByRole('heading', { name: 'Overview', exact: true })).toHaveCSS('color', 'rgb(25, 25, 25)');
    await expect(recruiter.getByText('Define.ai Talent', { exact: true })).toHaveCSS('color', 'rgb(25, 25, 25)');
    await expect(recruiter.getByText('Open roles', { exact: true })).toBeVisible();
    await expect(recruiter.getByRole('heading', { name: 'Application pipeline' })).toBeVisible();
    await workspace.getByRole('button', { name: 'Candidate overview' }).click();
    const candidate = workspace.getByRole('region', { name: 'Candidate overview' });
    await expect(candidate.getByRole('heading', { name: 'Overview', exact: true })).toHaveCSS('color', 'rgb(25, 25, 25)');
    await expect(candidate.getByText('Maya Lin', { exact: true })).toHaveCSS('color', 'rgb(25, 25, 25)');
    await expect(candidate.getByText('Submitted applications', { exact: true })).toBeVisible();
    await expect(candidate.getByRole('progressbar', { name: 'Sample profile completion' })).toBeVisible();
    await expect(candidate.getByRole('heading', { name: 'Application progress' })).toBeVisible();
    await expect(recruiter).toHaveCount(0);
    await workspace.getByRole('button', { name: 'Recruiter overview' }).click();
    await expect(recruiter).toBeVisible();

    // FAQ Accordion interaction
    const faqButton = page.getByRole('button', {
      name: /How does AI fit into hiring\?/i,
    });
    await expect(faqButton).toHaveAttribute('aria-expanded', 'false');
    await faqButton.click();
    await expect(faqButton).toHaveAttribute('aria-expanded', 'true');
    await expect(
      page.getByText(/Hiring decisions remain with people\./i)
    ).toBeVisible();

    // Navigate to /how-it-works, /about, /contact
    await page.goto('/how-it-works', { waitUntil: 'networkidle' });
    await expect(page.getByText('Two paths. One better hiring experience.')).toBeVisible();
    await page.getByRole('tab', { name: 'Job seekers' }).click();
    await expect(page.getByText('Take your interview')).toBeVisible();

    await page.goto('/about', { waitUntil: 'networkidle' });
    await expect(page.getByText('Better connections. Better hiring.')).toBeVisible();

    await page.goto('/contact', { waitUntil: 'networkidle' });
    await expect(page.getByText("Let's start a conversation.")).toBeVisible();

    await page.goto('/', { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: /Find a job/i }).first().click();
    await expect(page).toHaveURL(/\/signup\?role=candidate/);
    await expect(
      page.getByRole('heading', { name: /Create your account/i })
    ).toBeVisible();

    expect(failedUrls, 'No 4xx/5xx network responses').toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
