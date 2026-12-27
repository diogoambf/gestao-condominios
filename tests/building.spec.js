const { test, expect, open, newOwner, setLanguage } = require('./helpers');

/** What each floor shows, from top to bottom: "floor: name | name". */
const floors = page => page.locator('#trows li').evaluateAll(all => all.map(li =>
  (li.querySelector('b')?.textContent || '') + ': ' + [...li.querySelectorAll('.name')].map(n => n.textContent).join(' | ')));
/** The left edge of a door, to check the columns. */
const left = async (page, name) => Math.round((await page.locator('#trows .door', { hasText: name }).first().boundingBox()).x);

/** Adds owners to the open building. Each home is [name, floor, side]. */
async function addHomes(page, homes) {
  for (const [name, floor, side] of homes) {
    await page.click('#tadd');
    await page.fill('#t_nome', name);
    await page.fill('#tf0a', name.slice(-2));
    await page.fill('#tf0b', floor);
    await page.selectOption('#tf0c', side);
    await page.click('#tsave');
    await expect(page.locator('#tdlg')).toBeHidden();
  }
}
async function emptyBuilding(page) {
  await newOwner(page);
  await page.click('#iedit');
  await page.fill('#tf0b', 'R/C');
  await page.selectOption('#tf0c', 'Esquerdo');
  await page.click('#tsave');
  await expect(page.locator('#tdlg')).toBeHidden();
  await page.click('#iback');
}

test('the building is drawn floor by floor, with two homes side by side', async ({ page }) => {
  await open(page, 'p-demo-1');
  await expect.poll(() => floors(page)).toEqual([
    '4.º: Filipa Ramos Pires | Nuno Salgado Cardoso', '3.º: Beatriz Moura Duarte | Teresa Lopes Esteves',
    '2.º: Vasco Moura Gomes | Diana Quintas Valente', '1.º: Diana Valente Duarte | Filipa Correia Duarte',
    'R/C: Diana Quintas Valente | Rita Barros Gomes']);
  await expect(page.locator('#b-owed')).toContainText('314,84 €');
  await expect(page.locator('#b-owed')).toContainText('4 proprietários');
  await expect(page.locator('#trows .bad')).toHaveText([/^63,40\s€$/, /^31,70\s€$/, /^19,02\s€$/, /^200,72\s€$/]);
  await expect(page.locator('#tq')).toBeHidden();
  await page.locator('#trows .door', { hasText: 'Rita Barros Gomes' }).click();
  await expect(page.locator('#in')).toHaveText('Rita Barros Gomes');
});

test('with three homes on a floor, left, front and right each keep their column', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, 'p-demo-2');
  await expect(page.locator('#trows .ds').first()).toHaveAttribute('data-n', '3');
  for (const [side, column] of [['Esquerdo', '1'], ['Frente', '2'], ['Direito', '3']])
    for (const door of await page.locator('#trows .door', { hasText: side }).all()) await expect(door).toHaveAttribute('data-c', column);
  const xs = await page.locator('#trows .door').evaluateAll(all => [...new Set(all.map(d => Math.round(d.getBoundingClientRect().x)))]);
  expect(xs).toHaveLength(3);
});

test('four homes on a floor sit in one row, and a missing side does not move the others', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await emptyBuilding(page);
  await addHomes(page, [['Casa 1E', '1', 'Esquerdo'], ['Casa 1F', '1', 'Frente'], ['Casa 1D', '1', 'Direito'], ['Casa 1X', '1', ''], ['Casa 2D', '2', 'Direito']]);
  await expect.poll(() => floors(page)).toEqual(['2: Casa 2D', '1: Casa 1E | Casa 1F | Casa 1D | Casa 1X', 'R/C: Ana Teste']);
  const tops = await page.locator('#trows li').nth(1).locator('.door').evaluateAll(all => all.map(d => d.getBoundingClientRect().y));
  expect(new Set(tops).size).toBe(1);
  expect(await left(page, 'Casa 2D')).toBe(await left(page, 'Casa 1D'));
  expect(await left(page, 'Ana Teste')).toBe(await left(page, 'Casa 1E'));
});

test('sides that repeat are told apart by the unit, and more than four homes wrap', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await emptyBuilding(page);
  await addHomes(page, [['Casa 1A', '1', 'Esquerdo'], ['Casa 1B', '1', 'Esquerdo'], ['Casa 1C', '1', 'Direito'], ['Casa 1D', '1', 'Direito'], ['Casa 1E', '1', '']]);
  await expect(page.locator('#trows .door', { hasText: 'Casa 1B' })).toContainText('Fração 1B, Esquerdo');
  const doors = page.locator('#trows li').first().locator('.door');
  await expect(doors).toHaveCount(5);
  expect(new Set(await doors.evaluateAll(all => all.map(d => Math.round(d.getBoundingClientRect().y)))).size).toBe(2);
});

test('floors go from the attic to the basement, and homes with no floor come last', async ({ page }) => {
  await emptyBuilding(page);
  await addHomes(page, [['Casa C1', 'Cave', 'Direito'], ['Casa S1', 'Sobreloja', 'Direito'], ['Casa 10', '10.º', 'Direito'], ['Casa 02', '2.º', 'Direito'], ['Casa ??', '', '']]);
  await expect.poll(() => floors(page)).toEqual(['10.º: Casa 10', '2.º: Casa 02', 'Sobreloja: Casa S1', 'R/C: Ana Teste', 'Cave: Casa C1', 'Sem piso indicado: Casa ??']);
});

test('the debt of someone with two homes is counted once', async ({ page }) => {
  await open(page, 'p-demo-1');
  await page.locator('#trows .door', { hasText: 'Diana Quintas Valente' }).first().click();
  await page.click('#b-extra');
  await page.fill('#m_valor', '30,00');
  await page.fill('#m_data', '2026-12-01');
  await page.fill('#m_desc', 'Chaves');
  await page.click('#msave');
  await expect(page.locator('#b-t')).toHaveText('Deve');
  await page.click('#iback');
  const doors = page.locator('#trows .door[data-s=no]', { hasText: 'Diana Quintas Valente' });
  await expect(doors).toHaveCount(2);
  await expect(doors.locator('.bad')).toHaveCount(1);
  await expect(doors.first()).toContainText('ver R/C Esq.');
});

test('a big building can be searched and filtered by floor', async ({ page }) => {
  await open(page, 'p-demo-3');
  await expect(page.locator('#tfloor option')).toHaveCount(11);
  await page.selectOption('#tfloor', '9');
  await expect.poll(async () => (await floors(page)).length).toBe(1);
  await expect(page.locator('#trows .door')).toHaveCount(3);
  await page.fill('#tq', 'Ana Ramos');
  await expect(page.locator('#trows .name')).toHaveText(['Ana Ramos Oliveira']);
  await page.fill('#tq', 'ninguém');
  await expect(page.locator('#tnone')).toHaveText('Nenhum proprietário corresponde à pesquisa.');
  // Another building starts with no filter.
  await page.goto('/#p-demo-2');
  await expect(page.locator('#trows .door')).not.toHaveCount(0);
  await expect(page.locator('#tq')).toHaveValue('');
});

test('without a fee it says so, and the shares appear while they do not add up', async ({ page }) => {
  await newOwner(page);
  await page.click('#iback');
  await expect(page.locator('#trows .door')).toContainText('Sem quota');
  await expect(page.locator('#trows .door')).toContainText('Sem permilagem');
  await expect(page.locator('#omsg')).toBeVisible();
});

test('nothing is cut off on a phone, with three homes on each floor', async ({ page }) => {
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page, 'p-demo-3');
    for (const box of await page.locator('#trows .door').evaluateAll(all => all.map(d => ({ over: d.scrollWidth - d.clientWidth, right: d.getBoundingClientRect().right })))) {
      expect(box.over).toBeLessThanOrEqual(1);
      expect(box.right).toBeLessThanOrEqual(width);
    }
  }
});

test('shops and basements keep their own row, and the same floor written in two ways is one row', async ({ page }) => {
  await emptyBuilding(page);
  await addHomes(page, [['Casa 1A', '1.º', 'Esquerdo'], ['Casa 1B', '1', 'Direito'], ['Loja 01', 'Loja 1', ''], ['Casa C1', 'Cave', ''], ['Casa G1', 'Garagem', ''], ['Casa SO', 'Sótão', ''], ['Casa ZZ', 'Anexo', '']]);
  await expect.poll(() => floors(page)).toEqual(['Sótão: Casa SO', '1.º: Casa 1A | Casa 1B', 'R/C: Ana Teste', 'Loja 1: Loja 01', 'Anexo: Casa ZZ', 'Cave: Casa C1', 'Garagem: Casa G1']);
});

test('a tall building with few homes has a floor filter that can be seen', async ({ page }) => {
  await emptyBuilding(page);
  await addHomes(page, ['1', '2', '3', '4', '5', '6'].map(n => ['Casa 0' + n, n, 'Direito']));
  await expect(page.locator('#tq')).toBeHidden();
  expect((await page.locator('#tfloor').boundingBox()).width).toBeGreaterThan(100);
});

test('a search never leaves a debt without its amount', async ({ page }) => {
  await open(page, 'i-demo-3-28');
  await page.click('#iedit');
  await page.click('#t_mais');
  await page.fill('#tf1a', 'ZZ');
  await page.fill('#tf1b', 'Cave');
  await page.click('#tsave');
  await expect(page.locator('#tdlg')).toBeHidden();
  await page.click('#iback');
  const mine = page.locator('#trows .door', { hasText: 'Ana Ramos Oliveira' });
  await expect(mine).toHaveCount(2);
  await expect(mine.last()).toContainText('ver 9.º Dto.');
  await page.fill('#tq', 'cave');
  await expect(mine).toHaveCount(1);
  await expect(mine).toContainText('64,54');
});

test('a debt that is shown on another home says so in full, even on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page, 'p-demo-1');
  // The form asks for the unit, so this message only appears with imported data.
  const other = page.locator('#trows .door').first();
  await other.locator('.v').evaluate(v => (v.innerHTML = '<small>Valor na outra fração</small>'));
  expect(await other.evaluate(d => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1);
  const [text, door] = [await other.locator('.v small').boundingBox(), await other.boundingBox()];
  expect(text.x + text.width).toBeLessThanOrEqual(door.x + door.width);
});
  await expect(other).toHaveCount(1);
  expect(await other.evaluate(d => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1);
});

test('nothing on the pages mentions a demonstration', async ({ page }) => {
  await open(page);
  for (const language of ['pt', 'en']) {
    await setLanguage(page, language);
    for (const hash of ['inicio', 'predios', 'p-demo-1', 'i-demo-1-2', 'importar', 'emails', 'definicoes', 'ajuda', 'entrar']) {
      await page.goto('/#' + hash);
      const text = await page.locator('main').evaluate(el => el.textContent.replace(/@media[^}]*}|{[^}]*}/g, ''));
      expect(text, hash).not.toMatch(/demonstraç|\bdemo\b|‰/i);
    }
  }
});
