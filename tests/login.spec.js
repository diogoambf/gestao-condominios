const { test, expect } = require('@playwright/test');

test('only the ways to sign in that really work are shown', async ({ page }) => {
  await page.goto('/#entrar');
  await expect(page.getByRole('button', { name: 'Receber link de acesso por email' })).toBeEnabled();
  await expect(page.locator('#l-google')).toBeHidden();
  await expect(page.locator('.ou')).toBeHidden();
  await expect(page.locator('#l-msg')).toBeHidden();
});

test('the help page does not mention a way to sign in that is not there', async ({ page }) => {
  await page.goto('/#ajuda');
  const help = page.locator('#v-ajuda');
  await expect(help).toContainText('Recebes um link por email, sem palavra-passe.');
  await expect(help).not.toContainText('conta Google');
});
