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
  const first = await download(page, () => page.click('#mrows .rec'));
  expect(first.name).toBe('Recibo-2026-0001-Ana-Teste.pdf');
  const text = await pdfText(first.data);
  for (const part of ['N.º 2026/0001', 'Ana Teste', 'Prédio Teste', '80,00 €', 'oitenta euros', '30,00 €', 'em dívida 70,00 €']) {
    expect(text).toContain(part);
  }

  const again = await download(page, () => page.click('#mrows .rec'));
  expect(again.name).toBe(first.name);

  // Even after the payment is removed, its number is not used again.
  await page.locator('#mrows tr', { hasText: 'Pagamento' }).locator('[data-m]').click();
  await expect(page.locator('#cdx')).toContainText('tem o recibo 2026/0001');
  await page.click('#c-ok');
  await pay(page, '10,00');
  const next = await download(page, () => page.click('#mrows .rec'));
  expect(next.name).toBe('Recibo-2026-0002-Ana-Teste.pdf');
});

test('two receipts never say they paid the same month', async ({ page }) => {
  await newOwner(page);
  await setFee(page, '50,00', '2026-10');
  const receipt = async date =>
    pdfText((await download(page, () => page.locator('#mrows tr', { hasText: date }).filter({ hasText: 'Pagamento' }).locator('.rec').click())).data);
  await pay(page, '70,00');
  const first = await receipt('23/12/2026');
  expect(first).toContain('Quota de outubro de 2026 50,00 €');
  expect(first).toContain('Quota de novembro de 2026 (parte) 20,00 €');

  // An older payment, found later on a bank statement.
  await pay(page, '100,00', '2026-11-02');
  const second = await receipt('02/11/2026');
  expect(second).not.toContain('outubro');
  expect(second).toContain('Quota de novembro de 2026 (parte) 30,00 €');
  expect(second).toContain('Quota de dezembro de 2026 50,00 €');
  expect(second).toContain('Quota de janeiro de 2027 (parte) 20,00 €');
});

test('a receipt keeps the name of who paid and of the building', async ({ page }) => {
  await newOwner(page);
  await pay(page, '50,00');
  const first = await download(page, () => page.click('#mrows .rec'));
  await page.click('#iedit');
  await page.fill('#t_nome', 'Bruno Teste');
  await page.click('#tsave');
  await expect(page.locator('#in')).toHaveText('Bruno Teste');
  await page.click('#iback');
  await page.click('#edit');
  await page.fill('#nome', 'Outro Nome');
  await page.click('#save');
  await expect(page.locator('#pn')).toHaveText('Outro Nome');
  await page.locator('#trows .name').click();
  const again = await download(page, () => page.click('#mrows .rec'));
  expect(again.name).toBe(first.name);
  expect(await pdfText(again.data)).toBe(await pdfText(first.data));

  // The next receipt has the new names.
  await pay(page, '10,00');
  const next = await pdfText((await download(page, () => page.locator('#mrows tr', { hasText: '10,00' }).locator('.rec').click())).data);
  expect(next).toContain('Bruno Teste');
  expect(next).toContain('Outro Nome');
});

test('the payment map of a past year shows the fee of that year', async ({ page }) => {
  await newOwner(page);
  await setFee(page, '40,00', '2025-12');
  await setFee(page, '50,00', '2026-12');
  await expect(page.locator('#iq')).toContainText('50,00');
  await page.click('#iback');
  for (const [year, fee] of [['2025', 40], ['2026', 50]]) {
    await page.click('#map');
    await page.selectOption('#k-ano', year);
    const { data } = await download(page, () => page.click('#k-x'));
    expect((await readExcel(data)).worksheets[0].getCell('C7').value).toBe(fee);
  }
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

test('names with rare letters stay readable in both PDFs', async ({ page }) => {
  await newOwner(page, { name: 'Marko Perić' });
  await setFee(page, '50,00', '2026-12');
  await pay(page, '50,00');
  expect(await pdfText((await download(page, () => page.click('#mrows .rec'))).data)).toContain('Marko Peric');
  await page.click('#iback');
  await page.click('#map');
  expect(await pdfText((await download(page, () => page.click('#k-f'))).data)).toContain('Marko Peric');
});

test('the PDF payment map lists every owner', async ({ page }) => {
  await open(page, 'p-demo-1');
  const names = await page.locator('#trows .name').allInnerTexts();
  expect(new Set(names).size).toBe(9);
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
  // Two owners, one of them with two homes.
  await expect(page.locator('#tc')).toHaveText('2 proprietários');
  await expect(page.locator('#trows .door')).toHaveCount(3);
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
