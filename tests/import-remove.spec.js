const fs = require('fs');
const ExcelJS = require('../vendor/exceljs.min.js');
const { test, expect, open } = require('./helpers');
const { createServer } = require('./server');

/** A file for Edifício Aurora, made from the site's own template. Rows: unit, name, floor, side, share, tax number. */
async function importFile(page, rows, units) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(fs.readFileSync('exemplos/modelo-importacao.xlsx'));
  const sheet = book.getWorksheet('Prédio 1');
  sheet.getCell('B1').value = 'Edifício Aurora';
  if (units) sheet.getCell('B5').value = units;
  rows.forEach((row, r) => row.forEach((v, c) => (sheet.getCell(15 + r, c + 1).value = v)));
  await page.goto('/#importar');
  await page.setInputFiles('#file', { name: 'a.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(await book.xlsx.writeBuffer()) });
  await page.click('#go');
  await expect(page.locator('#tt')).toContainText('Importação concluída');
  await page.goto('/#p-demo-1');
  await expect(page.locator('#v-predio')).toBeVisible();
}
const GENERIC = '999999990';
const list = page => page.locator('#trows .door').evaluateAll(doors =>
  doors.map(d => d.querySelector('.name').textContent + ' ' + d.lastElementChild.textContent));

test('importing never mixes up owners who share the generic tax number', async ({ page }) => {
  await open(page, 'p-demo-1');
  const before = await list(page);
  expect(before).toHaveLength(10);
  await importFile(page, [
    ['C', 'Diana Valente Duarte', '1.º', 'Esquerdo', 91, GENERIC],
    ['B', 'Rita Barros Gomes', 'R/C', 'Direito', 101, GENERIC],
  ]);
  expect(await list(page)).toEqual(before);
  await importFile(page, [['Z', 'Pessoa Nova', '5.º', '', 0, GENERIC]]);
  expect(await list(page)).toHaveLength(11);
  expect((await list(page)).filter(line => !line.startsWith('Pessoa Nova'))).toEqual(before);
});

test('a real tax number still finds the owner, and is not replaced by the generic one', async ({ page }) => {
  await open(page, 'i-demo-1-2');
  await page.click('#iedit');
  await page.fill('#t_nif', '123456789');
  await page.click('#tsave');
  await expect(page.locator('#ifacts')).toContainText('123456789');
  await importFile(page, [['B', 'Rita Gomes', 'R/C', 'Direito', 101, '123456789']]);
  expect(await list(page)).toHaveLength(10);
  await importFile(page, [['B', 'Rita Gomes', 'R/C', 'Direito', 101, GENERIC]]);
  expect(await list(page)).toHaveLength(10);
  await page.goto('/#i-demo-1-2');
  await expect(page.locator('#in')).toHaveText('Rita Gomes');
  await expect(page.locator('#ifacts')).toContainText('123456789');
});

test('importing without the number of units keeps the saved number', async ({ page }) => {
  await open(page, 'p-demo-1');
  const units = page.locator('#facts div').first();
  await importFile(page, [['B', 'Rita Barros Gomes', 'R/C', 'Direito', 101, GENERIC]]);
  await expect(units).toHaveText('Frações10');
  await importFile(page, [['B', 'Rita Barros Gomes', 'R/C', 'Direito', 101, GENERIC]], 12);
  await expect(units).toHaveText('Frações12');
});

test.describe('removing when the server refuses halfway', () => {
  let server, page;
  test.beforeEach(async ({ browser }) => {
    server = createServer();
    server.put('predios', 'p1', { nome: 'Prédio Teste', morada: 'Rua Um', localidade: 'Lisboa', fracoes: 1, pisos: 1 });
    server.put('proprietarios', 't1', { predioId: 'p1', nome: 'Ana Teste', fracoes: [{ fracao: 'A' }] });
    server.put('pagamentos', 't1', { dia: 8, planos: [], movimentos: [{ id: 'm', tipo: 'pagamento', data: '2026-12-01', valor: 5000 }] });
    page = await server.device(browser);
  });
  test.afterEach(() => page.context().close());
  const refuse = collection =>
    page.context().route(url => url.hostname === 'teste.supabase.co', route =>
      route.request().method() === 'DELETE' && route.request().url().includes('eq.' + collection)
        ? route.fulfill({ status: 403, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"code":"42501","message":"no"}' })
        : server.handle(route));
  const everything = () => ['predios/p1', 'proprietarios/t1', 'pagamentos/t1'].filter(k => server.rows.has(k));

  test('an owner that could not be removed keeps their payments', async () => {
    await refuse('proprietarios');
    await page.goto('/#i-t1');
    await page.click('#iedit');
    await page.click('#tdel');
    await page.click('#c-ok');
    await expect(page.locator('#tmsg')).toContainText('Não foi possível remover');
    expect(everything()).toHaveLength(3);
  });

  for (const collection of ['predios', 'proprietarios', 'pagamentos']) {
    test(`a building removal that fails at ${collection} leaves everything as it was`, async () => {
      await refuse(collection);
      await page.goto('/#p-p1');
      await page.click('#edit');
      await page.click('#del');
      await page.click('#c-ok');
      await expect(page.locator('#msg')).toContainText('Não foi possível remover');
      expect(everything()).toHaveLength(3);
      await expect(page.locator('#sum')).toHaveText('1 prédio, 1 proprietário');
    });
  }
});
