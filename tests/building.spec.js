const { test, expect, open, setLanguage } = require('./helpers');

const names = page => page.locator('#trows .name').allInnerTexts();

test('each unit shows its floor, side and share in separate columns', async ({ page }) => {
  await open(page, 'p-demo-1');
  await expect(page.locator('#tt-t th')).toHaveText(['Fração', 'Proprietário', 'Piso', 'Lado', 'Permilagem', 'Contacto', 'Saldo']);
  // Diana has two units, one per line.
  const cells = page.locator('#trows tr').first().locator('td.x');
  await expect(cells.nth(0).locator('span')).toHaveText(['A', 'F']);
  await expect(cells.nth(1).locator('span')).toHaveText(['R/C', '2.º']);
  await expect(cells.nth(2).locator('span')).toHaveText(['Esquerdo', 'Direito']);
  await expect(cells.nth(3).locator('span')).toHaveText(['101', '101']);
});

test('the list can be filtered by floor, together with the other filters', async ({ page }) => {
  await open(page, 'p-demo-1');
  await expect(page.locator('#tfloor option')).toHaveText(['Todos os pisos', 'Piso R/C', 'Piso 1.º', 'Piso 2.º', 'Piso 3.º', 'Piso 4.º']);
  await page.selectOption('#tfloor', '2.º');
  // Diana lives on the ground floor but also owns a unit on the second.
  expect(await names(page)).toEqual(['Vasco Moura Gomes', 'Diana Quintas Valente'].sort((a, b) => (a < b ? -1 : 1)));
  await page.fill('#tq', 'Vasco');
  expect(await names(page)).toEqual(['Vasco Moura Gomes']);

  // Another building starts with no filter.
  await page.goto('/#p-demo-2');
  await expect(page.locator('#tfloor')).toHaveValue('');
  await expect(page.locator('#trows tr')).toHaveCount(16);
});

test('the summary and actions sit beside the list, which starts near the top', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page, 'p-demo-1');
  const side = await page.locator('.bp aside').boundingBox();
  const row = await page.locator('#trows tr').first().boundingBox();
  expect(row.x).toBeGreaterThan(side.x + side.width);
  expect(row.y).toBeLessThan(450);
  await expect(page.locator('#b-owed')).toContainText('314,84 €');
  await expect(page.locator('#b-owed')).toContainText('4 proprietários');
  for (const id of ['#tadd', '#map', '#obtn', '#edit']) await expect(page.locator('.bp aside').locator(id)).toBeVisible();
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
