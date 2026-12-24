const { test, expect } = require('@playwright/test');

test('only the ways to sign in that really work are shown', async ({ page }) => {
  await page.goto('/#entrar');
  await expect(page.getByRole('button', { name: 'Receber link de acesso por email' })).toBeEnabled();
  await expect(page.locator('#l-google')).toBeHidden();
  await expect(page.locator('.ou')).toBeHidden();
  await expect(page.locator('#l-msg')).toBeHidden();
});
