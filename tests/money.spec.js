const { test, expect, open, newOwner, setFee, pay, expectBalance, setLanguage } = require('./helpers');

test.describe('debts and payments', () => {
  test.beforeEach(({ page }) => newOwner(page));

  test('three unpaid fees of 50 € make a debt of 150 €', async ({ page }) => {
    await setFee(page, '50,00', '2026-10');
    await expectBalance(page, 'Em dívida', '150,00 €');
    await expect(page.locator('#b-d')).toContainText('3 pagamentos em atraso');
  });

  test('a partial payment lowers the debt, oldest fee first', async ({ page }) => {
    await setFee(page, '50,00', '2026-10');
    await pay(page, '80,00');
    await expectBalance(page, 'Em dívida', '70,00 €');
    await expect(page.locator('#year li')).toContainText(['paga', 'parcial', 'em falta']);
  });

  test('paying too much becomes credit and lowers the next fee', async ({ page }) => {
    await setFee(page, '50,00', '2026-10');
    await pay(page, '180,00');
    await expectBalance(page, 'Crédito a favor', '30,00 €');
    await expect(page.locator('#n-v')).toHaveText('8 de janeiro de 2027');
    await expect(page.locator('#n-d')).toContainText('20,00 €');
  });

  test('cents add up exactly', async ({ page }) => {
    await setFee(page, '33,33', '2026-10');
    await expectBalance(page, 'Em dívida', '99,99 €');
    await pay(page, '0,10');
    await pay(page, '0,20');
    await expectBalance(page, 'Em dívida', '99,69 €');
  });

  test('a new fee does not change past months', async ({ page }) => {
    await setFee(page, '50,00', '2026-10');
    await setFee(page, '60,00', '2027-01', 20);
    // Wait for the new fee to show before checking that the old debt stayed the same.
    await expect(page.locator('#n-v')).toHaveText('20 de janeiro de 2027');
    await expect(page.locator('#n-d')).toContainText('60,00 €');
    await expectBalance(page, 'Em dívida', '150,00 €');
    await expect(page.locator('#b-d')).toContainText('o mais antigo há 76 dias');
  });

  test('an extra charge counts once it is overdue', async ({ page }) => {
    await setFee(page, '50,00', '2026-12');
    await page.click('#b-extra');
    await page.fill('#m_valor', '1.234,56');
    await page.fill('#m_data', '2026-12-10');
    await page.fill('#m_desc', 'Obras');
    await page.click('#msave');
    await expect(page.locator('#b-v')).toHaveText('1284,56 €');
  });

  test('removing a payment asks first and can be undone', async ({ page }) => {
    await setFee(page, '50,00', '2026-12');
    await pay(page, '50,00');
    await expectBalance(page, 'Saldo', 'Em dia');

    const remove = page.locator('#mrows [data-m]');
    await remove.click();
    await page.click('#c-no');
    await expectBalance(page, 'Saldo', 'Em dia');

    await remove.click();
    await page.click('#c-ok');
    await expectBalance(page, 'Em dívida', '50,00 €');
    await page.click('#undo');
    await expectBalance(page, 'Saldo', 'Em dia');
  });

  test('the total paid in 12 months leaves out the same day last year', async ({ page }) => {
    await pay(page, '10,00', '2025-12-23');
    await pay(page, '20,00', '2025-12-24');
    await pay(page, '40,00');
    await expect(page.locator('#ifacts')).toContainText('Total pago em 12 meses60,00');
  });

  test('wrong amounts and future payments are refused', async ({ page }) => {
    await page.click('#b-pay');
    for (const value of ['0', '-5', 'abc', '1,2,3']) {
      await page.fill('#m_valor', value);
      await page.click('#msave');
      await expect(page.locator('#mmsg')).toContainText('valor maior do que zero');
    }
    await page.fill('#m_valor', '10');
    await page.fill('#m_data', '2026-12-24');
    await page.click('#msave');
    await expect(page.locator('#mmsg')).toContainText('não pode ser no futuro');
  });
});

test.describe('on the due date', () => {
  test.use({ today: '2026-12-08' });
  test('a fee due today is not overdue yet', async ({ page }) => {
    await newOwner(page);
    await setFee(page, '50,00', '2026-12');
    await expectBalance(page, 'Saldo', 'Em dia');
    await expect(page.locator('#n-d')).toContainText('Vence hoje');
  });
});

for (const [language, cases] of Object.entries({
  pt: { 500: '500,00 €', '35,5': '35,50 €', '1.234': '1234,00 €', '12345,6': '12 345,60 €', '0,05': '0,05 €' },
  en: { 500: '€500.00', 35.5: '€35.50', '1,234': '€1,234.00', '12345.6': '€12,345.60' },
})) {
  test(`euro fields show the full amount after leaving them (${language})`, async ({ page }) => {
    await newOwner(page);
    await setLanguage(page, language);
    await page.click('#n-quota');
    for (const [typed, shown] of Object.entries(cases)) {
      await page.fill('#q_valor', typed);
      await page.locator('#q_dia').focus();
      await expect(page.locator('#q_valor')).toHaveValue(shown.replace(/ /g, '\u00a0'));
      // Coming back shows only the number, and leaving again never changes the amount.
      await page.locator('#q_valor').focus();
      await expect(page.locator('#q_valor')).toHaveValue(/^[\d.,]+$/);
      await page.locator('#q_dia').focus();
      await expect(page.locator('#q_valor')).toHaveValue(shown.replace(/ /g, '\u00a0'));
    }
    // Coming back with the Tab key and typing replaces the old amount.
    await page.fill('#q_valor', '20');
    await page.locator('#q_dia').focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.type('70');
    await page.keyboard.press('Tab');
    await expect(page.locator('#q_valor')).toHaveValue(language === 'pt' ? '70,00\u00a0€' : '€70.00');
    // What cannot be understood stays as it was typed.
    await page.fill('#q_valor', 'abc');
    await page.locator('#q_dia').focus();
    await expect(page.locator('#q_valor')).toHaveValue('abc');
  });
}

test('the amount shown after leaving the field is the amount saved', async ({ page }) => {
  await newOwner(page);
  await page.click('#b-extra');
  await page.fill('#m_valor', '12345,6');
  await page.fill('#m_desc', 'Obras');
  await expect(page.locator('#m_valor')).toHaveValue('12\u00a0345,60\u00a0€');
  await page.click('#msave');
  await expect(page.locator('#mrows')).toContainText('12 345,60 €');
});

test('the yearly budget is split by each owner’s share', async ({ page }) => {
  await open(page, 'p-demo-1');
  await page.click('#obtn');
  await page.fill('#o_valor', '3800');
  await page.fill('#o_res', '10');
  // (3800 € + 10%) / 12 months = 348,33 € a month; 101 ‰ of that is 35,18 € and 202 ‰ is 70,36 €. For 91 ‰ it is 31,698 €, rounded up.
  await expect(page.locator('#o_lista tr', { hasText: 'Rita Barros Gomes' })).toContainText('→ 35,18 €');
  await expect(page.locator('#o_lista tr', { hasText: 'Diana Quintas Valente' })).toContainText('→ 70,36 €');
  await expect(page.locator('#o_lista tr', { hasText: 'Diana Valente Duarte' })).toContainText('→ 31,70 €');
});

test('a reserve fund below the legal minimum has to be confirmed', async ({ page }) => {
  await open(page, 'p-demo-1');
  await page.click('#obtn');
  await page.fill('#o_res', '0');
  await page.click('#osave');
  await expect(page.locator('#cdlg')).toContainText('mínimo de 10%');
  await page.click('#c-no');
  await expect(page.locator('#odlg')).toBeVisible();
  await page.click('#osave');
  await page.click('#c-ok');
  await expect(page.locator('#tt')).toHaveText('Quotas atualizadas.');
});

for (const today of ['2027-01-01', '2027-01-31', '2028-02-29', '2027-12-31']) {
  test.describe('on ' + today, () => {
    test.use({ today });
    test('the total owed matches the buildings', async ({ page }) => {
      const cents = text => Number(text.replace(/[^\d]/g, ''));
      await open(page, 'dividas');
      const total = cents((await page.locator('#dv-s').innerText()).match(/[\d\s.]+,\d\d\s€/)[0]);
      let sum = 0;
      for (const id of [1, 2, 3]) {
        await page.goto('/#p-demo-' + id);
        await expect(page.locator('#v-predio')).toBeVisible();
        for (const debt of await page.locator('#trows span.bad').allInnerTexts()) sum += cents(debt);
      }
      expect(total).toBeGreaterThan(0);
      expect(sum).toBe(total);
    });
  });
}
