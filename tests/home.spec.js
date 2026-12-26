const base = require('@playwright/test');
const { test, expect, open, newOwner, setLanguage } = require('./helpers');
const { createServer } = require('./server');

test('the home page has three buttons, and each leads to the right place', async ({ page }) => {
  await open(page);
  await expect(page.locator('#v-inicio h1')).toHaveText('O que queres fazer?');
  await expect(page.locator('#tiles a')).toHaveText(['Registar pagamentos', 'Ver quem deve', 'Abrir um prédio']);
  await expect(page.locator('#start')).toBeHidden();
  await page.click('#tiles a:has-text("Registar pagamentos")');
  await expect(page.locator('#pg-t')).toHaveText('Quem pagou em dezembro?');
  await page.goBack();
  await page.click('#tiles a:has-text("Ver quem deve")');
  await expect(page.locator('#dv-s')).toContainText('21 proprietários, 1807,12 €');
  await page.goBack();
  await page.click('#tiles a:has-text("Abrir um prédio")');
  await page.locator('#rows .name', { hasText: 'Torre do Pinhal' }).click();
  await expect(page.locator('#pn')).toHaveText('Torre do Pinhal');
});

test('the home page is translated', async ({ page }) => {
  await open(page);
  await setLanguage(page, 'en');
  await page.goto('/#inicio');
  await expect(page.locator('#v-inicio h1')).toHaveText('What would you like to do?');
  await expect(page.locator('#tiles a')).toHaveText(['Record payments', 'See who owes', 'Open a building']);
});

test('a term about to end is pointed out on the building, with the notice one click away', async ({ page }) => {
  await open(page, 'p-demo-1');
  await expect(page.locator('#b-fim')).toContainText('Mandato a terminar');
  await expect(page.locator('#b-fim')).toContainText('A 28 de fevereiro de 2027. Convém marcar a assembleia.');
  await page.click('#b-fim .go');
  await expect(page.locator('#e-para option:checked')).toHaveText('Edifício Aurora (9)');
  await expect(page.locator('#e-assunto')).toHaveValue(/Convocatória.*Edifício Aurora/);
  await page.goto('/#p-demo-3');
  await expect(page.locator('#pn')).toHaveText('Torre do Pinhal');
  await expect(page.locator('#b-fim')).toBeHidden();
});

test('a term that has already ended is pointed out too', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-03-10T12:00:00Z'));
  await open(page, 'p-demo-1');
  await expect(page.locator('#b-fim')).toContainText('Mandato terminado');
  await expect(page.locator('#b-fim')).toContainText('Desde 28 de fevereiro de 2027.');
});

test('shares that do not add up are pointed out on the building', async ({ page }) => {
  await newOwner(page);
  await page.click('#iback');
  await expect(page.locator('#pn')).toHaveText('Prédio Teste');
  await expect(page.locator('#omsg')).toContainText('para a permilagem chegar a 1000');
});

base.test('with no buildings it says how to start, and then shows the three buttons', async ({ browser }) => {
  const server = createServer();
  const page = await server.device(browser);
  await page.goto('/');
  await expect(page.locator('#start')).toContainText('Começa por aqui');
  await expect(page.locator('#tiles')).toBeHidden();
  await page.locator('.go', { hasText: 'Importar de um Excel' }).click();
  await expect(page.locator('#v-importar')).toBeVisible();

  server.put('predios', 'p1', { nome: 'Prédio Teste', morada: 'Rua Um', localidade: 'Lisboa', fracoes: 1, pisos: 1 });
  await page.goto('/');
  await page.reload();
  await expect(page.locator('#tiles')).toBeVisible();
  await expect(page.locator('#start')).toBeHidden();
  await page.click('#tiles a:has-text("Ver quem deve")');
  await expect(page.locator('#dv-s')).toHaveText('Está tudo em dia');
  await page.context().close();
});

test('while payments have not loaded, nobody is told that everything is paid', async ({ page }) => {
  // Same page, but the payments never arrive. The security policy is off because the script is changed here.
  const html = require('fs').readFileSync('index.html', 'utf8')
    .replace("db.collection('pagamentos').onSnapshot(", "(()=>{})(").replace("'Content-Security-Policy'", "'X-Off'");
  await page.route(url => url.pathname === '/', route => route.fulfill({ body: html, contentType: 'text/html' }));
  await open(page);
  await page.click('#tiles a:has-text("Ver quem deve")');
  await expect(page.locator('#dv-s')).toHaveText('Os pagamentos ainda não carregaram. Tenta de novo daqui a pouco.');
});
