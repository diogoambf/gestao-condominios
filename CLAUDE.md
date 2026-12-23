# Gestão de Condomínios

Web app for condominium administrators, used by people aged 30 to 70. Static site on GitHub Pages: whatever lands in `main` is public within minutes.

## Languages

- Conversation, commits, pull requests and reviews: English.
- The site itself: Portuguese (Portugal) first, with an English translation in `EN`.

## How it is built

- Everything is in `index.html` (HTML, CSS and one script), with no build step. Libraries are in `vendor/`: do not edit them or review them line by line.
- `DEMO` set to `true`: fictional data in memory. With login: Supabase, with the access rules in `supabase/esquema.sql`.
- Money is always an integer, in cents. Dates are `YYYY-MM-DD` text.
- `ledger()` works out debts, credits and the next payment. The owner page, lists, receipts and payment map depend on it.
- To change saved data, use `edit(path, fn)` or `savePay()`: they start from the newest version, so nothing saved on another device is lost. Use `db.doc(path).set()` only for new records.
- After changing the script, run `python3 ferramentas/atualizar-csp.py`. Without it, the public site stops working.

## How we work

Each change goes in its own branch and pull request. Nothing is pushed directly to `main`. Merging is the project owner's decision.

Run `npm test` before opening a pull request (first time: `npm ci` and `npx playwright install chromium`). The same tests run on every pull request. A bug fix or a new rule about money, receipts or privacy comes with a test. Do not loosen a test to make it pass.

## Bugs: critical or non-critical

A bug is anything that does not work, or does not read, as it should. Ask two questions:

1. **Can the person still finish what they came to do?** If not, and there is no other way to do it in the app, it is **critical**. Example: the Excel file cannot be imported.
2. **Can it do harm without the person noticing?** Wrong amounts, one person's data shown to another, lost data or a repeated receipt number are always **critical**, even if every button works.

Everything else is **non-critical**: a typo, or a missing button when there is another easy way. Example: a link back to the home page is missing, but the icon at the top left still goes there.

Another way only counts if people aged 30 to 70 would find it without help. If in doubt between the two, treat it as critical and say why.

What people come to do: see their buildings and who owes money; add, edit or remove buildings and owners; import from Excel; record payments and charges; set fees; download receipts and payment maps; send emails; save and restore a backup; sign in.

Critical bugs are fixed before merging, with a test. Non-critical bugs do not hold up a merge, but are written down so they are not forgotten.

## Code review

What to look for, in order of importance:

1. **Site down:** outdated CSP `sha256` (check whether the script changed and the hash did not), or an error that stops the site from starting.
2. **Wrong money:** incorrect debts, fees, receipts or payment map; rounding; changes that alter past months; repeated receipt numbers.
3. **Exposed data:** one person's debt or contact details shown or sent to another; looser Supabase rules; keys, emails or real data in the code (the repository is public).
4. **Injected code:** text from users, Excel or the database put into `innerHTML` without `esc()`.
5. **Lost data:** removing without confirmation, overwriting, or a new format that cannot read old data.
6. **Language:** new Portuguese text with no translation in `EN`.
7. **Readability:** text below 16 px, contrast below 7:1, content cut off at 320 px or with larger text.
