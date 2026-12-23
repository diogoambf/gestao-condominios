const fs = require('fs');
const { test, expect, open, newOwner, setFee, pay, expectBalance, download } = require('./helpers');

const save = async page => {
  await page.goto('/#documentos');
  return download(page, () => page.click('#bk-get'));
};
const choose = (page, content) =>
  page.setInputFiles('#bk-file', { name: 'copia.json', mimeType: 'application/json', buffer: Buffer.from(content) });
const restore = async (page, content) => {
  await page.goto('/#documentos');
  await choose(page, content);
  await page.click('#c-ok');
  await expect(page.locator('#tt')).toContainText('Cópia reposta');
};
const openAna = async page => {
  await page.goto('/#predios');
  await page.locator('#rows .name', { hasText: 'Prédio Teste' }).click();
  await page.locator('#trows .name', { hasText: 'Ana Teste' }).click();
};

test('everything comes back after a restore', async ({ page }) => {
  await newOwner(page);
  await setFee(page, '50,00', '2026-10');
  await pay(page, '80,00');
  await download(page, () => page.click('#b-rec'));
  const copy = await save(page);
  expect(copy.name).toBe('Copia-de-seguranca-2026-12-23.json');

  // Reloading the demonstration throws away the changes, as if the data had been lost.
  await page.reload();
  await expect(page.locator('#home-n')).toHaveText('3 prédios, 53 proprietários');
  await choose(page, copy.data);
  await expect(page.locator('#cdx')).toContainText('4 prédios e 54 proprietários');
  await expect(page.locator('#cdx')).toContainText('3 prédios e 53 proprietários');
  await page.click('#c-ok');
  await expect(page.locator('#tt')).toHaveText('Cópia reposta: 4 prédios e 54 proprietários.');
  await openAna(page);
  await expectBalance(page, 'Em dívida', '−70,00 €');

  const again = await save(page);
  expect(JSON.parse(again.data).dados).toEqual(JSON.parse(copy.data).dados);
});

test('a restore can be cancelled or undone', async ({ page }) => {
  await open(page);
  const copy = await save(page);
  await newOwner(page);
  await setFee(page, '50,00', '2026-10');
  await page.goto('/#documentos');
  await choose(page, copy.data);
  await page.click('#c-no');
  await expect(page.locator('#home-n')).toHaveText('4 prédios, 54 proprietários');

  await restore(page, copy.data);
  await expect(page.locator('#home-n')).toHaveText('3 prédios, 53 proprietários');
  await page.click('#undo');
  await expect(page.locator('#home-n')).toHaveText('4 prédios, 54 proprietários');
  await openAna(page);
  await expectBalance(page, 'Em dívida', '−150,00 €');
});

test('an older copy never brings receipt numbers back into use', async ({ page }) => {
  await newOwner(page);
  await pay(page, '10,00');
  const receipt = () => download(page, () => page.click('#b-rec'));
  expect((await receipt()).name).toContain('2026-0001');
  const copy = await save(page);
  await openAna(page);
  await pay(page, '20,00');
  await page.locator('#mrows tr', { hasText: '20,00' }).locator('.rec').click();
  await expect(page.locator('#tt')).not.toHaveText('A preparar o recibo…');

  await restore(page, copy.data);
  await openAna(page);
  await pay(page, '30,00');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#mrows tr', { hasText: '30,00' }).locator('.rec').click(),
  ]);
  expect(file.suggestedFilename()).toContain('2026-0003');
});

test('damaged or foreign files change nothing', async ({ page }) => {
  await open(page);
  const good = JSON.parse((await save(page)).data);
  const change = edit => {
    const copy = structuredClone(good);
    edit(copy, copy.dados);
    return JSON.stringify(copy);
  };
  const payment = d => d.pagamentos['demo-1-1'].movimentos[0];
  const files = {
    'not JSON': 'x',
    'another app': '{"app":"outra"}',
    'cut in half': JSON.stringify(good).slice(0, 5000),
    'newer version': change(b => (b.versao = 2)),
    'no payments': change((b, d) => delete d.pagamentos),
    'amount as text': change((b, d) => (payment(d).valor = '50')),
    'amount with half cents': change((b, d) => (payment(d).valor = 10.5)),
    'fee starting in year 1': change((b, d) => (d.pagamentos['demo-1-1'].planos[0].desde = '0001-01')),
    'owner without a name': change((b, d) => delete d.proprietarios['demo-1-1'].nome),
    'unknown collection': change((b, d) => (d.outra = {})),
    'strange id': change((b, d) => (d.predios['a/b'] = d.predios['demo-1'])),
  };
  for (const [name, content] of Object.entries(files)) {
    await choose(page, content);
    await expect(page.locator('#bk-s'), name).toHaveText(/não é uma cópia|versão mais recente|danificado/);
    await expect(page.locator('#cdlg'), name).toBeHidden();
  }
  await expect(page.locator('#home-n')).toHaveText('3 prédios, 53 proprietários');
});

test('text inside a copy is never run as code', async ({ page }) => {
  await open(page);
  const copy = JSON.parse((await save(page)).data);
  const evil = '<img src=x onerror=window.hacked=1>';
  copy.dados.predios['demo-1'].nome = evil;
  copy.dados.proprietarios['demo-1-1'].nome = evil;
  copy.dados.pagamentos['demo-1-1'].movimentos[0].metodo = evil;
  await restore(page, JSON.stringify(copy));
  for (const hash of ['inicio', 'predios', 'p-demo-1', 'i-demo-1-1', 'emails']) {
    await page.goto('/#' + hash);
    await expect(page.locator('img[src=x]')).toHaveCount(0);
  }
  expect(await page.evaluate(() => window.hacked)).toBeUndefined();
});

test.describe('with saved data, outside the demonstration', () => {
  test.beforeEach(async ({ page }) => {
    // Same page, but keeping the data in the browser. The security policy is off because the script is changed here.
    const html = fs.readFileSync('index.html', 'utf8').replace('let DEMO=true', 'let DEMO=false').replace("'Content-Security-Policy'", "'X-Off'");
    await page.route(url => url.pathname === '/', route => route.fulfill({ body: html, contentType: 'text/html' }));
    await page.goto('/');
    await expect(page.locator('#home-n')).not.toBeEmpty();
  });

  test('a restore that stops halfway loses nothing and can be repeated', async ({ page }) => {
    await newOwner(page);
    await setFee(page, '50,00', '2026-10');
    await page.goto('/#emails');
    await page.fill('#e-meu', 'eu@teste.pt');
    await page.locator('#e-meu').blur();
    const copy = await save(page);
    expect(JSON.parse(copy.data).dados.definicoes.emails.meu).toBe('eu@teste.pt');

    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.locator('#home-n')).toHaveText('Nenhum prédio a teu cargo');
    await newOwner(page, { building: 'Outro Prédio', name: 'Rui Teste' });

    await page.goto('/#documentos');
    await page.evaluate(() => {
      const real = Storage.prototype.setItem;
      let left = 2;
      Storage.prototype.setItem = function (...args) {
        if (left-- <= 0) throw new Error('no space');
        return real.apply(this, args);
      };
      window.repair = () => (Storage.prototype.setItem = real);
    });
    await choose(page, copy.data);
    await page.click('#c-ok');
    await expect(page.locator('#bk-s')).toContainText('parou a meio');
    // Nothing is deleted until everything in the file has been saved.
    expect(await page.evaluate(() => localStorage['condominios.predios'])).toContain('Outro Prédio');

    await page.evaluate(() => window.repair());
    await restore(page, copy.data);
    await expect(page.locator('#rows')).not.toContainText('Outro Prédio');
    await page.reload();
    await openAna(page);
    await expectBalance(page, 'Em dívida', '−150,00 €');
    await page.goto('/#emails');
    await expect(page.locator('#e-meu')).toHaveValue('eu@teste.pt');
  });

  test('no copy is made when some data could not be read', async ({ page }) => {
    await page.evaluate(() => (localStorage['condominios.pagamentos'] = '{broken'));
    await page.reload();
    await page.goto('/#documentos');
    await page.click('#bk-get');
    await expect(page.locator('#bk-s')).toContainText('ainda não carregaram todos');
  });

  test('a copy from the demonstration comes with a warning', async ({ page }) => {
    await page.goto('/#documentos');
    const empty = { app: 'gestao-condominios', versao: 1, data: '2026-12-01T10:00:00Z', demonstracao: true, dados: { predios: {}, proprietarios: {}, pagamentos: {} } };
    await choose(page, JSON.stringify(empty));
    await expect(page.locator('#cdx')).toContainText('dados fictícios');
  });
});
