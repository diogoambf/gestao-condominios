const { test, expect } = require('@playwright/test');
const { createServer } = require('./server');

/** A signed-in device whose session ran out while the page was closed. `renew` answers the request for a new one. */
async function expired(browser, renew) {
  const server = createServer();
  server.put('predios', 'p1', { nome: 'Prédio Teste', morada: 'Rua Um', localidade: 'Lisboa', fracoes: 1, pisos: 1 });
  const page = await server.device(browser);
  await page.goto('/');
  await expect(page.locator('#home-n')).toHaveText('1 prédio, 0 proprietários');
  await page.goto('/#emails');
  await page.fill('#e-assunto', 'Dívida da Ana');
  await page.context().addInitScript(() => {
    const key = 'sb-teste-auth-token';
    localStorage[key] = JSON.stringify({ ...JSON.parse(localStorage[key]), expires_at: 1 });
  });
  await page.context().route(url => url.pathname.endsWith('/token'), renew);
  await page.reload();
  return page;
}
const draft = page => page.evaluate(() => localStorage['condominios.rascunho'] || '');

test('when a session ends, the draft goes with it and the person is told', async ({ browser }) => {
  const page = await expired(browser, route => route.fulfill({
    status: 400, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json',
    body: '{"error_code":"refresh_token_not_found","code":"refresh_token_not_found","msg":"no"}',
  }));
  await expect(page.locator('#l-msg')).toContainText('A tua sessão terminou');
  await expect(page.locator('#v-entrar')).toBeVisible();
  expect(await draft(page)).not.toContain('Ana');
  await page.goto('/#emails');
  await expect(page.locator('#e-assunto')).toHaveValue('');
  await page.context().close();
});

test('without internet, sample data is never shown in place of the person’s own', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await expired(browser, route => route.abort());
  await expect(page.locator('#fail')).toContainText('Não foi possível ligar ao servidor', { timeout: 90_000 });
  await expect(page.locator('#rows tr')).toHaveCount(0);
  expect(await draft(page)).toContain('Ana');
  await page.context().close();
});
