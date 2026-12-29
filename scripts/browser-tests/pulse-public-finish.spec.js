const { test, expect } = require('@playwright/test');

/* What a buyer sees without an account must look finished (owner, 2026-12-29; evaluator agents of the same day):
   no placeholder in the evidence sheet, no signed-in wording for a visitor, no unstyled link, and the age of the
   strongest evidence of each shopper question visible on Hoje. The Supabase SDK is aborted: the visitor has no session. */
test.beforeEach(async ({ page }) => { await page.route(/supabase-js@/, (route) => route.abort('failed')); });

test('evidence sheet shows no placeholder or raw empty value', async ({ page }) => {
  await page.goto('/index.html#universo', { waitUntil: 'load' });
  const cards = page.locator('#pv3-signals .pv4-evidence');
  await expect(cards.first()).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await cards.nth(i).locator('.pv4-inspect').click();
    const sheet = page.locator('#pv3-inspector');
    await expect(sheet).toHaveClass(/open/);
    const text = await sheet.innerText();
    expect(text).not.toMatch(/\[A DEFINIR\]|undefined|\bnull\b|Não registrado|INSPECTOR/);
    await sheet.locator('.pv4-inspector-head button').click();
  }
});

for (const path of ['/index.html', '/ask.html']) {
  test(`${path}: a visitor is not told a workspace or session is active`, async ({ page }) => {
    await page.goto(path, { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const text = await page.locator('body').innerText();
    expect(text).not.toMatch(/Workspace ativo|Sessão não encontrada/);
    await expect(page.locator('.pv4-rail-foot')).toContainText('Modo público');
  });
}

test('no link inside the page keeps the browser default blue', async ({ page }) => {
  await page.goto('/index.html', { waitUntil: 'load' });
  const raw = await page.evaluate(() => [...document.querySelectorAll('main a, .pv4-shell a, body a')].filter((a) => a.offsetParent && getComputedStyle(a).color === 'rgb(0, 0, 238)').map((a) => a.textContent.trim()).slice(0, 5));
  expect(raw).toEqual([]);
});

test('Hoje shows how old the strongest evidence of each shopper question is', async ({ page }) => {
  await page.goto('/index.html', { waitUntil: 'load' });
  const cells = page.locator('[data-shopper-map] .pv4-shopper-cell:not(.empty)');
  await expect(cells.first()).toBeVisible();
  const n = await cells.count();
  for (let i = 0; i < n; i++) await expect(cells.nth(i).locator('.pv4-shopper-age')).toHaveText(/^(deste mês|há \d+ (mês|meses)|há \d+ anos?( e \d+ (mês|meses))?|dado de 20\d\d(, há \d+ anos?( e \d+ (mês|meses))?)?|período não informado)$/);
});
