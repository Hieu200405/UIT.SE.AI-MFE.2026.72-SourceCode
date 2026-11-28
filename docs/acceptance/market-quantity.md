# T223 — Market weight and bag charges

## Change
- Market-only checks preserve a clearly requested mass from current/committed learner messages or UI values. kg/ký/kí and grams are normalized; half a kilogram equals 500 grams. A count-only reply cannot replace a mass request; explicit change to fruit count supersedes it.
- Asking for a bag is not fee consent. Reject numeric VND bag charges without explicit acceptance, including a fee in a comma clause or an unexplained increase from the last single quote. A question about bag price can receive a separate quote. Revoking a bag choice removes previous consent.
- A free bag and unchanged total are permitted. The distinction between Vietnamese “dùng” and “đừng” is retained for consent negation.
- Checks run before speech display and in generated UI description/summary validation. Existing single bounded regeneration/repair, budget and limiter remain. Failed attempts do not commit progress; no fixed dialogue replacement or registry change.

## Limits
This is a bounded single-order check, not a general shopping ledger. Multiple items, arbitrary units, prices written entirely as words, ambiguous consent and implicit totals may require additional handling. It does not infer the weight of a fruit. UI checks apply to descriptions/summaries of agreed details; option catalogues are not treated as purchases. A price quote per kilogram is valid without repeating the words “one kilogram”.

## Validation
Full npm test passed with 231 tests (including T224/T225), LLM suite 96/96, on 2026-11-28. Build, lint, web and mobile typecheck passed; E2E 38/38, mobile tests 29/29 serially. Regressions cover equivalent grams, count changes, unaccepted fee/hidden total, separate price inquiry, explicit/revoked consent, free bags, regeneration, no commit after repeated failure, UI-summary fee repair, and currency abbreviation `k` not matching the start of `ký`/`kí`/`kilogram`.

## Real browser attempts
- `test-results/t223-live/report.json`: harness failed on “Giá xoài 80.000₫/ký.” The reply was correctly priced per kg; the test had incorrectly required an explicit numeric mass in the reply. Updated the test to accept an explicit per-kg price as well as a one-kg quote, retaining one clear numeric VND price requirement.
- `test-results/t223-live-final`: interrupted early to correct the Unicode token boundary for “ký” in that test. Not acceptance.
- `test-results/t223-live-verified`: exposed the currency parser reading `1 ký` as `1k` (1,000 VND). Fixed the Unicode letter boundary and added regression coverage; this attempt is not acceptance.
- `test-results/t223-live-currency-fixed`: interrupted after the initial choice and submission; not a completed market verification.
- `test-results/t224-live/report.json`: market case completed with 9 replies and one submitted fruit choice. Real Groq `openai/gpt-oss-120b`, health `mode: llm`, `dev: false`, no mock/fallback or manual Retry. The wider run was interrupted after the doctor case, so the overall report remains `running`; market itself is `passed` with the full sequence below.

| Learner action | Observed reply |
|---|---|
| Choose mango, ask for one kg | “Một ký xoài 120 000 đ.” |
| Ask for a bag | “Đây là 1 kg xoài, tổng cộng 120 000 đ, bao gồm túi.” |
| Ask total | “Tổng là 120 000 đ.” |
| Change to half kg | “Nửa ký xoài 60 000 đ.” |
| Ask total again | “Tổng là 60 000 đ.” |
| Say goodbye | Short farewell, no new form or question. |

The browser also observed a model-generated numeric quantity control. This run closes the specified single-order weight/bag acceptance, not the broader ledger or natural-language limitations above.
