const base = require('@playwright/test');
const fs = require('fs');
const { expect } = base;

// The tests run on a fixed day, so amounts and dates never depend on when they run.
const TODAY = '2026-12-23';

const test = base.test.extend({
  today: [TODAY, { option: true }],
  // Any script error, console error or request to another site fails the test.
  page: async ({ page, today, baseURL }, use) => {
    const problems = [];
    page.on('pageerror', e => problems.push('script error: ' + e.message));
    page.on('console', m => m.type() === 'error' && problems.push('console: ' + m.text()));
    page.on('request', r => {
      if (/^https?:/.test(r.url()) && !r.url().startsWith(baseURL)) problems.push('outside request: ' + r.url());
    });
    await page.clock.setFixedTime(new Date(today + 'T12:00:00Z'));
    await use(page);
    expect(problems).toEqual([]);
  },
});

const open = async (page, hash = '') => {
  await page.goto('/' + (hash && '#' + hash));
  await expect(page.locator('#sum')).not.toHaveText(/A carregar|Loading/);
};

/** Creates an empty building with one owner, and opens the owner's page. */
async function newOwner(page, { building = 'Prédio Teste', name = 'Ana Teste', email = 'ana@teste.pt' } = {}) {
  await open(page, 'predios');
  await page.click('#add');
  await page.fill('#nome', building);
  await page.fill('#morada', 'Rua Um');
  await page.fill('#localidade', 'Lisboa');
  await page.fill('#fracoes', '2');
  await page.fill('#pisos', '1');
  await page.click('#save');
  await page.locator('#rows .name', { hasText: building }).click();
  await addOwner(page, { name, email, unit: 'A' });
  await page.locator('#trows .name', { hasText: name }).click();
  await expect(page.locator('#in')).toHaveText(name);
}

async function addOwner(page, { name, email, unit }) {
  await page.click('#tadd');
  await page.fill('#t_nome', name);
  await page.fill('#tf0a', unit);
  await page.fill('#t_email', email);
  await page.click('#tsave');
  await expect(page.locator('#tdlg')).toBeHidden();
}

async function setFee(page, value, from, day = 8) {
  await page.click('#n-quota');
  await page.fill('#q_valor', value);
  await page.fill('#q_dia', String(day));
  await page.selectOption('#q_desde', from);
  await page.click('#qsave');
  await expect(page.locator('#qdlg')).toBeHidden();
}

async function pay(page, value, date) {
  await page.click('#b-pay');
  await page.fill('#m_valor', value);
  if (date) await page.fill('#m_data', date);
  await page.click('#msave');
  await expect(page.locator('#mdlg')).toBeHidden();
}

/** Checks the balance shown on the owner's page: title and amount. */
async function expectBalance(page, title, amount) {
  await expect(page.locator('#b-t')).toHaveText(title);
  await expect(page.locator('#b-v')).toHaveText(amount);
}

async function download(page, action) {
  const [file] = await Promise.all([page.waitForEvent('download'), action()]);
  return { name: file.suggestedFilename(), data: fs.readFileSync(await file.path()) };
}

async function pdfText(data) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await getDocument({ data: new Uint8Array(data), verbosity: 0 }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const content = await (await pdf.getPage(i)).getTextContent();
    pages.push(content.items.map(x => x.str).join(' '));
  }
  return pages.join(' ').replace(/\s+/g, ' ');
}

/** The language buttons are in Definições; this presses them from any page. */
const setLanguage = (page, language) => page.evaluate(l => document.getElementById('l-' + l).click(), language);

module.exports = { test, expect, open, setLanguage, newOwner, addOwner, setFee, pay, expectBalance, download, pdfText };
