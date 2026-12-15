// Browser-only review: no production hosts or credentialed/financial submissions.
/* eslint-disable @typescript-eslint/no-require-imports -- allows an explicit local Playwright path without a production dependency. */
const { chromium } = require(process.env.UI_PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const origin = new URL(process.argv[2] || 'http://127.0.0.1:4317');
assert.equal(origin.hostname, '127.0.0.1');
assert.equal(origin.protocol, 'http:');
const out = path.resolve(process.argv[3] || 'tmp/ui-review');
const after = process.argv[4] === 'after';
const app = path.resolve('src/app');
const marketingSource = fs.readFileSync(path.join(app, '[slug]/page.tsx'), 'utf8');
const marketingSlugs = [...marketingSource.split('const pages:')[1].split('\n};')[0].matchAll(/^  (?:"([\w-]+)"|([\w-]+)): /gm)].map((match) => match[1] || match[2]);
const manifest = JSON.parse(fs.readFileSync('.next/prerender-manifest.json', 'utf8'));
const guides = Object.keys(manifest.routes).filter((route) => route.startsWith('/blog/'));
const publicRoutes = [...new Set(['/', '/services', '/pricing', '/payments', '/payments/crypto', '/resellers', '/api-docs', '/instagram', '/facebook', '/youtube', '/tiktok', '/telegram', '/blog', '/login', '/register', '/forgot-password', '/verify-email', ...marketingSlugs.map((slug) => `/${slug}`), ...guides])];
const protectedRoutes = fs.readdirSync(app, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name === 'page.tsx')
  .map((entry) => `/${path.relative(app, entry.parentPath).split(path.sep).join('/')}`)
  .filter((route) => /^\/(admin|dashboard)(\/|$)/.test(route))
  .map((route) => route.replace(/\[(?:section|id)\]/g, 'local-ui-sample'));
const emailSections = fs.readFileSync(path.join(app, 'admin/email-marketing/[section]/page.tsx'), 'utf8').match(/new Set\(\[([^\]]+)\]\)/)[1];
protectedRoutes.push(...JSON.parse(`[${emailSections}]`).map((section) => `/admin/email-marketing/${section}`));
const keyRoutes = ['/', '/services', '/pricing', '/login', '/register', '/resellers', '/api-docs', '/blog', '/instagram'];
const expectedAccountHeadings = { '/login': 'Welcome back', '/register': 'Create your account' };
const captureRoutes = new Set(['/', '/services', '/pricing', '/login', '/register', '/resellers']);
const widths = [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920];
const screenshotWidths = new Set([390, 768, 1440]);
const report = { public: {}, anonymousGuards: {}, viewports: [], interactions: {}, errors: [] };
fs.mkdirSync(out, { recursive: true });

async function check() {
  const browser = await chromium.launch({ ...(process.env.UI_BROWSER_PATH ? { executablePath: process.env.UI_BROWSER_PATH } : {}), headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await ctx.route('**/*', (route) => route.request().url().startsWith(`${origin.origin}/`) && ['GET', 'HEAD'].includes(route.request().method()) ? route.continue() : route.abort());
    const page = await ctx.newPage();
    page.on('pageerror', (err) => report.errors.push({ page: new URL(page.url()).pathname, message: err.message.split('\n')[0] }));
    for (const route of [...publicRoutes, '/ui-test-missing-route', '/ui/test/missing', '/services/local-ui-missing']) {
      const response = await page.goto(new URL(route, origin).href, { waitUntil: 'domcontentloaded' });
      if (after && response.status() === 404) await page.getByRole('heading', { level: 1, name: 'Page not found' }).waitFor({ timeout: 5000 });
      const heading = page.locator('h1');
      report.public[route] = { status: response.status(), title: await page.title(), headings: await heading.count(), heading: (await heading.allTextContents())[0] ?? null };
    }
    for (const route of [...new Set(protectedRoutes)]) {
      const response = await ctx.request.get(new URL(route, origin).href, { maxRedirects: 0 });
      report.anonymousGuards[route] = { status: response.status(), location: response.headers().location };
    }
    if (after) {
      assert.equal(report.public['/ui-test-missing-route'].status, 404);
      assert.equal(report.public['/ui-test-missing-route'].headings, 1);
      assert.equal(report.public['/ui/test/missing'].status, 404);
      assert.equal(report.public['/ui/test/missing'].headings, 1);
      assert.equal(report.public['/services/local-ui-missing'].status, 404);
      assert.equal(report.public['/services/local-ui-missing'].headings, 1);
      for (const route of publicRoutes) assert.equal(report.public[route].status, 200, route);
      for (const [route, guard] of Object.entries(report.anonymousGuards)) {
        assert.equal(guard.status, 307, route);
        assert.equal(new URL(guard.location, origin).pathname, '/login', route);
      }
    }
    for (const route of keyRoutes) {
      for (const width of widths) {
        await page.setViewportSize({ width, height: width < 500 ? 844 : 1000 });
        await page.goto(new URL(route, origin).href);
        const state = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth, css: [...document.querySelectorAll('link[rel=stylesheet]')].map((node) => new URL(node.href).pathname).sort(), js: [...new Set([...document.querySelectorAll('script[src]')].map((node) => new URL(node.src).pathname).filter((url) => url.startsWith('/_next/static/')))].sort() }));
        const bytes = (urls) => urls.reduce((size, url) => size + fs.statSync(path.join('.next', url.replace('/_next/', ''))).size, 0);
        report.viewports.push({ route, width, overflow: state.content - state.viewport, cssBytes: bytes(state.css), jsBytes: bytes(state.js) });
        if (captureRoutes.has(route) && screenshotWidths.has(width)) await page.screenshot({ path: path.join(out, `${route === '/' ? 'home' : route.slice(1).replaceAll('/', '-')}-${width}.png`), fullPage: true, animations: 'disabled' });
      }
    }
    const axe = require.resolve('axe-core/axe.min.js');
    report.axe = {};
    for (const route of keyRoutes) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(new URL(route, origin).href);
      await page.addScriptTag({ path: axe });
      report.axe[route] = await page.evaluate(async () => (await window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } })).violations.map(({ id, impact, nodes }) => ({ id, impact, nodes: nodes.map(({target}) => target) })));
    }
    await page.goto(origin.href);
    const menu = page.getByRole('button', { name: 'Open site menu' });
    report.interactions.mobileMenuPresent = await menu.count() === 1;
    if (after) {
      await page.getByRole('button', { name: 'Essential only' }).click();
      await page.getByRole('dialog', { name: 'Your privacy choices' }).waitFor({ state: 'hidden' });
      const skip = page.getByRole('link', { name: 'Skip to content' });
      for (let tab = 0; tab < 8 && !await skip.evaluate((el) => el === document.activeElement); tab++) await page.keyboard.press('Tab');
      assert.equal(await skip.evaluate((el) => el === document.activeElement), true);
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('main').evaluate((el) => el === document.activeElement), true);
      report.interactions.skipLink = true;
      await menu.focus();
      await page.keyboard.press('Enter');
      await page.getByRole('navigation', { name: 'Mobile site navigation' }).getByRole('link', { name: 'Services' }).waitFor();
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.querySelector('[aria-controls="mobile-site-links"]')?.getAttribute('aria-expanded') === 'false');
      assert.equal(await menu.evaluate((el) => el === document.activeElement), true);
      report.interactions.mobileKeyboard = true;
      await page.getByRole('searchbox', { name: 'Search social media services' }).fill('test');
      await page.getByRole('button', { name: 'Search services', exact: true }).click();
      await page.waitForURL('**/services?q=test');
      report.interactions.catalogueSearchNavigation = true;
    }
    await page.goto(new URL('/login', origin).href);
    const password = page.locator('input[name=password]');
    await page.locator('button[aria-label="Show password"]').click({ timeout: 5000 });
    assert.equal(await password.getAttribute('type'), 'text');
    await page.getByRole('button', { name: 'Hide password' }).click();
    assert.equal(await password.getAttribute('type'), 'password');
    report.interactions.passwordVisibility = true;
    if (after) {
      for (const [route, heading] of Object.entries(expectedAccountHeadings)) {
        await page.goto(new URL(route, origin).href);
        await page.getByRole('heading', { name: heading, exact: true }).waitFor();
        await page.getByLabel('Password', { exact: true }).waitFor();
      }
      report.interactions.authFormsRender = true;
      assert.equal(report.viewports.filter((view) => view.overflow > 1).length, 0, JSON.stringify(report.viewports.filter((view) => view.overflow > 1)));
      assert.equal(Object.values(report.axe).flat().length, 0, JSON.stringify(report.axe));
      assert.equal(report.errors.length, 0, JSON.stringify(report.errors));
    }
  } finally {
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(report, null, 2));
    await browser.close();
  }
}

check().then(() => console.log(JSON.stringify({ public: Object.keys(report.public).length, protected: Object.keys(report.anonymousGuards).length, viewports: report.viewports.length, interactions: report.interactions, errors: report.errors.length }))).catch((error) => { console.error(error); process.exitCode = 1; });
