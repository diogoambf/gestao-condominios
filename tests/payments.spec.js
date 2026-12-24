const base = require('@playwright/test');
const { test, expect, open, newOwner, addOwner, setFee, expectBalance, download, pdfText, setLanguage } = require('./helpers');
const { createServer } = require('./server');

const row = (page, name) => page.locator('#pg-l li, #dv-l li', { hasText: name });
const box = (page, name) => row(page, name).locator('input[type=checkbox]');

test.describe('ticking who paid', () => {
  test.beforeEach(async ({ page }) => {
    await newOwner(page);
    await setFee(page, '50,00', '2026-10');
    await expectBalance(page, 'Em dívida', '150,00 €');
    await page.click('#iback');
    await addOwner(page, { name: 'Rui Teste', email: 'rui@teste.pt', unit: 'B' });
    await page.locator('#trows .name', { hasText: 'Rui Teste' }).click();
    await setFee(page, '30,00', '2026-12');
    await expectBalance(page, 'Em dívida', '30,00 €');
    await page.click('#iback');
    await page.click('#b-pg');
  });

  test('several payments are saved at once, and can be undone together', async ({ page }) => {
    await expect(page.locator('#pg-t')).toHaveText('Quem pagou em dezembro?');
    await expect(page.locator('#pg-go')).toBeDisabled();
    await box(page, 'Ana Teste').check();
    await box(page, 'Rui Teste').check();
    await expect(page.locator('#pg-s')).toHaveText('2 marcados, 80,00 €');
    // Ana paid more than one month.
    await row(page, 'Ana Teste').locator('input.v').fill('120');
    await expect(page.locator('#pg-s')).toHaveText('2 marcados, 150,00 €');
    await page.click('#pg-go');
    await expect(page.locator('#tt')).toHaveText('2 pagamentos registados.');
    await expect(row(page, 'Ana Teste')).toContainText('Já registado');
    await expect(row(page, 'Ana Teste')).toContainText('Deve 30,00 €');
    await expect(row(page, 'Rui Teste')).not.toContainText('Deve');
    await expect(page.locator('#pg-l input')).toHaveCount(0);
    await page.click('#undo');
    await expect(page.locator('#pg-l input[type=checkbox]')).toHaveCount(2);
    await expect(row(page, 'Ana Teste')).toContainText('Deve 150,00 €');
  });

  test('the date decides the month, and future dates are refused', async ({ page }) => {
    await box(page, 'Rui Teste').check();
    await page.fill('#pg-d', '2026-12-24');
    await page.click('#pg-go');
    await expect(page.locator('#pg-m')).toContainText('não pode ser no futuro');
    await page.fill('#pg-d', '2026-11-30');
    await page.locator('#pg-d').blur();
    await expect(page.locator('#pg-t')).toHaveText('Quem pagou em novembro?');
    await expect(box(page, 'Rui Teste')).toBeChecked();
    await page.click('#pg-go');
    await expect(row(page, 'Rui Teste')).toContainText('Já registado');
    // In December he can still be ticked.
    await page.fill('#pg-d', '2026-12-23');
    await page.locator('#pg-d').blur();
    await expect(box(page, 'Rui Teste')).toBeVisible();
  });

  test('changing the date never leads to recording someone twice', async ({ page }) => {
    await box(page, 'Rui Teste').check();
    await page.fill('#pg-d', '2026-11-20');
    await page.locator('#pg-d').blur();
    await page.click('#pg-go');
    await expect(row(page, 'Rui Teste')).toContainText('Já registado');
    await page.fill('#pg-d', '2026-12-23');
    await page.locator('#pg-d').blur();
    await box(page, 'Rui Teste').check();
    await box(page, 'Ana Teste').check();
    await page.fill('#pg-d', '2026-11-21');
    await page.locator('#pg-d').blur();
    await expect(page.locator('#pg-m')).toContainText('foram desmarcados: Rui Teste.');
    await expect(row(page, 'Rui Teste')).toContainText('Já registado');
    await expect(page.locator('#pg-s')).toHaveText('1 marcado, 50,00 €');
  });

  test('an amount that makes no sense is not saved', async ({ page }) => {
    await box(page, 'Ana Teste').check();
    await row(page, 'Ana Teste').locator('input.v').fill('abc');
    await page.click('#pg-go');
    await expect(page.locator('#pg-m')).toContainText('Indica quanto pagou Ana Teste');
    await expect(row(page, 'Ana Teste')).toContainText('Deve 150,00 €');
  });

  test('ticks belong to one building only', async ({ page }) => {
    await box(page, 'Ana Teste').check();
    await page.selectOption('#pg-p', { label: 'Edifício Aurora' });
    await expect(page.locator('#pg-s')).toHaveText('Ninguém marcado');
    await page.selectOption('#pg-p', { label: 'Prédio Teste' });
    await expect(box(page, 'Ana Teste')).not.toBeChecked();
  });

  test('a payment recorded here has a proper receipt', async ({ page }) => {
    await box(page, 'Rui Teste').check();
    await page.click('#pg-go');
    await expect(row(page, 'Rui Teste')).toContainText('Já registado');
    await page.click('#pg-b');
    await page.locator('#trows .name', { hasText: 'Rui Teste' }).click();
    const text = await pdfText((await download(page, () => page.click('#b-rec'))).data);
    expect(text).toContain('Quota de dezembro de 2026 30,00 €');
    expect(text).not.toContain('undefined');
  });
});

test('one payment can be recorded straight from the list of who owes', async ({ page }) => {
  await open(page, 'p-demo-1');
  await page.click('#b-owed');
  await expect(page.locator('#dv-s')).toContainText('4 proprietários, 314,84 €');
  await expect(page.locator('#dv-l li').first()).toContainText('Rita Barros Gomes');
  await row(page, 'Rita Barros Gomes').locator('button', { hasText: 'Pagou' }).click();
  await expect(page.locator('#dv-v')).toHaveValue('200,72');
  await page.fill('#dv-v', '100');
  await page.click('#dv-l .main');
  await expect(row(page, 'Rita Barros Gomes')).toContainText('100,72 €');
  await page.click('#undo');
  await expect(row(page, 'Rita Barros Gomes')).toContainText('200,72 €');

  // Paying everything takes the person off the list.
  await row(page, 'Rita Barros Gomes').locator('button', { hasText: 'Pagou' }).click();
  await page.click('#dv-l .main');
  await expect(row(page, 'Rita Barros Gomes')).toHaveCount(0);
  await expect(page.locator('#dv-s')).toContainText('3 proprietários, 114,12 €');
  await page.selectOption('#dv-p', '');
  await expect(page.locator('#dv-s')).toContainText('20 proprietários');
});

test('changing language keeps what is half done', async ({ page }) => {
  await open(page, 'dividas-demo-1');
  await page.locator('#dv-l [data-pay]').first().click();
  await page.fill('#dv-v', '12,50');
  await setLanguage(page, 'en');
  await expect(page.locator('#dv-l form')).toContainText('How much was paid?');
  await expect(page.locator('#dv-l .main')).toHaveText('Save payment');
});

base.test('when saving stops halfway, nothing is lost or recorded twice', async ({ browser }) => {
  const server = createServer();
  server.put('predios', 'p1', { nome: 'Prédio Teste', morada: 'Rua Um', localidade: 'Lisboa', fracoes: 2, pisos: 1 });
  for (const [id, nome, fracao] of [['t1', 'Ana Teste', 'A'], ['t2', 'Rui Teste', 'B']]) {
    server.put('proprietarios', id, { predioId: 'p1', nome, fracoes: [{ fracao }] });
    server.put('pagamentos', id, { dia: 8, planos: [{ desde: '2026-12', valor: 5000, dia: 8 }], movimentos: [] });
  }
  const page = await server.device(browser);
  let refuse = true;
  await page.context().route(url => url.hostname === 'teste.supabase.co', route => {
    const r = route.request();
    return refuse && r.method() === 'PATCH' && r.url().includes('eq.t2')
      ? route.fulfill({ status: 403, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"code":"42501"}' })
      : server.handle(route);
  });
  await page.goto('/#pagamentos-p1');
  await box(page, 'Ana Teste').check();
  await box(page, 'Rui Teste').check();
  await page.click('#pg-go');
  await expect(page.locator('#pg-m')).toContainText('Ficaram guardados 1 de 2. Rui Teste');
  await expect(row(page, 'Ana Teste')).toContainText('Já registado');
  await expect(box(page, 'Rui Teste')).toBeChecked();
  refuse = false;
  await page.click('#pg-go');
  await expect(row(page, 'Rui Teste')).toContainText('Já registado');
  for (const id of ['t1', 't2']) expect(server.data('pagamentos', id).movimentos.map(m => m.valor)).toEqual([5000]);
  await page.context().close();
});
