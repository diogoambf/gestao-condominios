const fs = require('fs');
const ExcelJS = require('../vendor/exceljs.min.js');
const base = require('@playwright/test');
const { test, expect, open, newOwner, setFee, pay, expectBalance, download } = require('./helpers');
const { createServer } = require('./server');

test.describe('changing fees', () => {
  test.beforeEach(({ page }) => newOwner(page));
  const change = async (page, value, from) => {
    await page.click('#n-quota');
    await page.fill('#q_valor', value);
    await page.selectOption('#q_desde', from);
    await page.click('#qsave');
  };

  test('a fee set in the wrong past month can be corrected', async ({ page }) => {
    await setFee(page, '50,00', '2026-01');
    await expectBalance(page, 'Em dívida', '−600,00 €');
    // It should have started in October: nothing before that, 50 € from then on.
    await change(page, '0', '2026-01');
    await expect(page.locator('#cdlg')).toContainText('meses que já passaram');
    await page.click('#c-ok');
    await expectBalance(page, 'Saldo', 'Em dia');
    await expect(page.locator('#ifacts')).toContainText('Quota mensalSem quota');
    await change(page, '50', '2026-10');
    await page.click('#c-ok');
    await expectBalance(page, 'Em dívida', '−150,00 €');
  });

  test('past months stay the same when the question is answered with no', async ({ page }) => {
    await setFee(page, '50,00', '2026-10');
    await change(page, '80', '2026-10');
    await page.click('#c-no');
    await page.click('#qcancel');
    await expectBalance(page, 'Em dívida', '−150,00 €');
  });

  test('a fee already set for later is not replaced without asking', async ({ page }) => {
    await setFee(page, '50,00', '2026-12');
    await setFee(page, '60,00', '2027-02');
    await change(page, '55', '2026-12');
    await expect(page.locator('#cdlg')).toContainText('fevereiro de 2027: 60,00 €');
    await page.click('#c-ok');
    await expect(page.locator('#qdlg')).toBeHidden();
    await expectBalance(page, 'Em dívida', '−55,00 €');
  });

  test('a mistyped year is refused', async ({ page }) => {
    await page.click('#b-extra');
    await page.fill('#m_valor', '10');
    await page.fill('#m_desc', 'Obras');
    await page.fill('#m_data', '0026-12-01');
    await page.click('#msave');
    await expect(page.locator('#mmsg')).toContainText('ano');
    await expect(page.locator('#mdlg')).toBeVisible();
  });
});

test('receipt numbers are not used again after removing a building and restoring a copy', async ({ page }) => {
  await newOwner(page);
  await pay(page, '10,00');
  await download(page, () => page.click('#b-rec'));
  await page.goto('/#documentos');
  const copy = await download(page, () => page.click('#bk-get'));
  const openAna = async () => {
    await page.goto('/#predios');
    await page.locator('#rows .name', { hasText: 'Prédio Teste' }).click();
    await page.locator('#trows .name').click();
  };
  const receipt = amount => download(page, () => page.locator('#mrows tr', { hasText: amount }).locator('.rec').click());
  await openAna();
  await pay(page, '20,00');
  expect((await receipt('20,00')).name).toContain('2026-0002');
  await page.click('#iback');
  await page.click('#edit');
  await page.click('#del');
  await page.click('#c-ok');
  await expect(page.locator('#tt')).toContainText('foi removido');
  await page.goto('/#documentos');
  await page.setInputFiles('#bk-file', { name: 'c.json', mimeType: 'application/json', buffer: copy.data });
  await page.click('#c-ok');
  await expect(page.locator('#tt')).toContainText('Cópia reposta');
  await openAna();
  await pay(page, '30,00');
  expect((await receipt('30,00')).name).toContain('2026-0003');
});

test('importing a building with the same name in another city keeps them apart', async ({ page }) => {
  const file = async (street, code, city) => {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(fs.readFileSync('exemplos/modelo-importacao.xlsx'));
    const sheet = book.getWorksheet('Prédio 1');
    ['Edifício Aurora', street, code, city].forEach((v, i) => (sheet.getCell(i + 1, 2).value = v));
    sheet.getCell('A15').value = 'Z';
    sheet.getCell('B15').value = 'Pessoa Nova';
    return { name: 'a.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(await book.xlsx.writeBuffer()) };
  };
  await open(page, 'importar');
  await page.setInputFiles('#file', await file('Rua do Porto, 1', '4000-100', 'Porto'));
  await expect(page.locator('#plist')).toContainText('Novo prédio');
  await expect(page.locator('#plist')).toContainText('outro com o mesmo nome');
  await page.click('#go');
  await expect(page.locator('#rows tr', { hasText: 'Edifício Aurora' })).toHaveCount(2);
  await page.goto('/#p-demo-1');
  await expect(page.locator('#trows tr')).toHaveCount(9);
  // Correcting the street of the same building still updates it.
  await page.goto('/#importar');
  await page.setInputFiles('#file', await file('Rua das Camélias, 14', '1000-001', 'Lisboa'));
  await expect(page.locator('#plist')).toContainText('Já existe, será atualizado');
});

base.test.describe('on the server', () => {
  const owner = { predioId: 'p1', nome: 'Ana Teste', fracoes: [{ fracao: 'A', permilagem: 500 }] };
  let server, page;
  base.test.beforeEach(async ({ browser }) => {
    server = createServer();
    server.put('predios', 'p1', { nome: 'Prédio Teste', morada: 'Rua Um', localidade: 'Lisboa', fracoes: 2, pisos: 1, orcamento: 120000, reserva: 10 });
    server.put('proprietarios', 't1', owner);
    server.put('proprietarios', 't2', { ...owner, nome: 'Rui Teste', fracoes: [{ fracao: 'B', permilagem: 500 }] });
    for (const id of ['t1', 't2']) server.put('pagamentos', id, { dia: 8, planos: [{ desde: '2026-10', valor: 5000, dia: 8 }], movimentos: [] });
    page = await server.device(browser);
  });
  base.test.afterEach(() => page.context().close());

  base.test('applying the budget changes every owner or none', async () => {
    let refuse = true;
    await page.context().route(url => url.hostname === 'teste.supabase.co', route => {
      const r = route.request();
      return refuse && r.method() === 'PATCH' && r.url().includes('eq.t2')
        ? route.fulfill({ status: 403, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"code":"42501"}' })
        : server.handle(route);
    });
    const fees = id => server.data('pagamentos', id).planos.map(p => p.valor);
    await page.goto('/#p-p1');
    await page.click('#obtn');
    await page.fill('#o_valor', '2400');
    await page.click('#osave');
    await expect(page.locator('#omsg2')).toContainText('Não foi possível guardar');
    expect([fees('t1'), fees('t2')]).toEqual([[5000], [5000]]);
    expect(server.data('predios', 'p1').orcamento).toBe(120000);
    // The second try works, and Undo goes back to where it started.
    refuse = false;
    await page.click('#osave');
    await expect(page.locator('#odlg')).toBeHidden();
    expect(fees('t1')).toEqual([5000, 11000]);
    await page.click('#undo');
    await expect.poll(() => [fees('t1'), fees('t2')]).toEqual([[5000], [5000]]);
  });

  base.test('saving an owner removed elsewhere does not create them again', async () => {
    await page.goto('/#i-t1');
    await page.click('#iedit');
    server.rows.delete('proprietarios/t1');
    server.rows.delete('pagamentos/t1');
    // The screen learns about it while the form is open.
    await page.evaluate(() => (document.querySelector('#t_nome').value = 'Ana Nova'));
    await page.click('#tsave');
    await expect(page.locator('#tmsg')).toContainText('noutro dispositivo');
    await page.click('#tsave');
    await page.waitForTimeout(500);
    await expect(page.locator('#tmsg')).toContainText('noutro dispositivo');
    expect(server.all('proprietarios')).toHaveLength(1);
  });
});
