const fs = require('fs');
const { PGlite } = require('@electric-sql/pglite');
const { test, expect } = require('@playwright/test');
const { createServer } = require('./server');
const { setFee, pay, expectBalance, download } = require('./helpers');

const owner = { predioId: 'p1', nome: 'Ana Teste', nif: '', telefone: '', email: 'ana@teste.pt', morada: '', desde: '', fracoes: [{ fracao: 'A', piso: '1', lado: '', permilagem: 500 }] };
const building = { nome: 'Prédio Teste', morada: 'Rua Um', cp: '', localidade: 'Lisboa', fracoes: 2, pisos: 1, elevadores: null, nipc: '', inicio: '', fim: '', notas: '', orcamento: 120000, reserva: 10 };

let server, phone, computer;
test.beforeEach(async ({ browser }) => {
  server = createServer();
  server.put('predios', 'p1', building);
  server.put('proprietarios', 't1', owner);
  server.put('proprietarios', 't2', { ...owner, nome: 'Rui Teste', email: 'rui@teste.pt', fracoes: [{ ...owner.fracoes[0], fracao: 'B' }] });
  server.put('pagamentos', 't1', { dia: 8, planos: [{ desde: '2026-10', valor: 5000, dia: 8 }], movimentos: [] });
  [phone, computer] = [await server.device(browser), await server.device(browser)];
  // Both are open at the same time, so neither has seen what the other is about to do.
  for (const page of [phone, computer]) {
    await page.goto('/#i-t1');
    await expectBalance(page, 'Deve', '150,00 €');
  }
});
test.afterEach(async () => {
  expect([...phone.problems, ...computer.problems]).toEqual([]);
  await phone.context().close();
  await computer.context().close();
});

const amounts = id => server.data('pagamentos', id).movimentos.map(m => m.valor).sort((a, b) => a - b);

test('payments recorded on two devices are both kept', async () => {
  await pay(phone, '50,00');
  await pay(computer, '30,00');
  expect(amounts('t1')).toEqual([3000, 5000]);
  await expectBalance(computer, 'Deve', '70,00 €');
  await expect(computer.locator('#nosave')).toBeHidden(); // signed in, so changes are saved
});

test('two payments saved at the same instant are both kept', async () => {
  let raced = false;
  server.before = async (method, path, query) => {
    // The other device saves just before this one writes.
    if (raced || method === 'GET' || !path.endsWith('/documentos')) return;
    raced = true;
    const now = server.data('pagamentos', 't1');
    server.put('pagamentos', 't1', { ...now, movimentos: [...now.movimentos, { id: 'other', tipo: 'pagamento', data: '2026-12-23', valor: 5000 }] });
  };
  await pay(computer, '30,00');
  expect(raced).toBe(true);
  expect(amounts('t1')).toEqual([3000, 5000]);
});

test('undo only undoes what this device did', async () => {
  await pay(computer, '30,00');
  await pay(phone, '50,00');
  await computer.click('#undo');
  await expect.poll(() => amounts('t1')).toEqual([5000]);
});

test('a new fee keeps a payment made on the other device, and so does undoing it', async () => {
  await pay(phone, '50,00');
  await setFee(computer, '60,00', '2027-01');
  expect(amounts('t1')).toEqual([5000]);
  expect(server.data('pagamentos', 't1').planos.map(p => p.valor)).toEqual([5000, 6000]);
  await pay(phone, '10,00');
  await computer.click('#undo');
  await expect.poll(() => server.data('pagamentos', 't1').planos.length).toBe(1);
  expect(amounts('t1')).toEqual([1000, 5000]);
});

test('applying the budget keeps payments made on the other device', async () => {
  await pay(phone, '50,00');
  await computer.goto('/#p-p1');
  await computer.click('#obtn');
  await computer.click('#osave');
  await expect(computer.locator('#odlg')).toBeHidden();
  expect(amounts('t1')).toEqual([5000]);
  await computer.click('#undo');
  await expect.poll(() => server.data('pagamentos', 't1').planos.length).toBe(1);
  expect(amounts('t1')).toEqual([5000]);
});

test('two devices never issue the same receipt number', async () => {
  await computer.goto('/#i-t2');
  await expect(computer.locator('#in')).toHaveText('Rui Teste');
  await pay(phone, '50,00');
  await pay(computer, '30,00');
  const first = await download(phone, () => phone.click('#mrows .rec'));
  const second = await download(computer, () => computer.click('#mrows .rec'));
  expect(first.name).toContain('2026-0001');
  expect(second.name).toContain('2026-0002');
});

test('receipts issued at the same instant get different numbers', async () => {
  await pay(computer, '30,00');
  let raced = false;
  server.before = async (method, path, query) => {
    if (raced || method !== 'PATCH' || query.get('colecao') !== 'eq.predios') return;
    raced = true;
    server.put('predios', 'p1', { ...server.data('predios', 'p1'), recibos: { 2026: 1 } });
  };
  const file = await download(computer, () => computer.click('#mrows .rec'));
  expect(raced).toBe(true);
  expect(file.name).toContain('2026-0002');
});

test('the same payment has only one receipt number', async () => {
  await pay(phone, '50,00');
  await computer.reload();
  await expectBalance(computer, 'Deve', '100,00 €');
  const first = await download(phone, () => phone.click('#mrows .rec'));
  const second = await download(computer, () => computer.click('#mrows .rec'));
  expect(second.name).toBe(first.name);
});

test('editing a building or an owner keeps what the other device changed', async () => {
  await pay(phone, '50,00');
  await computer.goto('/#p-p1');
  await computer.click('#edit');
  await download(phone, () => phone.click('#mrows .rec'));
  await phone.goto('/#p-p1');
  await phone.click('#edit');
  await phone.fill('#morada', 'Rua Nova');
  await phone.click('#save');
  await expect(phone.locator('#dlg')).toBeHidden();
  await computer.fill('#nome', 'Prédio Novo');
  await computer.click('#save');
  await expect(computer.locator('#dlg')).toBeHidden();
  expect(server.data('predios', 'p1')).toMatchObject({ nome: 'Prédio Novo', morada: 'Rua Nova', recibos: { 2026: 1 } });

  await computer.goto('/#i-t1');
  await computer.click('#iedit');
  await phone.goto('/#i-t1');
  await phone.click('#iedit');
  await phone.fill('#t_telefone', '900 000 000');
  await phone.click('#tsave');
  await expect(phone.locator('#tdlg')).toBeHidden();
  await computer.click('#tmore summary');
  await computer.fill('#t_morada', 'Rua Três');
  await computer.click('#tsave');
  await expect(computer.locator('#tdlg')).toBeHidden();
  expect(server.data('proprietarios', 't1')).toMatchObject({ telefone: '900 000 000', morada: 'Rua Três', fracoes: owner.fracoes });
});

test('undoing a removal brings back payments made on the other device', async () => {
  await pay(phone, '50,00');
  await computer.click('#iedit');
  await computer.click('#tdel');
  await computer.click('#c-ok');
  await expect(computer.locator('#tdlg')).toBeHidden();
  expect(server.data('proprietarios', 't1')).toBeUndefined();
  await computer.click('#undo');
  await expect.poll(() => server.data('pagamentos', 't1') && amounts('t1')).toEqual([5000]);
});

test('a payment is not saved for an owner removed on the other device', async () => {
  await phone.click('#iedit');
  await phone.click('#tdel');
  await phone.click('#c-ok');
  await expect(phone.locator('#tdlg')).toBeHidden();
  await computer.click('#b-pay');
  await computer.fill('#m_valor', '30,00');
  await computer.click('#msave');
  await expect(computer.locator('#mmsg')).toContainText('noutro dispositivo');
  expect(server.data('pagamentos', 't1')).toBeUndefined();
});

test('pressing Save again after a lost answer does not record the payment twice', async () => {
  let failed = false;
  server.before = async (method, path, query, request) => {
    if (failed || method === 'GET' || !path.endsWith('/documentos')) return;
    failed = true;
    // The change arrives, but the answer never comes back.
    server.put('pagamentos', 't1', [].concat(request.postDataJSON())[0].dados);
    throw new Error('lost');
  };
  const handle = server.handle;
  await computer.context().route('https://teste.supabase.co/**', r => handle(r).catch(() => r.abort()));
  await computer.click('#b-pay');
  await computer.fill('#m_valor', '30,00');
  await computer.click('#msave');
  await expect(computer.locator('#mmsg')).not.toBeEmpty();
  await computer.click('#msave');
  await expect(computer.locator('#mdlg')).toBeHidden();
  expect(amounts('t1')).toEqual([3000]);
});

test('removing the fictional payments keeps the real ones', async () => {
  await computer.goto('/#p-p1');
  await expect(computer.locator('#fgo')).toHaveText('Criar pagamentos fictícios');
  await computer.click('#fgo');
  await expect(computer.locator('#fgo')).toHaveText('Remover pagamentos fictícios');
  await computer.goto('/#i-t2');
  await pay(computer, '77,00');
  await computer.goto('/#p-p1');
  await computer.click('#fgo');
  await expect(computer.locator('#tt')).toHaveText('Pagamentos fictícios removidos.');
  expect(amounts('t2')).toEqual([7700]);
  expect(server.data('pagamentos', 't2').planos).toEqual([]);
  expect(server.data('pagamentos', 't1').planos).toHaveLength(1);
});

test('the real database refuses a save based on an old version', async () => {
  // The part of supabase/esquema.sql that the site relies on to notice another device's change.
  const db = new PGlite();
  const sql = fs.readFileSync('supabase/esquema.sql', 'utf8');
  await db.exec('create table public.documentos (id text primary key, dados jsonb, atualizado timestamptz not null default now())');
  const from = sql.indexOf('create or replace function public.marcar_atualizado');
  expect(from).toBeGreaterThan(0);
  await db.exec(sql.slice(from));
  await db.exec(`insert into public.documentos values ('a', '{"v":0}')`);
  const [{ stamp }] = (await db.query('select atualizado::text as stamp from public.documentos')).rows;
  const save = v => db.query(`update public.documentos set dados = $1 where atualizado = $2::timestamptz returning id`, [{ v }, stamp]);
  expect((await save(1)).rows).toHaveLength(1);
  expect((await save(2)).rows).toHaveLength(0);
  expect((await db.query('select dados from public.documentos')).rows).toEqual([{ dados: { v: 1 } }]);
});
