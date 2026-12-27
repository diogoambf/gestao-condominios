const { test, expect, open, newOwner, setFee, pay, setLanguage } = require('./helpers');

test('the owner page shows each month by colour, and says in words what is owed', async ({ page }) => {
  await open(page, 'i-demo-1-2');
  await newOwner(page);
  await setFee(page, '50,00', '2026-10');
  await expect(page.locator('#b-d')).toHaveText('3 pagamentos em atraso, o mais antigo há 76 dias');
  await pay(page, '80,00');
  await expect(page.locator('#bal')).toHaveText('Deve 70,00 €');
  await expect(page.locator('#b-d')).toHaveText('Novembro e dezembro');
  // The words are there only for screen readers.
  await expect(page.locator('#year li')).toHaveText(['out paga', 'nov parcial', 'dez em falta']);
  for (const word of await page.locator('#year .vh').all()) expect((await word.boundingBox()).width).toBeLessThanOrEqual(1);
  const colours = await page.locator('#year i').evaluateAll(all => all.map(i => getComputedStyle(i).backgroundColor));
  expect(new Set(colours).size).toBe(3);
  await pay(page, '70,00');
  await expect(page.locator('#bal')).toHaveText('Em dia');
  await expect(page.locator('#b-d')).toHaveText('Próximo pagamento: 8 de janeiro de 2027, 50,00 €');
  await expect(page.locator('#b-mail')).toBeHidden();
});

test('contacts and the fee are always in view, and the rest is one click away', async ({ page }) => {
  await open(page, 'i-demo-1-2');
  await expect(page.locator('#icon a').first()).toHaveAttribute('href', /^tel:900\d{6}$/);
  await expect(page.locator('#icon a').last()).toHaveAttribute('href', /^mailto:.+@example\.com$/);
  await expect(page.locator('#iq')).toHaveText(/^Quota de .+\s€, no dia 8 de cada mês$/);
  await expect(page.locator('#ifacts')).toBeHidden();
  await page.click('.who summary');
  await expect(page.locator('#ifacts')).toContainText('Total pago em 12 meses');
  await expect(page.locator('#ifacts')).toContainText('Permilagem');
  await setLanguage(page, 'en');
  await page.goto('/#i-demo-1-2');
  await expect(page.locator('#iq')).toHaveText(/^Fee of .+, on day 8 of each month$/);
});

test('an email cannot add anything to the link that opens a message', async ({ page }) => {
  await newOwner(page, { email: 'ana?bcc=rui@teste.pt' });
  await expect(page.locator('#icon a')).toHaveAttribute('href', 'mailto:ana%3Fbcc%3Drui@teste.pt');
});

test('a fee that starts later says from when', async ({ page }) => {
  await newOwner(page);
  await setFee(page, '50,00', '2027-01');
  await expect(page.locator('#iq')).toHaveText(/^Quota de 50,00\s€, no dia 8 de cada mês, a partir de janeiro de 2027$/);
});

test('an unpaid extra charge is pointed out in the list, since the months cannot show it', async ({ page }) => {
  await newOwner(page);
  await setFee(page, '50,00', '2026-10');
  await page.click('#b-extra');
  await page.fill('#m_valor', '30,00');
  await page.fill('#m_data', '2026-11-20');
  await page.fill('#m_desc', 'Pintura');
  await page.click('#msave');
  await expect(page.locator('#mrows tr', { hasText: 'Pintura' })).toContainText('Falta pagar 30,00');
  await expect(page.locator('#mrows tr', { hasText: 'Quota de dezembro' })).not.toContainText('Falta pagar');
});

test('the latest receipt is in view even after many unpaid months', async ({ page }) => {
  await newOwner(page);
  await setFee(page, '50,00', '2026-01');
  await page.click('#b-pay');
  await page.fill('#m_valor', '50,00');
  await page.fill('#m_data', '2026-01-10');
  await page.click('#msave');
  await expect(page.locator('#mrows tr')).toHaveCount(12);
  await expect(page.locator('#mrows .rec')).toBeVisible();
  await expect(page.locator('#mall')).toBeVisible();
});

test('the plate shows the floor and side, and is left out when they are not known', async ({ page }) => {
  await open(page, 'i-demo-3-28');
  await expect(page.locator('#ipl')).toHaveText('9.º Dto.');
  await expect(page.locator('#ia')).toHaveText('Fração AD');
  await newOwner(page);
  await expect(page.locator('#in')).toBeVisible();
  await expect(page.locator('#ipl')).toBeHidden();
});

test('a very long floor name stays inside a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await open(page, 'i-demo-3-28');
  await page.addStyleTag({ content: 'html{font-size:150%}' });
  await page.locator('#ipl span').evaluate(span => (span.textContent = 'Sobrelojaintermédiadoedifícioprincipal Dto.'));
  const box = await page.locator('#ipl').boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(320);
});
