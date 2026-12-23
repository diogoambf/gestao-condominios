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
- After changing the script, run `python3 ferramentas/atualizar-csp.py`. Without it, the public site stops working.

## How we work

Each change goes in its own branch and pull request. Nothing is pushed directly to `main`. Merging is the project owner's decision.

Run `npm test` before opening a pull request (first time: `npm ci` and `npx playwright install chromium`). The same tests run on every pull request. A bug fix or a new rule about money, receipts or privacy comes with a test. Do not loosen a test to make it pass.

## Code review

In order of importance:

1. **Site down:** outdated CSP `sha256` (check whether the script changed and the hash did not), or an error that stops the site from starting.
2. **Wrong money:** incorrect debts, fees, receipts or payment map; rounding; changes that alter past months; repeated receipt numbers.
3. **Exposed data:** one person's debt or contact details shown or sent to another; looser Supabase rules; keys, emails or real data in the code (the repository is public).
4. **Injected code:** text from users, Excel or the database put into `innerHTML` without `esc()`.
5. **Lost data:** removing without confirmation, overwriting, or a new format that cannot read old data.
6. **Language:** new Portuguese text with no translation in `EN`.
7. **Readability:** text below 16 px, contrast below 7:1, content cut off at 320 px or with larger text.
