const base = require('@playwright/test');
const { test, expect, open, newOwner, setFee } = require('./helpers');
const { createServer } = require('./server');

const card = (page, text) => page.locator('.todo', { hasText: text });

test('the home page lists what needs doing, and each button leads to the right place', async ({ page }) => {
  await open(page);
  await expect(page.locator('#hi-s')).toHaveText('Há 3 coisas a tratar.');
  await expect(card(page, '21 proprietários em atraso')).toContainText('1807,12 €. O mais antigo é há 106 dias.');
  await card(page, 'em atraso').locator('.go').click();
  await expect(page.locator('#dv-s')).toContainText('21 proprietários, 1807,12 €');
  await page.goBack();
  await expect(card(page, 'Quotas de dezembro')).toContainText('32 de 53 já estão pagas. Venceram a 8 de dezembro.');
  await card(page, 'Quotas de dezembro').locator('.go').click();
  await expect(page.locator('#pg-t')).toHaveText('Quem pagou em dezembro?');
  await page.goBack();
  await card(page, 'Mandato a terminar').locator('.go').click();
  await expect(page.locator('#e-para option:checked')).toHaveText('Edifício Aurora (9)');
  await expect(page.locator('#e-assunto')).toHaveValue(/Convocatória.*Edifício Aurora/);
  await page.goto('/#inicio');
  await page.locator('#h-cards a', { hasText: 'Torre do Pinhal' }).click();
  await expect(page.locator('#pn')).toHaveText('Torre do Pinhal');
});

test('shares that do not add up are pointed out', async ({ page }) => {
  await newOwner(page);
  await setFee(page, '50,00', '2027-01');
  await page.goto('/#inicio');
  await expect(card(page, 'Permilagem por acertar')).toContainText('Prédio Teste');
});

for (const [hour, greeting] of [['07', 'Bom dia'], ['15', 'Boa tarde'], ['21', 'Boa noite']]) {
  test(`at ${hour}:00 it says ${greeting}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(`2026-12-23T${hour}:00:00Z`));
    await open(page);
    await expect(page.locator('#hi')).toHaveText(greeting);
  });
}

base.test('with no buildings it says how to start, and with nothing owed it says so', async ({ browser }) => {
  const server = createServer();
  const page = await server.device(browser);
  await page.goto('/');
  await expect(page.locator('#resumo')).toContainText('Começa por aqui');
  await expect(page.locator('#hb')).toBeHidden();
  await page.locator('.go', { hasText: 'Importar de um Excel' }).click();
  await expect(page.locator('#v-importar')).toBeVisible();

  server.put('predios', 'p1', { nome: 'Prédio Teste', morada: 'Rua Um', localidade: 'Lisboa', fracoes: 1, pisos: 1 });
  await page.goto('/');
  await page.reload();
  await expect(page.locator('#resumo')).toContainText('Está tudo em dia');
  await page.context().close();
});
