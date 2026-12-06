# 003 – Tasks (DO). P = song song được. Mỗi task: 1 Agent – 1 branch – 1 PR.

## T218 — UI so sánh và lời thoại tự nhiên (2026-11-18)
- Files: specs/003-chat-remote/{spec,plan,tasks}.md; specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/shared-types/{src/index.ts,test/contract.test.ts}; packages/ai-service-facade/src/prompt.ts; packages/ai-service-facade/test/llm.test.ts; apps/chat-remote/src/ui/ScenarioForm.tsx; apps/chat-remote/src/styles.css; tests/fixtures/generative-provider.ts; tests/e2e/mfe.spec.ts; scripts/verify-live-ui.cjs; docs/acceptance/rich-agent-ui.md.
- AC: comparison trong registry scenario_form, tiêu chí có giới hạn và đồng nhất giữa options; model chọn UI theo hội thoại, không wizard; preview lựa chọn trước submit, keyboard/390px/reduced motion; prompt không xác nhận giao dịch thực khi mới nói ý định; build/lint/tests/typecheck, ảnh desktop/mobile và Groq thật form→submit→phản hồi. Không dependency, không secret, không đổi quy tắc văn hóa.
- Kết quả code: build/lint/web+mobile typecheck, 179/179 test pass; Groq thật comparison→submit pass (bản cuối English facts), lần đầu thêm4 followups. Naturalness còn lỗi ký tự lẫn/ngôn ngữ và câu kết lặp ở một lượt: xem docs/acceptance/rich-agent-ui.md; không coi duyệt ngôn ngữ hoàn tất. Chưa commit/push.

T204 (2026-11-11): kiểm thử nghiệm thu và cô lập server E2E; phạm vi Files/AC tại `../000-master/tasks.md`. Được người dùng duyệt trong đợt hoàn tất baseline.

| ID | P | Task | Files | Phụ thuộc | Agent gợi ý |
|---|---|---|---|---|---|
| T101 ✅ | | Schema + dữ liệu quy tắc xưng hô (có trường nguồn, tất cả 'unverified') | packages/rules-xung-ho/schema, data | – | Cline |
| T102 ✅ | P | Test runner đọc tests/scenarios/xung-ho/cases.json (script `test:xungho`) | tests/scenarios/xung-ho, package.json (script) | T101 | OpenCode |
| T103 ✅ | | Cài `resolveAddressTerms` (hàm thuần) + unit test, đạt 15 ca | packages/rules-xung-ho/src | T101,T102 | Cline |
| T104 ✅ | P | Mock Facade stream (text_delta+translation, ui_card, needs_clarification, error, done) | packages/ai-service-facade/src/mock | shared-types | OpenCode |
| T105 ✅ | | Reducer `TurnState` + xử lý abort/event muộn + unit test | apps/chat-remote/src/state | shared-types | Cline |
| T106 ✅ | P | Component Practice: lưới tình huống, lọc, badge, loading/empty/error | apps/chat-remote/src/practice | T104 | Cursor |
| T107 ✅ | P | Component tin nhắn + bản dịch + streaming cursor + Stop | apps/chat-remote/src/chat | T105 | Cursor |
| T108 ✅ | | UI registry + 3 thẻ (address, cultural_note, reply_suggestion) + fallback text | apps/chat-remote/src/cards | T105 | Cursor |
| T109 ✅ | | Thẻ needs_clarification (câu hỏi, giả định, chip) | apps/chat-remote/src/cards | T105 | Cursor |
| T110 ✅ | | Banner lỗi + Retry (requestId mới) | apps/chat-remote/src/chat | T105 | Cline |
| T111 ✅ | | Hint → dải gợi ý → điền ô nhập; micro button (UI-only, flag) | apps/chat-remote/src/composer | T108 | Cursor |
| T112 ✅ | | Phát conversationTurnCompleted sau `done` | apps/chat-remote/src/events | T105 | Cline |
| T113 ✅ | | Integration test: mock stream → UI; hủy; muộn; lỗi; type lạ | apps/chat-remote/test | T107–T110 | OpenCode |
| T114 ✅ | P | Mock + client cho `GET /progress` (trạng thái tình huống new/in_progress/done) phục vụ badge Practice | packages/ai-service-facade/src/mock, apps/chat-remote/src/api | shared-types | OpenCode |
| T115 ✅ | | Client SSE: mở/đóng kết nối, abort, timeout, parse bằng parseStreamEvent | apps/chat-remote/src/api | T104 | Cline |
| T116 ✅ | | Facade: nối `resolveAddressTerms` → thẻ `address` (originalText/suggestedText/assumptions) hoặc `needs_clarification` | packages/ai-service-facade/src | T103,T104 | Cline |
| T117 ✅ | | Nút "Mark as done" + checklist objectives; gọi `setScenarioDone`; phát `scenarioStatusChanged` | apps/chat-remote/src/chat | T105,T114 | Cursor |
| T118 ✅ | | Logic `deriveScenarioStatus`, `pickRecommended` + test (đã xong, 8 test trong scenarios.test.ts) | packages/ai-service-facade/src/progress.ts | – | Cline |

## Ghi chú thực hiện
- T104 → packages/ai-service-facade/src/{scripts,mock-llm,server}.ts (Facade mock chạy `npm run facade`, port 4000; `npm run dev` chạy cả hệ thống).
- T105 → apps/chat-remote/src/state/chatState.ts (10 test). T115 → packages/facade-client (fetch streaming + SseParser, abort, idle-timeout).
- T113 → tests/e2e/mfe.spec.ts (16 test, gồm Stop, /error, /timeout, clarify, hint, Mark as done, event-bus, CSS).
- Kích hoạt lỗi chỉ có ở mock: tin nhắn `/error`, `/timeout`; `/crash` (UI) ném lỗi render để thử Error Boundary; câu chứa "nên gọi thế nào" → needs_clarification.
- Chưa làm: bản dịch EN cho tin nhắn của NGƯỜI HỌC (xem clarify #15); biểu đồ "Address-term mistakes" thật và "Confidence" (2.3) ở Progress.

## T209 — Agent biểu mẫu tương tác trên web (người dùng giao 2026-11-11)
- Files: specs/003-chat-remote/{spec,plan,tasks,clarify}.md; specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/shared-types/src/index.ts; packages/shared-types/test/contract.test.ts; packages/ai-service-facade/src/{interactive,engine,server}.ts; packages/ai-service-facade/test/facade.test.ts; apps/chat-remote/src/useChat.ts; apps/chat-remote/src/ui/{ChatScreen,MessageList,cards,ScenarioForm}.tsx; tests/e2e/mfe.spec.ts; docs/acceptance/interactive-agent.md.
- AC: cả 8 tình huống có biểu mẫu riêng; chọn mục tiêu + ngữ cảnh → Facade trả bước luyện → gửi câu luyện → Agent hướng dẫn tiếp; validate schema/giá trị ở server; retry giữ payload; chặn gửi trùng, form cũ, form stream lỗi/hủy; keyboard/responsive; mobile cũ không nhận form khi không opt-in. Không tự chấm đạt mục tiêu hoặc tự tạo quy tắc văn hóa.
- Trạng thái: đã triển khai, kiểm chứng local; bằng chứng tại docs/acceptance/interactive-agent.md. Không thêm dependency.

T209 đã triển khai và kiểm chứng local. Bằng chứng, giới hạn mock/LLM và hướng dẫn chạy tại ../../docs/acceptance/interactive-agent.md. Chưa tạo commit/PR; không đánh dấu toàn đồ án đã nghiệm thu.

## T210 — UI do AI quyết định theo hội thoại (thay T209)
- Người dùng giao triển khai web: LLM quyết định có/không có UI, trường/câu hỏi/lựa chọn; thao tác quay về LLM để quyết định tiếp, không chuỗi biểu mẫu cố định.
- Files: specs/003-chat-remote/{spec,plan,tasks,clarify}.md; specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/shared-types/{src/index.ts,test/contract.test.ts}; packages/ai-service-facade/src/{interactive,engine,server,prompt,reply-parser,store}.ts; packages/ai-service-facade/test/{facade,llm}.test.ts; packages/facade-client/src/index.ts; apps/chat-remote/src/ui/{ChatScreen,MessageList,cards,ScenarioForm}.tsx; tests/e2e/mfe.spec.ts; tests/fixtures/generative-provider.ts; docs/acceptance/interactive-agent.md.
- AC: UI từ output LLM, không catalog theo scenario/keyword trong production; choices/select/text/textarea qua schema đóng; tối đa 1 UI/turn, không bắt buộc có; input đối chiếu schema đã phát theo người dùng/scenario, form cũ/giả bị từ chối; hủy/lỗi không commit UI hay lượt; Retry giữ payload; UI JSON lỗi/truncated/quá lớn fallback text; LLM nhận câu hỏi+giá trị và lịch sử. Mock không giả là AI sinh UI. Build/lint/typecheck/tests/E2E pass.
- Trạng thái: đã triển khai và kiểm chứng local ngày 2026-11-12. Build/lint/typecheck pass; npm test 151 ca, E2E 26/26, Mobile 29/29. Sau chỉnh prompt/lưu lịch sử cuối: Facade 21/21, LLM 27/27 và typecheck pass lại. Chưa kiểm chứng model thật. Bằng chứng: docs/acceptance/interactive-agent.md. Không thêm dependency, không đổi văn hóa hoặc đọc secret.

## T212 — Nâng cấp trải nghiệm Agent web (người dùng giao)
- Files: specs/003-chat-remote/{spec,plan,tasks}.md; apps/chat-remote/src/ui/{ScenarioForm,MessageList,ChatScreen,Composer}.tsx; apps/chat-remote/src/styles.css; tests/e2e/mfe.spec.ts; docs/acceptance/agent-ui-polish.md.
- AC: UI lựa chọn dạng thẻ, select/input phù hợp schema AI; form cũ thu gọn thành biên nhận, phân biệt đã gửi và tiếp tục bằng chat; không gửi lại form hết hạn; keyboard, focus, responsive 390px và reduced motion; không wizard/catalog theo tình huống, không HTML AI hoặc dependency mới. Build/lint/typecheck và E2E hồi quy pass. Kiểm tra ảnh desktop/mobile.
- Trạng thái: đang triển khai. Giữ nguyên contract/prompt và Facade đã kiểm chứng LLM thật.

T212 hoàn tất: build 4 apps, lint/CSS 8 ca, typecheck và E2E 27/27 pass. Sau chỉnh composer mobile và biểu tượng, build/lint/typecheck và 5/5 bài Generative Agent UI pass lại; đã xem ảnh desktop/mobile. Bằng chứng và giới hạn ở docs/acceptance/agent-ui-polish.md. Chưa commit/PR; không gọi lại Gemini trong lượt này.

## T213 — Agent đáng tin cậy và giao diện Việt Nam
- User giao 2026-11-16; Agent Codex; branch codex/t213-agent-quality; kế thừa quyền cập nhật spec/plan/tasks đã duyệt. Nguồn quy trình: Setup AI Agent Assistant.docx mục 2,5,6,7,8.
- Files: specs/003-chat-remote/{spec,plan,tasks}.md; specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/shared-types/{src/index.ts,test/contract.test.ts}; packages/ai-service-facade/src/{prompt,engine,llm,server,interactive,reply-parser}.ts; packages/ai-service-facade/test/llm.test.ts; apps/chat-remote/src/ui/{ScenarioForm,PracticeScreen,Sidebar,ChatScreen,VietnamScene}.tsx; apps/chat-remote/src/styles.css; tests/fixtures/generative-provider.ts; tests/e2e/mfe.spec.ts; scripts/verify-live-ui.cjs; docs/acceptance/agent-quality.md.
- AC: theo spec T213; test schema metadata sai/đúng; stream length và lỗi quota phân biệt; heartbeat không commit dữ liệu/hủy timer; history bounded; test hội thoại 12+ lượt; xưng hô, build/lint/typecheck/unit/E2E pass; xem ảnh desktop/mobile; LLM thật kiểm tra lời thoại/UI khi có provider.
- Analyze: 4 yêu cầu user đều ánh xạ vào UI contract, Facade, prompt, visual. Không dependency mới, không import Remote chéo, không đổi Constitution hay data rules; registry mở rộng trong scenario_form đã được user duyệt. Không merge/commit thay người dùng; ghi giới hạn nội dung cần review.
- Trạng thái: đang triển khai.

T213: triển khai và kiểm thử code hoàn tất; build/lint/web+mobile typecheck pass, E2E cuối 27/27, LLM 34/34, contract 19/19, xưng hô 20/20. Groq thật đã sinh rich UI và phản hồi dùng selection; nghiệm thu hội thoại dài CÒN MỞ do empty output/http_429, không đánh dấu toàn task nghiệm thu xong. Bằng chứng/giới hạn: docs/acceptance/agent-quality.md.

## T224 — UI sinh động đa tình huống (2026-11-21)
- Files: specs/003-chat-remote/{spec,plan,tasks}.md; packages/shared-types/{src/index.ts,test/contract.test.ts}; packages/ai-service-facade/src/interactive.ts; packages/ai-service-facade/test/facade.test.ts; apps/chat-remote/src/ui/ScenarioForm.tsx; apps/chat-remote/src/styles.css; tests/fixtures/generative-provider.ts; tests/e2e/mfe.spec.ts; scripts/verify-live-{scenarios,ui}.cjs; docs/acceptance/adaptive-agent-ui.md.
- AC: registry scenario_form additive purpose/helpText, multi_choice và number có constraints; checkbox/stepper dùng bàn phím, preview/receipt/Retry, responsive; backend xác thực arrays, option/limit/step. Model tự quyết định UI, không wizard theo scenario. Test fixture tám tình huống + Groq web, giữ T223. Không dependency/HTML từ model.
- Phân công: agent audit_ui phụ trách contract, interactive, renderer/CSS, contract/facade/E2E tests. Root phụ trách spec/report/live harness và tổng kiểm tra.
- T224 bổ sung Files packages/ai-service-facade/src/server.ts (root): lưu purpose cùng UI history; response-quality tương thích đa lựa chọn/numeric-unit theo T225.
- T224 kết quả 2026-11-28: hoàn tất triển khai/kiểm chứng registry additive6kinds, purpose/helpText, checkbox/number, typed payload, preview/receipt/Retry, keyboard và390px. E2E38/38, npm test231/231, build/lint/web+mobile typecheck pass; mobile Jest29/29 serial. Groq web tổng hợp đủ8 tình huống/8 gửi form, gồm multi_choice+number ở doctor và choice+number ở street_food. UI do model chọn, không thêm catalog/wizard/dependency. Bằng chứng và giới hạn nội dung T225 tại docs/acceptance/adaptive-agent-ui.md.
## T226 — Tương tác luyện tập nâng cao trên web

- Files: specs/003-chat-remote/{spec,plan,tasks,clarify}.md; specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/shared-types/{src/index.ts,test/contract.test.ts}; packages/ai-service-facade/src/{engine,interactive,prompt,response-quality}.ts; packages/ai-service-facade/test/llm.test.ts; apps/chat-remote/src/ui/ScenarioForm.tsx; apps/chat-remote/src/styles.css; tests/{fixtures/generative-provider.ts,e2e/mfe.spec.ts}; scripts/verify-live-scenarios.cjs; docs/acceptance/adaptive-agent-ui.md.
- AC: ghép câu, sắp xếp và sửa câu có trình bày và payload đúng; bàn phím, responsive và preview; Facade chỉ phát schema hợp lệ, giữ lời thoại đã hoàn tất sau lỗi riêng của UI; xác minh build, lint, test, Edge và Groq thật. Không đổi Mobile hoặc thêm dependency.
- Kết quả: build, lint, typecheck, npm test và Edge E2E 39/39 qua. Groq thật sinh và nhận thao tác ở cả ba dạng qua các lượt riêng với Retry tắt. Xem bằng chứng và các lần fallback tại docs/acceptance/adaptive-agent-ui.md.
- T226 bổ sung kiểm chứng đủ tám tình huống với Retry web tắt, đo kết quả thẻ lần đầu và sau sửa theo requestId. Sửa lỗi sinh UI phát hiện được trong Files hiện có.
- Bổ sung Files `packages/ai-service-facade/src/main.ts` cho cấu hình audit theo tiến trình; rút gọn lần sửa lỗi schema theo kết quả chạy live.
- Bổ sung Files `packages/ai-service-facade/src/reply-parser.ts` sau khi Groq phát thẻ mở lặp trong lời thoại. Kiểm tra hồi quy mọi cách chia chunk và giữ JSON UI trong khối riêng.
- Đo lại `20b` sau khi rút gọn sửa schema: 7/9 hợp lệ lần đầu, 8/9 hợp lệ sau sửa và 6/8 luồng hoàn tất. Sau sửa parser, thuê nhà và gọi món đạt 2/2 luồng với thẻ hợp lệ ngay lần đầu. Ghi riêng ảnh hưởng 429 và nhịp chạy trong tài liệu nghiệm thu.

## T227 — Bản sắc Việt cho Practice và Chat web

- Files: specs/003-chat-remote/{spec,plan,tasks}.md; apps/chat-remote/src/ui/{PracticeScreen,Sidebar,ChatScreen,VietnamScene}.tsx; apps/chat-remote/src/styles.css; apps/chat-remote/src/assets/{vietnam-street,vietnam-neighbours,vietnam-townhouse}.jpg; tests/e2e/mfe.spec.ts.
- AC: ba ảnh nội bộ và nhóm tình huống phân biệt được, không thêm khẳng định văn hóa; build, lint, test, Edge desktop và 390px; chức năng chọn tình huống, bộ lọc và UI động tiếp tục hoạt động.

## T236 — Thiết kế lại Practice và Chat web

- Files: specs/003-chat-remote/{spec,plan,tasks}.md; apps/chat-remote/src/{styles.css,ui/PracticeScreen.tsx,ui/ChatScreen.tsx,ui/MessageList.tsx}.
- AC: bố cục điều hướng vào bài rõ, phân biệt các nhóm và trạng thái, phân cấp lời thoại tiếng Việt với bản dịch, hỗ trợ bàn phím và 390px. Giữ hành vi chọn tình huống và thẻ tương tác. Tham khảo Busuu và Memrise. Kiểm build, lint, typecheck và Edge E2E.
- Kết quả: build bốn MFE, lint, typecheck và npm test qua. Edge E2E 39/39 qua, ba ca Practice/Chat liên quan chạy lại và đạt sau chỉnh tỷ lệ ảnh và kiểu chữ. Đã xem ảnh desktop và 390 px.

Ảnh dùng ImageGen tích hợp. Prompt đã dùng:

- `vietnam-street.jpg` — Wide landscape editorial lifestyle photograph for a Vietnamese language practice website, 3:2 crop-safe. Everyday Vietnamese neighborhood at early morning: low-rise urban tube houses with weathered cream plaster and painted teal shutters, a sidewalk phở stall with brushed steel noodle pot and low red stools, baskets of green mangoes and dragon fruit at a neighboring produce stand, a parked bicycle, tropical foliage, one or two natural candid distant customers. Layered depth, comfortable visual contrast, warm terracotta, deep green, saffron and late morning light. Pleasant, contemporary, lived-in Vietnam. Main details in center of frame. No overlaid text, no legible signage, no logos, no watermarks, no infographic.
- `vietnam-neighbours.jpg` — Landscape candid editorial photo for a Vietnamese practice website, an intimate everyday conversation between two Vietnamese neighbours at a green-painted doorway of a modest yellow-plaster Vietnamese townhouse in a leafy alley, bougainvillea above, patterned cement tile step, warm dusk daylight, lived-in and relaxed, natural skin tones, terracotta and deep green, no text, logos or watermarks. Compose for a short panoramic card crop with people faces near eye-level center.
- `vietnam-townhouse.jpg` — Landscape editorial photograph for a Vietnamese practice website, a quiet contemporary Vietnamese neighborhood street with a narrow yellow-plaster townhouse, blue-green louvered shutters and a teal metal gate, textured patterned cement tiles, potted kumquat near the door, a parked scooter, soft morning light. An everyday setting for conversations about renting and local services, no people needed, no flags, text, logos or watermarks. Center key details for a short panoramic crop.

T236 kiểm chứng: build, lint, typecheck và Edge E2E 40/40 đạt. Kiểm trực tiếp Practice và Chat ở 1280px và 390px, gồm phím Enter đến danh mục, lọc Social và đặt lại All scenarios. Ảnh tại test-results/t236-preview.
