# Tasks hoàn tất baseline — 2026-11-11

Được người dùng giao trong chat: Core + Mobile 4 màn, kiểm thử, hồ sơ nghiệm thu. Mỗi task thực hiện tuần tự bởi Codex; các chỉnh sửa có sẵn không được hoàn tác. Trạng thái chỉ cập nhật từ bằng chứng chạy thật.

| ID | Công việc và acceptance criteria | Files | Trạng thái |
|---|---|---|---|
| T201 | Dữ liệu rules/scenarios không bị Git bỏ qua; kiểm tra tự động phát hiện mất dữ liệu nguồn | .gitignore; packages/rules-xung-ho/data/rules.json; packages/ai-service-facade/data/scenarios.json; tests/repository-data.test.mjs; package.json | Đã kiểm chứng local |
| T202 | Lint kiến trúc không thêm dependency: cấm import chéo Remote, HTML tùy ý, gọi LLM/Speech ngoài Facade; nối vào CI | scripts/lint.cjs; package.json; .github/workflows/ci.yml; specs/008-cicd-docker/{spec,plan,tasks}.md | Đã kiểm chứng local |
| T203 | Mobile: sửa teardown nếu tái hiện; 29 test và typecheck/bundle chạy; không che cảnh báo | apps/mobile/jest.setup.js; apps/mobile/__tests__/*; specs/006-mobile-companion/{spec,plan,tasks}.md | Đã kiểm chứng local |
| T204 | Chạy E2E; sửa lỗi cấu hình kiểm thử trên Windows nếu tái hiện; mock không tải .env | playwright.config.ts; tests/e2e/mfe.spec.ts; specs/003-chat-remote/{spec,plan,tasks}.md | Đã kiểm chứng local |
| T205 | Hồ sơ đối chiếu nguồn, traceability Core, API, kiến trúc/đánh đổi, kịch bản nghiệm thu và kết quả thật; ghi rõ phần cần người duyệt | docs/acceptance/*; README.md; specs/000-master/{spec,plan,tasks,clarify}.md; specs/006-personalization/{spec,plan,tasks}.md; specs/002-ai-service-facade/{plan,tasks}.md; specs/004-progress-remote/{plan,tasks}.md; specs/001-host-shell/plan.md | Hồ sơ đã lập; cổng nghiệm thu còn mở |
| T206 | Payload address/clarify sai kiểu bị từ chối trước khi render; giữ hỗ trợ null và trường tùy chọn hợp lệ | packages/shared-types/src/index.ts; packages/shared-types/test/contract.test.ts; specs/002-ai-service-facade/{spec,plan,tasks}.md | Đã kiểm chứng local |

Nội dung văn hóa chưa kiểm chứng, demo online, CI Docker thật và chạy mobile trên thiết bị là cổng nghiệm thu riêng. Không đánh dấu toàn đồ án hoàn tất chỉ vì unit test pass.

## Tiếp tục theo trả lời của người dùng

| ID | Công việc và acceptance criteria | Files | Trạng thái |
|---|---|---|---|
| T207 | Tìm/đọc nguồn, đối chiếu đủ 18 rule và 3 tip; phân biệt nguồn hỗ trợ trực tiếp, suy luận và khoảng trống; soạn nội dung đề xuất để người dùng duyệt, không đổi dữ liệu runtime | docs/acceptance/content-sources.md; docs/acceptance/content-review.md; docs/acceptance/README.md; specs/000-master/{spec,plan,tasks,clarify}.md | Đã soạn và kiểm tra; chờ duyệt D1–D4 |
| T208 | Hướng dẫn nghiệm thu Android thật qua Expo Go bằng PowerShell, mock Facade không đọc .env; xác minh yêu cầu tương thích SDK; ghi rõ chưa có demo online | apps/mobile/README.md; docs/acceptance/android-local.md; docs/acceptance/demo-runbook.md; docs/acceptance/README.md; specs/006-mobile-companion/{plan,tasks}.md; specs/000-master/{plan,tasks,clarify}.md | Hướng dẫn đã kiểm tra; chờ kết quả Android thật |
| T229 | Rà D1–D4 và bổ sung ca CUL-02/03. Ghi bằng chứng kỹ thuật và điều kiện duyệt từng ý dùng khi demo. | specs/000-master/{spec,plan,tasks,clarify}.md; packages/ai-service-facade/test/llm.test.ts; docs/acceptance/{content-sources,content-review,traceability,README}.md | Đã rà nguồn; ca âm CUL-02 và ca mẫu CUL-03 đạt. Ca dương CUL-02 TODO, chờ duyệt D1–D4. |
## T230 — Áp dụng bản duyệt D1–D4

- Files: specs/000-master/{spec,plan,tasks}.md; packages/rules-xung-ho/{src/engine.ts,src/types.ts,data/rules.json,test/xungho.test.ts}; tests/scenarios/xung-ho/cases.json; packages/ai-service-facade/{src/scripts.ts,src/mock-llm.ts,src/engine.ts,src/prompt.ts,test/llm.test.ts,test/facade.test.ts}; tests/e2e/mfe.spec.ts; docs/acceptance/{content-review,content-sources,traceability,README}.md.
- AC: ví dụ đúng vai, hai sửa D2, giải thích và câu hỏi làm rõ theo D3; bốn thẻ theo ngữ cảnh D4 trên Facade, nguồn và câu mẫu đã duyệt; CUL-01…04, 15 ca xưng hô, build/lint/test/Edge. Mobile ngoài phạm vi.
- Bổ sung Files `packages/rules-xung-ho/schema/rule.schema.json` để đồng bộ điều kiện tuổi tương đối đã được cung cấp.
- Kết quả: build, lint, typecheck, npm test và Edge E2E 40/40 đạt. Bộ xưng hô 22 ca gồm 15 TC-XH bắt buộc. Suite LLM mô phỏng 107/107, gồm CUL-01…04 và CUL-02 dương. Mobile để sau.

## T231 — Nghiệm thu web sau D1–D4

- Files: specs/000-master/{spec,plan,tasks}.md; docs/acceptance/{content-review,adaptive-agent-ui}.md; scripts/verify-live-culture.cjs.
- AC: kiểm CUL-01…04 trên Edge với Groq thật và chạy đủ tám tình huống, Retry web tắt, mỗi luồng gửi thẻ do Agent sinh. Ghi lại kết quả thực tế theo đợt.

## T232 — Nghiệm thu Android trước CI/Docker

- Files: specs/000-master/{spec,plan,tasks}.md; specs/006-mobile-companion/{spec,plan,tasks}.md; docs/acceptance/{android-local,demo-runbook,README,traceability}.md.
- AC: chuẩn bị Metro/Expo Go và Facade LAN, kiểm test/typecheck/export, ghi kết quả trên điện thoại theo AND-01…08. Chỉ chốt Android sau bằng chứng trên thiết bị.

## Cu Tít web — phạm vi được duyệt ngày 2026-12-06

| ID | Công việc và tiêu chí nghiệm thu | Files |
|---|---|---|
| T238 | Cập nhật hiến chương và chuyển repo sang web-only. Gỡ React Native/Expo và job/lệnh native. Build, lint, typecheck và test web đạt. | .specify/memory/constitution.md; AGENT.md; AGENTS.md; apps/mobile/**; specs/{000-master,006-mobile-companion,007-mobile-companion,008-cicd-docker}/*; docs/acceptance/{README,traceability,demo-runbook,pr-description,android-local}.md; README.md; .gitignore; .github/workflows/ci.yml; package.json; tsconfig.json; tsconfig.typecheck.json; scripts/lint.cjs |
| T239 | Dựng Landing, thiết kế chung và điều hướng web từ CuTit-Toi-De-Doc.html cho cả sáng/tối. Giữ truy cập đến các màn hiện có, kiểm bàn phím, giảm chuyển động và responsive. | apps/host/**; tests/e2e/**; specs/000-master/{spec,plan,tasks,clarify}.md |
| T240 | Đồng bộ Practice, AI Chat, Tiến độ, Hồ sơ, tài khoản và onboarding. Kiểm luồng hiện có và lưu dữ liệu theo tài khoản. | apps/{host,chat-remote,progress-remote,personalization-remote}/**; tests/e2e/**; specs/000-master/{spec,plan,tasks,clarify}.md |
| T241 | Lộ trình, bài học, luyện tập, văn hóa, phát âm, phương ngữ, camera, phần thưởng và mục tiêu. Dữ liệu và tiến độ thật, phát âm nghe mẫu/ghi âm/nghe lại, camera chỉ giao diện, chống ghi thưởng lặp. | apps/{host,chat-remote,progress-remote,personalization-remote}/**; packages/{ai-service-facade,facade-client,shared-types}/**; tests/e2e/**; specs/000-master/{spec,plan,tasks,clarify}.md |
| T242 | Bạn bè, thư/chat, cuộc gọi trên web, góp ý và quản trị. Kiểm hai tài khoản, xác thực, phân quyền, báo cáo và nhật ký quản trị. | apps/host/**; packages/{ai-service-facade,facade-client,shared-types}/**; tests/e2e/**; specs/000-master/{spec,plan,tasks,clarify}.md |

T242 bổ sung Files `.env.example`, `docker-compose.yml` và `README.md` để tài liệu hóa và truyền cấu hình ID quản trị phía máy chủ.

### Nghiệm thu và phạm vi chạy hiện tại

Hai chặng Làng sớm có câu hỏi và tiến độ lưu qua Facade. Hai bưu thiếp Chợ quê/Bến sông dùng để xem trước. Các màn giữ nghiệp vụ chat AI và hồ sơ hiện có được tích hợp vào Host Cu Tít. Đối chiếu Landing trên Edge ở 320/390/810/1440 px. Phạm vi kiểm thử thiết bị gồm bản thu với microphone giả lập và kết nối WebRTC đồng cấp với hai tài khoản. Trải nghiệm phát giọng mẫu trên từng thiết bị và kết nối thoại xuyên NAT là các kiểm tra môi trường riêng.

Kết quả local: build cả bốn app web, lint, typecheck, npm test 248/248 và Edge E2E 44/44 đạt. apps/mobile đã được gỡ khỏi Git và workspace. Ảnh Landing sáng/tối được lưu trong test-results của ca kiểm thử giao diện.

### T240 — Đối chiếu lại giao diện App học

Đối chiếu riêng khu App học trong CuTit-Toi-De-Doc.html và blueprint trong CuTit-Design-Handoff.md. Host dùng năm mục Học, Luyện tập, Cu Tít, Bạn bè và Hồ sơ, với đường dẫn đến Tiến độ, Hộ chiếu, Cài đặt và Tài khoản. Desktop có cột ngữ cảnh, viewport hẹp dùng thanh dưới. Sổ luyện chia thành trang tổng quan và từng bài có đường quay lại. Giao diện phản ánh tiến độ thực có từ Facade. Phần hội thoại giữ đủ lựa chọn tình huống, ngữ cảnh, mục tiêu và thẻ tương tác trong khung Cu Tít. Tiến độ và hồ sơ dùng bố cục nhật ký/hộ chiếu. Cột ngữ cảnh dẫn đến mục tiêu thực trong hộ chiếu, không nhập số phút và chuỗi ngày giả từ prototype.

T240 kiểm lại: 248 kiểm thử npm và 44 Edge E2E đạt. Bản demo khởi động lại với SQLite demo hiện có. Kiểm sáu màn App học ở 320/390/810/1440 px; ảnh Luyện tập sáng/tối trong test-results.

T240 (2026-12-07): đối chiếu trực tiếp Hội thoại, Tiến độ và Hồ sơ với các màn HTML Buddy, Tiến độ chi tiết và Profile trên Edge, sáng/tối. Thêm tiêu đề và folio Cu Tít, avatar hội thoại, thẻ nhật ký có số liệu thật và điều hướng hộ chiếu. Giữ hình tình huống trong mục mở rộng, biểu đồ, form hồ sơ và xử lý Facade. Build, lint, typecheck, 248 npm test và 44 Edge E2E đạt. Ảnh trước/sau và bảng đối chiếu tại test-results/t240-compare.

T240 (Việt hóa và chỉnh tab Học): bổ sung Files `packages/shared-types/src/vi.ts` cho danh mục hiển thị tiếng Việt dùng chung, `packages/shared-types/src/index.ts`, `packages/ai-service-facade/src/{prompt,engine}.ts` cho tùy chọn ngôn ngữ thẻ AI của web. Giữ ID, dữ liệu gốc, kiểu lựa chọn, bản dịch tiếng Anh và hợp đồng mặc định của các client hiện tại.

T240 — Kết quả Việt hóa: build, lint, typecheck và 248 npm test đạt. 44 ca Edge E2E đạt qua các lượt chạy hồi quy và chạy lại theo nhóm. Kiểm bốn màn Học, Hội thoại, Tiến độ, Hồ sơ ở 320/390/810/1440 px và hai theme; kiểm nút Vào chặng giữ vị trí khi đổi theme. Xác minh hợp đồng locale vi và mặc định cũ. Bản demo vẫn dùng AI mô phỏng; nội dung sinh thực tế từ nhà cung cấp chưa nghiệm thu trong đợt này.
