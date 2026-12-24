const fs = require('fs');
const { PGlite } = require('@electric-sql/pglite');
const { test, expect, open, newOwner, addOwner, setFee, pay, expectBalance } = require('./helpers');

/** The recipients and text that the site hands over to Gmail. Gmail itself is never opened. */
async function gmailLink(page) {
  await page.evaluate(() => addEventListener('click', e => e.target.closest('#e-abrir') && e.preventDefault()));
  await page.click('#e-abrir');
  return new URL(await page.locator('#e-abrir').getAttribute('href')).searchParams;
}

test('a debt reminder can only go to the person who owes', async ({ page }) => {
  await newOwner(page);
  await page.click('#iback');
  await addOwner(page, { name: 'Rui Teste', email: 'rui@teste.pt', unit: 'B' });
  await page.locator('#trows .name', { hasText: 'Ana Teste' }).click();
  await setFee(page, '50,00', '2026-10');
  await page.click('#b-mail');
  await page.fill('#e-meu', 'eu@teste.pt');

  const mail = await gmailLink(page);
  expect(mail.get('bcc')).toBe('ana@teste.pt');
  expect(mail.get('body')).toContain('150,00');

  // Ticking another owner by mistake must not send Ana's debt to Rui.
  await page.evaluate(() => (document.querySelector('#e-det').open = true));
  await page.locator('#e-lista label', { hasText: 'Rui Teste' }).click();
  await page.click('#e-abrir');
  await expect(page.locator('#e-msg')).toContainText('só pode ser enviado a essa pessoa');
});

test('a reminder never asks for money that has already been paid', async ({ page }) => {
  await newOwner(page);
  await setFee(page, '50,00', '2026-10');
  await expectBalance(page, 'Em dívida', '150,00 €');
  await page.click('#b-mail');
  await page.fill('#e-meu', 'eu@teste.pt');
  const back = async amount => {
    await page.goto('/#predios');
    await page.locator('#rows .name', { hasText: 'Prédio Teste' }).click();
    await page.locator('#trows .name').click();
    await pay(page, amount);
  };
  await page.evaluate(() => addEventListener('click', e => e.target.closest('#e-abrir') && e.preventDefault()));

  // Part of it was paid: the text is updated, and has to be confirmed.
  await back('80,00');
  await expectBalance(page, 'Em dívida', '70,00 €');
  await page.goto('/#emails');
  await page.click('#e-abrir');
  await expect(page.locator('#e-msg')).toContainText('A dívida mudou');
  await expect(page.locator('#e-corpo')).toHaveValue(/70,00/);
  const mail = await gmailLink(page);
  expect(mail.get('body')).toContain('70,00');
  expect(mail.get('body')).not.toContain('150,00');

  // Text changed by hand is never overwritten, only stopped.
  await page.click('#e-txt summary');
  await page.fill('#e-assunto', 'Olá Ana');
  await back('10,00');
  await expectBalance(page, 'Em dívida', '60,00 €');
  await page.goto('/#emails');
  await page.click('#e-abrir');
  await expect(page.locator('#e-msg')).toContainText('A dívida mudou desde que');
  await expect(page.locator('#e-assunto')).toHaveValue('Olá Ana');

  // All of it was paid, also after closing the page.
  await back('60,00');
  await expectBalance(page, 'Saldo', 'Em dia');
  await page.goto('/#emails');
  await page.click('#e-abrir');
  await expect(page.locator('#e-msg')).toContainText('já não tem valores em atraso');
});

test('after a reminder, the next notice goes to everyone again', async ({ page }) => {
  await newOwner(page);
  await page.click('#iback');
  await addOwner(page, { name: 'Rui Teste', email: 'rui@teste.pt', unit: 'B' });
  await page.locator('#trows .name', { hasText: 'Ana Teste' }).click();
  await setFee(page, '50,00', '2026-10');
  await expectBalance(page, 'Em dívida', '150,00 €');
  await page.click('#b-mail');
  await expect(page.locator('#e-info')).toContainText('1 destinatário');
  await page.selectOption('#e-modelo', 'obras');
  await expect(page.locator('#e-info')).toContainText('2 destinatários');
  // Undo brings the reminder back, for that person only.
  await page.click('#undo');
  await expect(page.locator('#e-corpo')).toHaveValue(/150,00/);
  await expect(page.locator('#e-info')).toContainText('1 destinatário');
  // Erasing the text also ends the reminder.
  await page.click('#e-txt summary');
  await page.fill('#e-assunto', '');
  await page.fill('#e-corpo', '');
  await expect(page.locator('#e-info')).toContainText('2 destinatários');
});

test('undoing a reminder brings back the notice, with the same building and people', async ({ page }) => {
  await newOwner(page);
  await setFee(page, '50,00', '2026-10');
  await expectBalance(page, 'Em dívida', '150,00 €');
  await page.click('#iback');
  for (const [unit, name] of [['B', 'Rui Teste'], ['C', 'Eva Teste']]) await addOwner(page, { name, email: unit + '@teste.pt', unit });
  await newOwner(page, { building: 'Outro Prédio', name: 'Zé Teste', email: 'ze@teste.pt' });
  await setFee(page, '50,00', '2026-12');

  // A notice to everyone in the first building except Eva.
  await page.goto('/#emails');
  await page.selectOption('#e-para', { label: 'Prédio Teste (3)' });
  await page.selectOption('#e-modelo', 'obras');
  await page.evaluate(() => (document.querySelector('#e-det').open = true));
  await page.locator('#e-lista label', { hasText: 'Eva Teste' }).click();
  await expect(page.locator('#e-info')).toContainText('2 destinatários');

  // A reminder to someone in another building, undone.
  await page.goto('/#predios');
  await page.locator('#rows .name', { hasText: 'Outro Prédio' }).click();
  await page.locator('#trows .name').click();
  await page.click('#b-mail');
  await expect(page.locator('#e-info')).toContainText('1 destinatário');
  await page.click('#undo');
  await expect(page.locator('#e-assunto')).toHaveValue(/Obras/);
  await expect(page.locator('#e-para option:checked')).toHaveText('Prédio Teste (3)');
  await expect(page.locator('#e-info')).toContainText('2 destinatários');
  await expect(page.locator('#e-lista label', { hasText: 'Eva Teste' }).locator('input')).not.toBeChecked();
});

test('a notice to a building hides the addresses from each other', async ({ page }) => {
  await newOwner(page);
  await page.click('#iback');
  await addOwner(page, { name: 'Rui Teste', email: 'rui@teste.pt', unit: 'B' });
  await page.goto('/#emails');
  await page.fill('#e-meu', 'eu@teste.pt');
  await page.selectOption('#e-para', { label: 'Prédio Teste (2)' });
  await page.fill('#e-assunto', 'Aviso');
  await page.fill('#e-corpo', 'Texto');
  const mail = await gmailLink(page);
  expect(mail.get('to')).toBe('eu@teste.pt');
  expect(mail.get('bcc').split(',').sort()).toEqual(['ana@teste.pt', 'rui@teste.pt']);
});

test('text typed by people is never run as code', async ({ page }) => {
  const evil = '<img src=x onerror=window.hacked=1>';
  await newOwner(page, { building: evil, name: evil });
  for (const hash of ['predios', 'inicio', 'emails', 'pagamentos', 'dividas']) {
    await page.goto('/#' + hash);
    await expect(page.locator('img[src=x]')).toHaveCount(0);
  }
  expect(await page.evaluate(() => window.hacked)).toBeUndefined();
});

test('nobody can read or change another person’s data in the database', async () => {
  const db = new PGlite();
  const ANA = '11111111-1111-1111-1111-111111111111';
  const RUI = '22222222-2222-2222-2222-222222222222';
  const EVA = '33333333-3333-3333-3333-333333333333';
  // The minimum of Supabase that the access rules rely on.
  await db.exec(`create role anon; create role authenticated; create schema auth;
    grant usage on schema auth, public to anon, authenticated;
    create table auth.users (id uuid primary key, email text);
    create function auth.jwt() returns jsonb language sql stable as
      $$ select coalesce(nullif(current_setting('request.jwt', true), ''), '{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
    grant execute on all functions in schema auth to anon, authenticated;`);
  await db.exec(fs.readFileSync('supabase/esquema.sql', 'utf8'));
  await db.exec(`insert into public.autorizados values ('ana@teste.pt'), ('rui@teste.pt');
    insert into auth.users values ('${ANA}', 'ana@teste.pt'), ('${RUI}', 'rui@teste.pt'), ('${EVA}', 'eva@teste.pt');`);

  const as = async (id, email, sql) => {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt', $1, false)", [id ? JSON.stringify({ sub: id, email }) : '']);
    await db.exec('set role ' + (id ? 'authenticated' : 'anon'));
    return (await db.query(sql)).rows;
  };
  const ana = sql => as(ANA, 'ana@teste.pt', sql);
  const rui = sql => as(RUI, 'rui@teste.pt', sql);
  const eva = sql => as(EVA, 'eva@teste.pt', sql);
  const visitor = sql => as(null, null, sql);
  const insert = (owner, id) =>
    `insert into public.documentos (utilizador, colecao, id, dados) values ('${owner}', 'predios', '${id}', '{"nome":"x"}')`;

  await ana(insert(ANA, 'a'));
  await rui(insert(RUI, 'r'));
  expect(await ana('select id from public.documentos')).toEqual([{ id: 'a' }]);
  expect(await ana(`update public.documentos set dados = '{}' where id = 'r' returning id`)).toEqual([]);
  expect(await ana(`delete from public.documentos where id = 'r' returning id`)).toEqual([]);
  expect(await rui('select id from public.documentos')).toEqual([{ id: 'r' }]);
  await expect(ana(insert(RUI, 'z'))).rejects.toThrow(/row-level security/);
  await expect(ana(`update public.documentos set utilizador = '${RUI}' where id = 'a'`)).rejects.toThrow(/row-level security/);

  // Signed in, but not on the list of allowed emails.
  expect(await eva('select id from public.documentos')).toEqual([]);
  await expect(eva(insert(EVA, 'e'))).rejects.toThrow(/row-level security/);
  await expect(ana('select * from public.autorizados')).rejects.toThrow(/permission denied/);
  await expect(visitor('select * from public.documentos')).rejects.toThrow(/permission denied/);
});
