# T224/T225 — Adaptive interactive Agent across scenarios

## Scope
Keep one closed `scenario_form` registry and let the model choose whether UI helps. Expand the vocabulary with multiple choices and bounded numbers, alongside existing choices/comparisons/free text. Purpose describes the interaction (clarify, compare, prepare, practice, review), not a forced workflow. Help text explains the decision; previews remain unsent until the learner submits.

All 8 scenario IDs share this pipeline. Role-specific guidance changes the language and useful capabilities, not a predetermined sequence of forms. Spoken Vietnamese should be direct and context-appropriate; rule-based address terms and controlled culture data remain authoritative.

## Safety and correctness
Multi selections are typed arrays validated against offered choices/counts. Number strings are validated against model-declared bounded min/max/step; unit metadata travels with submitted values. Unknown/invalid UI is rejected through existing repair/fallback. No arbitrary HTML, new dependency or direct provider call from a Remote. Mobile does not opt into generated forms; compatibility checks are required.

Preserve T223 weight/bag fixes. Banking-service choices must not be misclassified as checkout; “dùng thẻ” must not be read as “đừng”.

## Verification
2026-11-28: full `npm test` passed 231/231 (contract 25, Facade 25, LLM 96, address rules 20). Build, architecture/CSS lint, web and mobile typecheck passed. Contract regressions also reject array/null purpose and null selection-count bounds. Native number input accepts `.5`, leading zeros and exponent notation while editing, then canonicalizes at blur/submission; bounds and step remain authoritative. Unit/range descriptions are linked for assistive technology.

Playwright passed 38/38 cases: the existing 28 plus eight scenario capability checks and two validation/Retry checks. Its provider is explicitly test-only; this proves registry and transport behavior, not model quality. The tests exercise the 390px viewport, keyboard controls, min/max/step, selection count, typed payloads, previews, receipts and Retry without duplicate submissions. Screenshots: `test-results/adaptive-controls-{desktop,mobile}.png` (fixture, not model output). Mobile Jest passed 29/29 with `--runInBand`; the earlier parallel run had one ProfileScreen timeout during concurrent startup, with no mobile code change between runs.

Live Groq evidence is recorded below. Supporting eight scenarios does not prove every possible conversation, and naturalness is not fully covered by text heuristics. Prompt guidance keeps full noun phrases and app-provided address terms; it is not a grammar or pronoun validator. Market-only repair instructions stay out of other roles; a regression exercises both dialogue recovery and UI repair across all eight scenarios.

## Live findings and fixes
- `test-results/t224-live/report.json`: market completed 9 replies with correct 120,000 VND/kg → 60,000 VND/half-kg totals and no bag surcharge. See `market-quantity.md`. Renting generated and accepted a room choice; doctor later failed, and the overall run was interrupted.
- `test-results/t224-live-final/report.json`: visa generated a multi-choice card and continued from the submitted topic. Renting failed schema after repair; doctor/weddings/street_food hit provider 429; banking gave a valid text-only choice, so generated-UI coverage was not exercised. The run was interrupted rather than reported as a full pass.
- Local diagnosis reproduced `helpText` incorrectly placed at the root. Prompt now uses a valid choice example and explicit root/nested key locations; repair explains how to move useful help into the relevant field or omit it. Schema remains strict, with a regression proving one repair and preserving speech/choices.
- Recheck runs are paced at 35–45 seconds. Opt-in `LIVE_RETRY_RATE_LIMIT=1` clicks the real browser Retry once after the displayed cooldown and records that action in the report. It does not retry schema errors or change production retry policy. If a valid text-only reply leaves UI coverage untested, the learner explicitly asks for an interactive choice; model still chooses its fields and controls. Multi-choice submission exercises two choices where the form permits them.
- `test-results/t224-live-recheck/report.json`: renting, doctor, weddings and neighbors completed their generated-UI submissions. Doctor combined two selected symptoms with a numeric duration and used all three values in its reply. Banking passed the UI mechanics but invented a 0/10,000 VND tariff, so it was not accepted as content evidence. Street food failed a repeated-question gate despite the learner explicitly asking for help choosing; both findings were fixed and received regression tests.
- Banking fee validation now compares explicit numeric VND fees with learner-supplied practice values only, before speech display, partial-stream flush and UI emission. Previous assistant quotes do not establish evidence. It uses the existing bounded recovery. Requested choice reopening is allowed after payment/answered-topic checks, so it does not authorize unsolicited payment or re-asking known quantity.
- `test-results/t225-final/report.json` was interrupted after the initial banking choice; not completed acceptance. The continuation uses `test-results/t225-delivery/report.json`, with additional turns for unknown fees and an explicitly supplied fictional 10,000 VND fee.

## Completed browser evidence (2026-11-28)
Real Edge → Host → Facade → Groq `openai/gpt-oss-120b`; health `mode: llm`, `dev: false`, fallback disabled. No fixture/provider interception in these runs. The following selected cases total **32 completed replies and 8 submitted model-generated forms**. This is accumulated coverage across recorded runs, not a claim that one uninterrupted all-scenario run passed.

| Scenario | Evidence directory under test-results | Replies | UI exercised / observed |
|---|---|---:|---|
| Renting | t224-live-recheck | 3 | Room choice with acknowledged selection |
| Market | t224-live | 9 | Fruit choice; numeric quantity; 1 kg → 0.5 kg, no bag surcharge |
| Doctor | t224-live-recheck | 3 | Two checkbox selections + numeric duration; reply used both symptoms and duration |
| Visa | t224-live-final | 3 | Multi-choice practice topics, then continuation |
| Banking | t225-delivery | 5 | Practice-topic choice; unknown fee not invented; learner-supplied 10,000 VND retained |
| Weddings | t224-live-recheck | 3 | Practice greeting/decline choices and continuation |
| Street food | t225-delivery | 3 | Reopened dish choice + numeric servings/spice/dining; reply retained the selected order |
| Neighbors | t224-live-recheck | 3 | Small-talk topic choice and continuation |

Final two-case report `t225-delivery/report.json` is `passed`, with no visible errors or browser Retry. One UI-language repair occurred inside the existing bounded Facade path. Its banking replies included “Mình không có bảng phí cụ thể…” before any fee was supplied, then “Phí mở tài khoản là 10.000 đồng.” after the learner explicitly supplied the fictional amount. Street food completed with “Được, một bát phở bò không cay, ăn ở chỗ mình.”

Visuals inspected: `t224-live-recheck/doctor-ui.png`, `t224-live-final/visa-ui.png`, `t225-delivery/street_food-ui.png`, plus deterministic 390px control screenshots. The model chose different field compositions; no scenario-specific form catalogue was added.

## Known limits
Native Vietnamese fluency still needs human review: observed room descriptions such as “phòng một ngủ” and occasional generic follow-up questions can pass the narrow automated checks. Address terms are supplied by the rule engine but the model can still deviate in speech. Long-term quote memory remains bounded, and the currency parser does not recognize every wording such as bare “triệu”. These results do not establish cultural-content approval or universal dialogue correctness.

The banking check covers explicit numeric VND with fee/charge keywords, not word amounts, percentages, “free” claims or all bank conditions. Learner amounts are not a semantic fee schedule; a mixed fee/withdrawal sentence can be conservatively rejected. Provider quota remains external: earlier runs did receive 429 and schema errors. A passing recheck does not prove these can never recur.

Content acceptance remains open: in the final banking run the model also offered a “Select required documents” checklist with unverified document names. That checklist is observed UI behavior, **not an approved or verified bank requirement**. The numeric-fee fix does not validate documentary/legal requirements. Full native-language and professional-content review must not be marked complete from these technical tests.

Bổ sung T225: Facade nhận diện các nhãn checklist giấy tờ bắt buộc hoặc giấy tờ người học đang sở hữu trong UI ngân hàng. Khi gặp mẫu này, Facade dùng lượt sửa sẵn có để model chuyển sang câu hỏi luyện nói. Regression tái hiện thẻ “Select required documents”, kiểm tra chỉ gọi một lượt sửa và không phát checklist cũ. Phạm vi nhận diện dựa trên nhãn, chưa bao phủ mọi cách diễn đạt hoặc xác minh yêu cầu hồ sơ. Bản sửa này được kiểm chứng bằng provider kiểm thử qua Facade. Bằng chứng Groq phía trên thuộc lần chạy trước bản sửa.

Kiểm chứng bổ sung với Edge và Groq thật sau bản sửa. Ở lần kiểm tra hồ sơ đầu tiên, log Facade ghi nhận chặn checklist và gọi sửa. Lần sửa bị timeout. Ở lần chạy lại, sau khi chọn “Mở tài khoản” và đề nghị luyện hỏi về giấy tờ, Groq sinh thẻ “Choose a practice question” có ba câu hỏi tiếng Việt hoàn chỉnh. Web hiển thị ba lựa chọn và không hiển thị checklist hồ sơ trong lượt đó. Báo cáo và ảnh nằm trong `test-results/t225-paperwork-retry`.

Bản sửa timeout T225 dùng yêu cầu sinh một thẻ câu hỏi gọn cho trường hợp checklist hồ sơ. Nếu lượt sửa timeout, Facade hoàn tất bằng lời thoại và hướng dẫn tiếp tục chat. Regression mô phỏng timeout thật qua AbortSignal. Kiểm chứng Edge + Groq tại test-results/t225-repair-no-retry ghi nhận Facade chặn checklist, sửa thành thẻ câu hỏi và web hoàn tất với Retry tự động tắt, nhưng các lựa chọn lệch khỏi chủ đề hồ sơ. Đã thu hẹp yêu cầu sửa để bám giấy tờ của cùng dịch vụ và bổ sung điều kiện kiểm tra chủ đề trong kịch bản browser.

Lần kiểm tra sau với điều kiện chủ đề chặt hơn, test-results/t225-repair-paperwork-final, hoàn tất bốn phản hồi với Retry tắt, không timeout và không hiện checklist. Thẻ cuối có một câu đúng chủ đề hồ sơ và hai câu về phí và mở online. Ca kiểm tra nội dung vì vậy chưa đạt điều kiện mọi lựa chọn đều hỏi về hồ sơ. Suite LLM cuối 98/98.
