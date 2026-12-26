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

/** Ana writes a draft, then a different account signs in on the same browser without Ana signing out. */
async function nextPerson(browser, allowed) {
  const server = createServer();
  server.put('predios', 'p1', { nome: 'Prédio Teste', morada: 'Rua Um', localidade: 'Lisboa', fracoes: 1, pisos: 1 });
  const page = await server.device(browser);
  await page.goto('/');
  await expect(page.locator('#home-n')).toHaveText('1 prédio, 0 proprietários');
  await page.goto('/#emails');
  await page.fill('#e-assunto', 'Dívida da Ana');
  await page.reload();
  await expect(page.locator('#conta')).toHaveText('A minha conta');
  await expect(page.locator('#e-assunto')).toHaveValue('Dívida da Ana'); // her own draft is still there
  await page.context().addInitScript(() => {
    const key = 'sb-teste-auth-token', session = JSON.parse(localStorage[key]);
    session.user = { ...session.user, id: '22222222-2222-2222-2222-222222222222', email: 'rui@teste.pt' };
    localStorage[key] = JSON.stringify(session);
  });
  if (!allowed) await page.context().route(url => url.pathname.endsWith('/tenho_acesso'), route =>
    route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: 'false' }));
  await page.reload();
  return page;
}

for (const allowed of [true, false]) {
  test(`someone else signing in on the same browser never sees the last draft (${allowed ? 'allowed' : 'not allowed'})`, async ({ browser }) => {
    const page = await nextPerson(browser, allowed);
    await expect(page.locator(allowed ? '#l-quem' : '#l-msg')).toContainText('rui@teste.pt');
    await page.goto('/#emails');
    await expect(page.locator('#e-assunto')).toHaveValue('');
    expect(await draft(page)).not.toContain('Ana');
    await page.context().close();
  });
}

test('a session from another site at the same address is ignored', async ({ page }) => {
  await page.goto('/#emails');
  await page.fill('#e-assunto', 'O meu rascunho');
  await page.evaluate(() => (localStorage['sb-outro-auth-token'] = '{}'));
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#v-emails')).toBeVisible();
  await expect(page.locator('#e-assunto')).toHaveValue('O meu rascunho');
});

test('a draft written while signed out does not end up in the account that signs in next', async ({ browser }) => {
  const page = await expired(browser, route => route.fulfill({
    status: 400, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json',
    body: '{"error_code":"refresh_token_not_found","code":"refresh_token_not_found","msg":"no"}',
  }));
  await expect(page.locator('#l-msg')).toContainText('A tua sessão terminou');
  await page.goto('/#emails');
  await page.fill('#e-assunto', 'Texto de outra pessoa');
  await page.context().addInitScript(() => {
    const key = 'sb-teste-auth-token', session = JSON.parse(localStorage[key]);
    localStorage[key] = JSON.stringify({ ...session, expires_at: 1798113600 });
  });
  await page.reload();
  await expect(page.locator('#conta')).toHaveText('A minha conta');
  await expect(page.locator('#e-assunto')).toHaveValue('');
  await page.context().close();
});
