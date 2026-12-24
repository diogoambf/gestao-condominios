const fs = require('fs');
const ExcelJS = require('../vendor/exceljs.min.js');
const { test, expect, open, newOwner, setFee, pay, download, pdfText } = require('./helpers');

const TEMPLATE = 'exemplos/modelo-importacao.xlsx';

async function readExcel(data) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(data);
  return book;
}

/** Fills in the site's own template, as an administrator would. */
async function filledTemplate() {
  const book = await readExcel(fs.readFileSync(TEMPLATE));
  const sheet = book.getWorksheet('Prédio 1');
  ['Prédio Importado', 'Rua Dois', '1000-002', 'Lisboa', 3, 2, 1].forEach((v, i) => (sheet.getCell(i + 1, 2).value = v));
  sheet.getCell('B10').value = 1200.5;
  [
    ['A', 'Rui Teste', '1.º', 'Esquerdo', 333.5],
    ['B', 'Rui Teste', '1.º', 'Direito', 333.5],
    ['C', 'Eva <b>Teste</b>', '2.º', 'Frente', 333],
  ].forEach((row, r) => row.forEach((v, c) => (sheet.getCell(15 + r, c + 1).value = v)));
  return { name: 'teste.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(await book.xlsx.writeBuffer()) };
}

test('receipts have the right amounts and never repeat a number', async ({ page }) => {
  await newOwner(page);
  await setFee(page, '50,00', '2026-10');
  await pay(page, '80,00', '2026-12-20');
  const first = await download(page, () => page.click('#b-rec'));
  expect(first.name).toBe('Recibo-2026-0001-Ana-Teste.pdf');
  const text = await pdfText(first.data);
  for (const part of ['N.º 2026/0001', 'Ana Teste', 'Prédio Teste', '80,00 €', 'oitenta euros', '30,00 €', 'em dívida 70,00 €']) {
    expect(text).toContain(part);
  }

  const again = await download(page, () => page.click('#b-rec'));
  expect(again.name).toBe(first.name);

  // Even after the payment is removed, its number is not used again.
  await page.locator('#mrows tr', { hasText: 'Pagamento' }).locator('[data-m]').click();
  await expect(page.locator('#cdx')).toContainText('tem o recibo 2026/0001');
  await page.click('#c-ok');
  await pay(page, '10,00');
  const next = await download(page, () => page.click('#b-rec'));
  expect(next.name).toBe('Recibo-2026-0002-Ana-Teste.pdf');
});

test('the Excel payment map matches the owner page', async ({ page }) => {
  await newOwner(page);
  await setFee(page, '50,00', '2026-10');
  await pay(page, '80,00');
  await page.click('#iback');
  await page.click('#map');
  const { data } = await download(page, () => page.click('#k-x'));
  const row = (await readExcel(data)).worksheets[0].getRow(7).values.slice(1);
  expect(row[1]).toBe('Ana Teste');
  expect(row.slice(12, 15)).toEqual(['Pago', 'Parte', 'Falta']);
  expect(row[16]).toBe(70);
});

test('the PDF payment map lists every owner', async ({ page }) => {
  await open(page, 'p-demo-1');
  const names = await page.locator('#trows .name').allInnerTexts();
  expect(names).toHaveLength(9);
  await page.click('#map');
  const text = await pdfText((await download(page, () => page.click('#k-f'))).data);
  for (const name of names) expect(text).toContain(name);
});

test('the template can be filled in and imported, without duplicates', async ({ page }) => {
  const file = await filledTemplate();
  await open(page);
  for (const time of ['first', 'second']) {
    await page.goto('/#importar');
    await page.setInputFiles('#file', file);
    await expect(page.locator('#plist li', { hasText: 'Prédio Importado' })).toContainText(
      time === 'first' ? 'Novo prédio' : 'Já existe, será atualizado');
    await page.click('#go');
    await expect(page.locator('#rows tr', { hasText: 'Prédio Importado' })).toHaveCount(1);
  }
  await page.locator('#rows .name', { hasText: 'Prédio Importado' }).click();
  await expect(page.locator('#trows tr')).toHaveCount(2);
  await expect(page.locator('#trows')).toContainText('Eva <b>Teste</b>');
  await expect(page.locator('#facts')).toContainText('Permilagem1000');
  await expect(page.locator('#facts')).toContainText('1200,50 €');
});

test('a file that is not Excel is refused', async ({ page }) => {
  await open(page, 'importar');
  await page.setInputFiles('#file', { name: 'x.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
  await expect(page.locator('#ierr')).not.toBeEmpty();
  await expect(page.locator('#preview')).toBeHidden();
});
