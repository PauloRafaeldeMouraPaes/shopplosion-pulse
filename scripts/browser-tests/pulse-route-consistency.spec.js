const { test, expect } = require('@playwright/test');

const routes = [
  ['/index.html?v=20260921.15#overview', 'universo'],
  ['/base.html?v=20260921.15#documents', 'base'],
  ['/ask.html?v=20260921.15', 'investigacao'],
  ['/app.html?v=20260921.15#analyses', 'analises'],
  ['/intelligence.html?v=20260921.15', 'hoje']
];

test.describe('Pulse canonical route shell', () => {
  for (const [url, active] of routes) {
    test(`canonical shell: ${active}`, async ({ page }) => {
      await page.goto(url, { waitUntil: 'commit' });
      await page.locator('.pv4-rail').waitFor({ state: 'visible', timeout: 10000 });
      await expect(page.locator('.pv4-rail')).toHaveCount(1);
      await expect(page.locator('.pv4-top')).toHaveCount(1);
      await expect(page.locator('.pv4-scope-toggle')).toHaveCount(0);
      await expect(page.locator('.pv4-scope select')).toHaveCount(1);
      await expect(page.locator('.pv4-command-menu')).toHaveCount(1);
      await expect(page.locator('.pv4-app')).toHaveCount(1);
      await expect(page.locator('.pv4-rail nav a')).toHaveCount(5);
      await expect(page.locator('.pv4-rail nav a[aria-current="page"]')).toHaveCount(1);
      await expect(page.locator(`.pv4-rail nav a[data-nav="${active}"]`)).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('.pulse-rail, .pulse-mainbar, .legacy-shell, .legacy-workspace')).toHaveCount(0);
      const geometry = await page.evaluate(() => {
        const rail = document.querySelector('.pv4-rail');
        const app = document.querySelector('.pv4-app');
        const top = document.querySelector('.pv4-top');
        const rr = rail.getBoundingClientRect();
        const ar = app.getBoundingClientRect();
        const tr = top.getBoundingClientRect();
        return {
          railRight: rr.right,
          appLeft: ar.left,
          appContentLeft: ar.left + parseFloat(getComputedStyle(app).paddingLeft || '0'),
          appWidth: ar.width,
          viewportWidth: innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          topLeft: tr.left
        };
      });
      expect(geometry.appWidth).toBeGreaterThan(0);
      if (geometry.viewportWidth > 640) {
        expect(geometry.appContentLeft).toBeGreaterThanOrEqual(geometry.railRight - 1);
      } else {
        expect(geometry.appLeft).toBeGreaterThanOrEqual(-1);
      }
      expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.viewportWidth + 2);
      const bodyText = await page.locator('body').innerText();
      expect(bodyText).not.toContain('const path=location.pathname');
      expect(bodyText).not.toContain('(()=>{if(window.__PULSE_WORKSPACE_V5__)');
      expect(bodyText).not.toContain('Adicionar observação');
      expect(bodyText).not.toContain('pulse-history-period');
    });
  }

  test('scope selection stays on the current route', async ({ page }) => {
    for (const [url] of routes) {
      await page.goto(url, { waitUntil: 'commit' });
      await page.locator('.pv4-rail').waitFor({ state: 'visible', timeout: 10000 });
      const before = await page.evaluate(() => location.pathname + location.search + location.hash);
      const select = page.locator('.pv4-scope select');
      await select.selectOption('industry');
      await expect(select).toHaveValue('industry');
      await expect(page.locator('#pv3-scope-name')).toHaveText('Minha indústria');
      await expect.poll(() => page.evaluate(() => location.pathname + location.search + location.hash)).toBe(before);
      await select.selectOption('both');
      await expect(select).toHaveValue('both');
      await expect(page.locator('#pv3-scope-name')).toHaveText('Ambos');
      await expect.poll(() => page.evaluate(() => location.pathname + location.search + location.hash)).toBe(before);
    }
  });

  test('mobile keeps all five destinations', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/index.html?v=20260921.15#overview', { waitUntil: 'commit' });
    await page.locator('.pv4-rail').waitFor({ state: 'visible', timeout: 10000 });
    const links = page.locator('.pv4-rail nav a');
    await expect(links).toHaveCount(5);
    for (const label of ['Hoje', 'Universo', 'Base', 'Investigação', 'Análises']) {
      await expect(links.filter({ hasText: label })).toHaveCount(1);
    }
    await expect(page.locator('.pv4-mobile-scope select')).toHaveCount(1);
  });

  test('Universe has real evidence and Inspector contract', async ({ page }) => {
    await page.goto('/index.html?v=20260921.15#overview', { waitUntil: 'commit' });
    await page.locator('#pv3-signals .pv4-evidence').first().waitFor({ state: 'visible', timeout: 10000 });
    const total = await page.evaluate(() => Array.isArray(window.PULSE_EVIDENCE) ? window.PULSE_EVIDENCE.length : 0);
    expect(total).toBeGreaterThan(0);
    const metrics = await page.evaluate(() => {
      const ev = Array.isArray(window.PULSE_EVIDENCE) ? window.PULSE_EVIDENCE : [];
      const categories = new Set(ev.map(e => String(e.categoria || '').trim().toLocaleLowerCase('pt-BR')).filter(Boolean)).size;
      const high = ev.filter(e => window.PULSE_EVIDENCE_MODEL?.assess && window.PULSE_EVIDENCE_MODEL.assess(e).natureza !== '[A DEFINIR]').length;
      return { count: ev.length, categories, high };
    });
    expect(metrics.count).toBeGreaterThan(0);
    expect(metrics.categories).toBeGreaterThan(0);
    expect(metrics.high).toBeGreaterThan(0);
    await expect(page.locator('.pv4-at-a-glance')).toContainText(String(metrics.count));
    await expect(page.locator('.pv4-at-a-glance')).toContainText(String(metrics.categories));
    await expect(page.locator('.pv4-at-a-glance')).toContainText(String(metrics.high));
    await expect(page.locator('#pv3-signals .pv4-evidence')).toHaveCount(total);
    await page.locator('#pv3-signals .pv4-evidence').first().click();
    await expect(page.locator('.pv4-inspector.open')).toBeVisible();
    await expect(page.locator('.pv4-inspector')).toContainText('FATO');
    await expect(page.locator('.pv4-inspector')).toContainText('ORIGEM');
    await expect(page.locator('.pv4-inspector')).toContainText('HIPÓTESE');
  });

  test('Universo counts and lists the whole public evidence base', async ({ page }) => {
    await page.goto('/sources.html', { waitUntil: 'networkidle' });
    const total = await page.evaluate(() => (window.PULSE_EVIDENCE || []).length);
    expect(total).toBeGreaterThan(0);
    await expect(page.locator('.pv4-at-a-glance b').first()).toHaveText(String(total));
    await expect(page.locator('#pv3-signals .pv4-evidence')).toHaveCount(total);
  });

  test('Inspector reuses one panel across open and close cycles', async ({ page }) => {
    await page.goto('/index.html#overview', { waitUntil: 'commit' });
    const cards = page.locator('#pv3-signals .pv4-evidence');
    await cards.first().waitFor({ state: 'visible', timeout: 10000 });
    for (let i = 0; i < 3; i++) {
      await cards.nth(i).locator('.pv4-inspect').click();
      await expect(page.locator('#pv3-inspector')).toHaveClass(/open/);
      await page.locator('#pv3-inspector .pv4-inspector-head button').click();
      await expect(page.locator('#pv3-inspector')).not.toHaveClass(/open/);
    }
    await expect(page.locator('.pv4-inspector')).toHaveCount(1);
  });

  test('rail navigation uses a single smooth route transition', async ({ page }) => {
    await page.goto('/index.html?v=20260921.15#overview', { waitUntil: 'commit' });
    await page.locator('.pv4-rail').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('[data-nav="base"]').click();
    await expect(page.locator('html.pv3-leaving')).toHaveCount(1);
    await page.waitForURL(/base\.html/);
    await page.locator('.pv4-rail').waitFor({ state: 'visible', timeout: 10000 });
    await expect(page.locator('.pv4-rail nav a[aria-current="page"]')).toHaveAttribute('data-nav', 'base');
  });
});


// Keep the visual finish contract in the existing browser-smoke entry point.
// The workflow stays unchanged while this dedicated spec is executed with the shell regression.
require('./pulse-acabamento-contract.spec.js');
