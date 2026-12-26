const { test, expect, open, newOwner, setFee, pay, expectBalance } = require('./helpers');

test('the menu has four places, and settings are one click away', async ({ page }) => {
  await open(page);
  await expect(page.locator('nav a')).toHaveText(['Início', 'Prédios', 'Emails', 'Ajuda']);
  await page.click('#defs');
  await expect(page.locator('#v-definicoes h1')).toHaveText('Definições');
  await page.click('#l-en');
  await expect(page.locator('#v-definicoes h1')).toHaveText('Settings');
  await page.click('#mode');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  // Old links to Documentos still work.
  await page.goto('/#documentos');
  await expect(page.locator('#bk-get')).toBeVisible();
});

test('importing is reached from the buildings, with the template on the same page', async ({ page }) => {
  await open(page, 'predios');
  await page.click('#v-lista a:has-text("Importar de um Excel")');
  await expect(page.locator('#v-importar')).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('[data-doc]')]);
  expect(file.suggestedFilename()).toBe('modelo-importacao.xlsx');
});

test('the email is asked for in Emails only while it is missing', async ({ page }) => {
  await open(page, 'emails');
  await page.fill('#e-meu', 'mau');
  await page.locator('#e-assunto').focus();
  await expect(page.locator('#e-msg')).toContainText('não é válido');
  await page.fill('#e-meu', 'eu@teste.pt');
  await page.locator('#e-assunto').focus();
  await page.goto('/#predios');
  await page.goto('/#emails');
  await expect(page.locator('#e-meu')).toBeHidden();
  await page.goto('/#definicoes');
  await expect(page.locator('#e-meu')).toHaveValue('eu@teste.pt');
  // Mistakes are shown where the person is.
  await page.fill('#e-meu', 'mau');
  await page.locator('#e-ass').focus();
  await expect(page.locator('#s-msg')).toContainText('não é válido');
  await page.fill('#e-meu', 'novo@teste.pt');
  await page.press('#e-meu', 'Enter');
  await expect(page.locator('#s-msg')).toHaveText('Guardado.');
});

test('adding an owner asks only for the essentials', async ({ page }) => {
  await open(page, 'p-demo-1');
  await page.click('#tadd');
  await expect(page.locator('#t_nif')).toBeHidden();
  await page.fill('#t_nome', 'Pessoa Nova');
  await page.fill('#tf0a', 'Z');
  await page.click('#tmore summary');
  await page.fill('#t_nif', '123');
  await page.click('#tmore summary');
  // A mistake in a closed part opens it.
  await page.click('#tsave');
  await expect(page.locator('#tmsg')).toContainText('NIF');
  await expect(page.locator('#t_nif')).toBeVisible();
});

test('an outdated reminder cannot be copied either', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await newOwner(page);
  await setFee(page, '50,00', '2026-10');
  await expectBalance(page, 'Em dívida', '150,00 €');
  const owner = page.url();
  await page.click('#b-mail');
  await expect(page.locator('#e-corpo')).toHaveValue(/150,00/);
  await page.evaluate(url => (location.href = url), owner);
  await pay(page, '80,00');
  await expectBalance(page, 'Em dívida', '70,00 €');
  await page.goto('/#emails');
  await page.click('#e-copiar');
  await expect(page.locator('#e-msg')).toContainText('A dívida mudou');
  await page.click('#e-copiar');
  await expect(page.locator('#tt')).toHaveText('Texto copiado.');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('70,00');
  expect(text).not.toContain('150,00');
});
