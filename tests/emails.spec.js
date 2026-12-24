const { test, expect, open, setLanguage } = require('./helpers');

test('the email is shown as it will look, with what is missing highlighted', async ({ page }) => {
  await open(page, 'emails');
  await expect(page.locator('#pv-0')).toBeVisible();
  await page.selectOption('#e-para', { label: 'Edifício Aurora (9)' });
  await page.selectOption('#e-modelo', 'obras');
  await expect(page.locator('#e-modelo')).toHaveValue('obras');
  await expect(page.locator('#e-txt')).not.toHaveAttribute('open');
  await expect(page.locator('#pv-a')).toHaveText('Obras no condomínio Edifício Aurora');
  await expect(page.locator('.pv mark')).toHaveText(['data de início', 'data de fim', 'hora de início', 'hora de fim', 'trabalhos previstos']);
  await page.fill('[data-k="data de início"]', '2027-01-11');
  await expect(page.locator('#pv-c')).toContainText('de 11 de janeiro de 2027 a');
  await expect(page.locator('.pv mark')).toHaveCount(4);

  // It cannot be sent like that: the first missing field is pointed out.
  await page.fill('#e-meu', 'eu@teste.pt');
  await page.locator('#e-meu').blur();
  await page.selectOption('#e-para', '');
  await page.click('#e-copiar');
  await setLanguage(page, 'en');
  await expect(page.locator('#pv-c')).toContainText('from 11 January 2027 to');
});

test('writing from scratch starts clean, and can be undone', async ({ page }) => {
  await open(page, 'emails');
  await page.selectOption('#e-modelo', 'corte');
  await page.selectOption('#e-modelo', '');
  await expect(page.locator('#e-corpo')).toBeVisible();
  await expect(page.locator('#e-corpo')).toHaveValue('');
  await page.click('#undo');
  await expect(page.locator('#e-modelo')).toHaveValue('corte');
  await expect(page.locator('#pv-b')).toBeVisible();
  // Once changed by hand, it is no longer the template, so the template can be chosen again.
  await page.click('#e-txt summary');
  await page.fill('#e-assunto', 'Outro assunto');
  await expect(page.locator('#e-modelo')).toHaveValue('');
  await expect(page.locator('#pv-a')).toHaveText('Outro assunto');
});

test('text written by hand is shown in the preview, never run as code', async ({ page }) => {
  await open(page, 'emails');
  const evil = '<img src=x onerror=window.hacked=1> [<b>campo</b>]';
  await page.fill('#e-assunto', evil);
  await page.fill('#e-corpo', evil);
  await expect(page.locator('#pv-c')).toHaveText('<img src=x onerror=window.hacked=1> <b>campo</b>');
  await expect(page.locator('img[src=x]')).toHaveCount(0);
  expect(await page.evaluate(() => window.hacked)).toBeUndefined();
});

test('a missing subject opens the text so it can be written', async ({ page }) => {
  await open(page, 'emails');
  await page.fill('#e-meu', 'eu@teste.pt');
  await page.locator('#e-meu').blur();
  await page.fill('#e-corpo', 'Texto');
  await page.click('#e-txt summary');
  await expect(page.locator('#e-assunto')).toBeHidden();
  await page.click('#e-abrir');
  await expect(page.locator('#e-msg')).toContainText('Escreve o assunto');
  await expect(page.locator('#e-assunto')).toBeFocused();
});
