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

T225 bổ sung hướng dẫn ngay lần sinh đầu. Với yêu cầu luyện hỏi hồ sơ mở tài khoản, mỗi lựa chọn phải là một câu hỏi tiếng Việt về giấy tờ hoặc hồ sơ mở tài khoản. Facade kiểm thẻ lúc sinh và sau một lần sửa. Nếu vẫn lệch, lượt hoàn tất bằng lời thoại và cho phép tiếp tục bằng chat. Hồi quy dùng thẻ hỗn hợp hồ sơ, phí và mở online, thẻ đúng ngay lần đầu, và thẻ sửa chuyển sang rút tiền. Kiểm tra chủ đề dựa trên dấu hiệu ngôn ngữ và cụm dịch vụ.

Lượt Edge → Host → Facade → Groq với `LIVE_SCENARIOS=banking`, `LIVE_ALL_SCENARIOS=1`, `LIVE_BANK_PAPERWORK=1` và `LIVE_RETRY_RATE_LIMIT=0` ghi nhận bốn phản hồi và một lần gửi thẻ ở `test-results/t225-paperwork-groq/report.json`. Web không bấm Retry. Facade ghi nhận một lỗi kết nối và gọi phục hồi trước lời thoại. Lượt này chưa đạt vì lời thoại sau khi gửi thẻ đã liệt kê giấy tờ chưa xác minh và lượt yêu cầu chọn câu hỏi chỉ hiện hướng dẫn tiếp tục bằng chat. Đã bổ sung kiểm tra danh sách trong lời thoại ngân hàng trước khi phát và hồi quy cho đúng lời thoại phát hiện ở lần chạy này.

Lượt đạt ở `test-results/t225-paperwork-groq-topic/report.json` dùng Edge, Host local, Facade cổng 4012 ở chế độ LLM với fallback tắt và Groq `openai/gpt-oss-120b`. Kịch bản yêu cầu chọn chủ đề bằng nhãn ngắn trước khi yêu cầu thẻ câu hỏi. Có bốn phản hồi, một lần gửi lựa chọn “Mở tài khoản”, không có checklist trong lời thoại hoặc UI và không bấm Retry. Ảnh `banking-paperwork-questions.png` cho thấy hai câu về giấy tờ và nơi xem hướng dẫn hồ sơ mở tài khoản. Log ghi hai lần `UI repair: repeated_question`. Nội dung thẻ cuối khớp ví dụ của prompt sửa, còn thẻ lúc mở đã có hai lựa chọn đúng chủ đề với mô tả khác. Log chưa gắn mã lượt nên chỉ xác nhận nhánh sửa ở cấp lần chạy.

Lần kiểm tra sau với điều kiện chủ đề chặt hơn, test-results/t225-repair-paperwork-final, hoàn tất bốn phản hồi với Retry tắt, không timeout và không hiện checklist. Thẻ cuối có một câu đúng chủ đề hồ sơ và hai câu về phí và mở online. Ca kiểm tra nội dung vì vậy chưa đạt điều kiện mọi lựa chọn đều hỏi về hồ sơ. Suite LLM cuối 98/98.
## T226 — Luyện tương tác trên web

Ba field mới trong registry đóng: `compose` dựng câu bằng các cụm từ, `sequence` sắp lại các mục, và `revise` áp dụng gợi ý rồi sửa câu trước khi gửi. Agent nhận kết quả theo đúng thứ tự thao tác hoặc chuỗi đã sửa. UI lỗi không được phát hoặc lưu. Sau stream chính hoàn tất, Facade thử sửa tối đa một lần rồi có thể hoàn tất bằng lời thoại và cho tiếp tục bằng chat. Lỗi stream chính vẫn dùng chính sách trước đó.

Kiểm chứng build bốn MFE, lint, typecheck, `npm test` (LLM 103/103) và Edge E2E 39/39. Ca 390 px thao tác bàn phím, sắp xếp, áp dụng gợi ý, chỉnh câu và đối chiếu payload ở Facade. Hồi quy bao phủ schema sai, quá giới hạn, thẻ sau sửa còn sai ngôn ngữ, 429/cooldown và stream sửa ngắt giữa chừng.

Groq thật trên Edge với Retry tắt đã sinh và nhận thao tác ghép câu tại quán phở (`test-results/t226-advanced-groq-recheck`) và sắp xếp ưu tiên thuê nhà (`test-results/t226-advanced-groq-confirm`). Hai thẻ hiển thị preview và model xác nhận kết quả đã gửi. Lượt chạy nhiều tình huống với nhịp ngắn gặp 429, sau đó luồng quán phở đạt khi chạy với nhịp dài hơn.

Luồng sửa lời chào hàng xóm đạt trong lượt riêng ở `test-results/t226-groq-revise/report.json`. Groq sinh ô bản nháp và hai gợi ý. Edge áp dụng một gợi ý, gửi và nhận phản hồi có câu đã chọn. Các lần trước có lượt cần fallback do model trả schema sai. Kết quả xác nhận từng dạng qua các lượt riêng, không dùng để suy ra tỷ lệ thành công của mọi lần sinh UI.

### T226 — Đo lại tám tình huống với Groq thật

Edge chạy qua Host và Facade local, dev tắt, fallback tắt và `LIVE_RETRY_RATE_LIMIT=0`. Audit tùy chọn ở Facade (`--audit-ui`) ghi requestId và kết quả xác thực, không ghi lời thoại hay nội dung thẻ. Tỷ lệ lấy các lần có khối UI được parser nhận diện sau khi stream chính hoàn tất. Lượt chat thuần, lượt bị chặn trước đầu ra và UI bị parser nhầm vào lời thoại được báo riêng. Luồng đạt khi Edge gửi lựa chọn và nhận phản hồi.

| Lượt | Hợp lệ lần đầu | Hợp lệ sau sửa | Luồng đạt |
|---|---:|---:|---:|
| `gpt-oss-120b` ban đầu | 3/3 | 3/3 | 1/8 |
| `gpt-oss-20b` trước khi rút gọn yêu cầu sửa | 6/8 (75%) | 6/8 (75%) | 5/8 |
| `gpt-oss-20b` sau khi rút gọn yêu cầu sửa | 7/9 (77,8%) | 8/9 (88,9%) | 6/8 |
| `gpt-oss-20b` sau sửa parser, kiểm lại thuê nhà và gọi món | 2/2 | 2/2 | 2/2 |

Ở lượt `120b`, Groq trả 429 và yêu cầu chờ 706 giây sau lúc bắt đầu đi chợ. Lượt `20b` đầu gặp hai thẻ sai schema ở thuê nhà và visa, với lần sửa bị ngắt và 429. Yêu cầu sửa rút gọn giới hạn ngữ cảnh và số token đầu ra, dùng cùng schema và chỉ sửa một lần. Lượt đo lại dùng nhịp 34 giây thay cho 22 giây, ghi nhận một thẻ sửa thành công và một thẻ vẫn bị loại. Đây là kết quả quan sát theo lượt, có thay đổi cả mã sửa lẫn nhịp gửi.

Lượt đo lại phát hiện hai biến thể lỗi phân luồng: model lặp thẻ mở `<vi>` hoặc thiếu thẻ đóng trước bản dịch. Bộ parser giờ nhận các thẻ giao thức kế tiếp làm ranh giới của lời thoại/dịch, giữ khối JSON UI riêng và vẫn áp dụng schema đóng. Hồi quy mô phỏng cả hai biến thể ở mọi kích thước chunk.

Thuê nhà và gọi món đều gửi thành công trên Edge sau bản sửa parser, không xuất hiện protocol trong lời thoại và không đi qua nhánh sửa UI ở hai lượt đó. Kết hợp với sáu tình huống hoàn tất ở lần đo trước, cả tám luồng đã được kiểm chứng qua hai báo cáo. `npm test` (LLM 104/104), lint và typecheck qua sau sửa parser.

Báo cáo theo lượt trong `test-results/t226-groq-eight/{baseline,groq-20b,groq-20b-after,parser-recheck}/report.json`.

### T228 — Một đợt đủ tám tình huống

Một tiến trình kịch bản chạy tuần tự trên Edge qua Host và Facade local cổng 4018 với Groq `openai/gpt-oss-20b`. Facade báo `mode=llm`, `dev=false` và dùng `LLM_FALLBACK=error`. Chạy `LIVE_ALL_SCENARIOS=1`, `LIVE_RETRY_RATE_LIMIT=0` và giãn 32 giây giữa các yêu cầu. Tất cả tám tình huống đạt trong cùng một báo cáo, mỗi tình huống có ba phản hồi và một lần gửi thẻ thành công. Có 24 phản hồi, 8 lần gửi thẻ và 0 lần Retry trên web. Không có 429.

Trong 9 khối UI được Facade nhận diện, 7 hợp lệ ngay lần đầu (77,8%) và 8 hợp lệ sau sửa (88,9%). Thẻ gọi món qua một lần sửa schema rồi gửi được. Ở đi chợ, thẻ đã được gửi thành công trước khi Agent thử sinh thẻ bổ sung. Thẻ bổ sung sai schema sau một lần sửa và bị loại; lời thoại được giữ, nên luồng vẫn đạt. Kết quả này kiểm chứng cơ chế phục hồi hiện tại, với mẫu số gồm toàn bộ lần thử sinh thẻ trong lần chạy, kể cả thẻ bổ sung.

Báo cáo và tám ảnh thẻ ở `test-results/t228-groq/full`. Log đối chiếu audit ở `test-results/t228-groq/facade.log`. `npm test` (104/104 ca LLM), lint và typecheck qua.

### T231 — Kiểm lại web sau T230

Đợt Edge trên Groq `openai/gpt-oss-20b`, Retry web tắt, hoàn tất 7/8 tình huống. Luồng gọi món gặp `interrupted` ở stream chính. Có 9/11 lần thử sinh UI hợp lệ sau xử lý. Hai lần phục hồi kết nối trước lời thoại do Facade thực hiện, không bấm Retry trên Edge. Báo cáo tại `test-results/t231-web/full/report.json`.

### T234 — Kiểm lại để chốt Agent web

Đợt đầu trên Edge với Groq `openai/gpt-oss-20b` và Retry web tắt đạt 3/8. Thuê nhà, đi chợ và đi khám gửi thẻ thành công. Ở visa, thẻ sai schema sau lượt sửa và yêu cầu kế tiếp bị ngắt trước lời thoại. Groq trả 429 ở ngân hàng với thời hạn khoảng 17 phút, làm các ca còn lại bị chặn trong đợt này. Audit ghi 3/4 thẻ hợp lệ cả trước và sau sửa. Báo cáo gốc của đợt đầu đã bị Playwright dọn khi chạy E2E với thư mục kết quả mặc định. Các số trên được ghi nhận trước lần dọn.

Facade dùng lại nhánh phục hồi sớm cho stream interactive bị ngắt trước lời thoại tiếng Việt. Prompt sửa schema có ví dụ JSON ngắn và dùng temperature thấp hơn. Bộ kiểm thử Edge tách thông báo fallback khỏi lời nhân vật. Build web, lint, typecheck, `npm test` (108 ca LLM) và Edge E2E 40/40 đạt. Đợt hai trên 20B lại gặp 429 sau lượt mở đầu dù đã chờ hết cooldown trước đó. Báo cáo tại `test-results/t234-web/full-2/report.json`.

Đợt kế tiếp trên Edge 158 với Groq `openai/gpt-oss-120b` **đạt 8/8 trong cùng một báo cáo**, 25 lời đáp, 8 lần gửi thẻ và 0 Retry web. Facade chạy `dev=false`, `LLM_FALLBACK=error`. Giãn 32 giây giữa yêu cầu. Audit ghi 11/12 thẻ hợp lệ ngay lần đầu (91,7%) và 12/12 sau sửa (100%). Chạy này không gặp 429 hoặc phục hồi stream. Thẻ hỏi hồ sơ ngân hàng đi qua nhánh `banking_paperwork_options` và hiển thị hai câu hoàn chỉnh về giấy tờ hoặc nơi xem hướng dẫn hồ sơ mở tài khoản, không hiển thị danh mục giấy tờ. Báo cáo và ảnh ở `test-results/t234-web/full-3-120b`, audit ở `test-results/t234-web/facade-120b.log`.

### T235 — Đổi ý giữa chat và thẻ

`scripts/verify-live-context.cjs` chạy theo thứ tự market, renting, banking trên Edge với Groq `openai/gpt-oss-120b` và Retry tắt. Script chọn trên thẻ do model sinh, xác nhận lựa chọn ở preview và biên nhận Sent, rồi kiểm lời thoại ở lượt tiếp theo. Báo cáo và ảnh theo ca lưu tại `test-results/t235-context`.

- Market đạt lại với bản sửa: 1 kg xoài giá 120.000 đồng/kg → chọn 0,5 kg trên thẻ (60.000 đồng) → thêm túi qua chat (vẫn 60.000 đồng) → đổi lại 1 kg (120.000 đồng).
- Renting: lượt đầu Agent nói nhầm vai khách thuê ở câu mở đầu và script đọc thiếu cách viết “4 triệu”. Facade chỉ đưa ví dụ câu của người học sau lượt mở và chỉ rõ vai ở yêu cầu mở hội thoại. Lượt sau chủ nhà chào đúng vai, nhắc đúng “gần trạm xe buýt” sau khi gửi thẻ rồi “phòng yên tĩnh” sau khi đổi qua chat, giữ trần 4 triệu đồng/tháng ở cả hai lời đáp.
- Banking: đợt chung đã mở đúng thẻ hai dịch vụ nhưng Groq 120B trả 429 ở lượt gửi. Các đợt riêng sau thời hạn chờ tiếp tục gặp 429 trên 120B và 20B, kể cả khi giãn 65 giây. Lần cuối 20B báo chờ 1.614 giây ngay lúc mở. Kiểm thử provider giả xác nhận Facade giữ tin rút tiền cũ, gửi lựa chọn mới “Mở tài khoản” đã qua xác thực rồi gửi câu hỏi tiếp theo đúng thứ tự. Chưa có bằng chứng Groq thật cho cả lượt gửi thẻ và câu hỏi tiếp nối trong T235. Báo cáo chung ở `test-results/t235-context/final/report.json`, lần cuối ở `test-results/t235-context/banking-20b-after-cooldown/report.json`.
- Lời thoại vẫn có câu chưa tự nhiên, ví dụ “Túi miễn phí nhé, đã cho.” Tiêu chí lượt này kiểm việc giữ lựa chọn, giá và ngân sách theo kịch bản.

Build web, lint, typecheck, `npm test` và kiểm cú pháp script đều đạt. Bộ LLM chạy lại sau khi thêm ca ngân hàng đạt 109/109.

Kiểm lại ngày 2026-12-01 trên Edge với Groq 120B, Retry tắt. Ở đợt giãn 78 giây, gửi thẻ “Mở tài khoản” thành công và Chat trả hai câu đúng chủ đề, về giấy tờ cần chuẩn bị và nơi tra cứu yêu cầu hồ sơ. Không hiện checklist. Groq trả 429 ở lượt gửi thẻ câu hỏi tiếp theo. Script sau đó chuyển bước yêu cầu diễn đạt lại sang chat, nhưng đợt giãn 85 giây bị 429 ngay ở lượt hỏi hồ sơ sau khi gửi lựa chọn dịch vụ. Kết quả diễn đạt lại vẫn mở. Báo cáo tại `test-results/t235-bank-dec01/edge-paced/report.json` và `test-results/t235-bank-dec01/edge-chat/report.json`.

Lần kiểm riêng gọi món đạt trên Edge với Groq thật và Retry web tắt. Thẻ hợp lệ ngay lần sinh đầu (1/1). Báo cáo tại test-results/t231-web/street-food-recheck/report.json. Tám tình huống đã đạt qua hai đợt. Tiêu chí đạt cả tám trong cùng một đợt vẫn mở.
