const { AxeBuilder } = require('@axe-core/playwright');
const { test, expect, open, setLanguage } = require('./helpers');

const PAGES = ['inicio', 'predios', 'p-demo-1', 'i-demo-1-2', 'pagamentos-demo-1', 'dividas', 'importar', 'emails', 'definicoes', 'ajuda', 'entrar'];

test('the site starts with the sample data', async ({ page }) => {
  await open(page);
  await expect(page.locator('#home-n')).toHaveText('3 prédios, 53 proprietários');
});

test('for now, changes disappear on reload', async ({ page }) => {
  await open(page, 'i-demo-1-2');
  const before = await page.locator('#b-v').innerText();
  await page.click('#b-pay');
  await page.click('#msave');
  await expect(page.locator('#b-v')).not.toHaveText(before);
  await page.reload();
  await expect(page.locator('#b-v')).toHaveText(before);
});

test('while changes are not saved, every page says so', async ({ page }) => {
  await open(page);
  for (const hash of PAGES) {
    await page.goto('/#' + hash);
    await expect(page.locator('#nosave')).toBeVisible();
  }
  await expect(page.locator('#nosave')).toHaveText('As alterações ainda não ficam guardadas. Guardar uma cópia');
  await page.click('#nosave a');
  await expect(page.locator('#bk-get')).toBeVisible();
});

test('opening a page moves the keyboard and screen reader to its title', async ({ page }) => {
  await open(page, 'predios');
  await page.locator('#rows .name').first().press('Enter');
  await expect(page.locator('#pn')).toBeFocused();
  await page.locator('#trows .name').first().press('Enter');
  await expect(page.locator('#in')).toBeFocused();
});

test('the menus change to English', async ({ page }) => {
  await open(page);
  await setLanguage(page, 'en');
  await expect(page.locator('nav a')).toHaveText(['Home', 'Buildings', 'Emails', 'Help']);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

/** Visible text smaller than 16 px. */
const smallText = page =>
  page.evaluate(() => {
    const found = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement;
      if (!walk.currentNode.data.trim() || !el.checkVisibility() || el.closest('script, style')) continue;
      if (parseFloat(getComputedStyle(el).fontSize) < 16) found.push(walk.currentNode.data.trim());
    }
    return found;
  });

for (const hash of PAGES) {
  test(`${hash}: readable, in both themes and languages`, async ({ page }) => {
    await open(page, hash);
    for (const language of ['pt', 'en']) {
      await setLanguage(page, language);
      expect(await smallText(page), 'text below 16 px').toEqual([]);
    }
    await page.mouse.move(0, 0); // so that no button is measured in its hover colour
    for (const theme of ['light', 'dark']) {
      await page.evaluate(m => (document.documentElement.dataset.mode = m), theme);
      const { violations } = await new AxeBuilder({ page })
        .options({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] }, rules: { 'color-contrast-enhanced': { enabled: true } } })
        .analyze();
      const summary = violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
      expect(summary, theme + ' theme').toEqual([]);
    }
  });

  test(`${hash}: fits a small phone, even with the largest text`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page, hash);
    // Someone who sets a larger text size in the browser or phone.
    for (const language of ['en', 'pt']) {
      await setLanguage(page, language);
      expect(await smallText(page), 'text below 16 px on a phone').toEqual([]);
    }
    // The menu stays on one row on ordinary phones.
    await page.setViewportSize({ width: 360, height: 700 });
    expect((await page.locator('nav').boundingBox()).height).toBeLessThan(80);
    await page.setViewportSize({ width: 320, height: 700 });
    for (const size of ['100%', '128%']) {
      await page.evaluate(s => (document.documentElement.style.fontSize = s), size);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      // At the end of the page, the menu does not cover the last line.
      const [end, menu] = await page.evaluate(() => {
        scrollTo(0, document.body.scrollHeight);
        const main = document.querySelector('main');
        return [main.getBoundingClientRect().bottom - parseFloat(getComputedStyle(main).paddingBottom), document.querySelector('nav').getBoundingClientRect().top];
      });
      expect(end).toBeLessThanOrEqual(menu);
    }
  });
}
