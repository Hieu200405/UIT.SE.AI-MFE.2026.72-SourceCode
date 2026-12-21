# Tasks tổng

Task theo module nằm trong `specs/<module>/tasks.md`. Các đợt T201–T248 đã triển khai nền tảng MFE, tính năng web, tài khoản và LLM bắt buộc. [Kiểm thử](../../docs/verification.md) ghi cách kiểm chứng hiện hành.

## T249 — Tinh gọn cấu trúc và trách nhiệm

- Files: specs/**, apps/host/src/**, apps/chat-remote/src/ui/copyVi.ts, packages/ai-service-facade/{src,test}/**, scripts/verify-live-*.cjs, scripts/live-common.cjs, package.json, tests/css-isolation.test.mjs, docs/**.
- AC: giữ hành vi hiện tại; rút gọn đặc tả, bỏ nội dung Dev hết dùng, tách công cụ luyện tập và xử lý UI LLM, chia bộ test LLM và CSS theo phần, dùng chung tiện ích kiểm tra LLM.
- Kiểm tra typecheck, lint, test, build và E2E liên quan.

Kiểm chứng T249 bằng typecheck, lint, npm test, build và 45 E2E Chat/Host/giao diện. Bộ test LLM chia thành 6 nhóm, 112 ca đạt. Script LLM thật chưa gọi provider trong đợt này.

## T250 — Dọn mã kiểm thử khỏi ứng dụng

- Files: apps/{host,chat-remote,progress-remote,personalization-remote}/src/**, packages/shared-types/src/index.ts, packages/ai-service-facade/src/turn-context.ts, tsconfig.typecheck.json, tests/e2e/mfe.spec.ts, tests/federation-config.test.cjs, package.json, specs/000-master/tasks.md.
- AC: bỏ lệnh /crash và biến toàn cục __reactCopies; giữ kiểm thử Error Boundary và singleton; bật kiểm tra TypeScript không dùng khai báo; build, lint, test và E2E đạt.

T250 đạt typecheck với noUnusedLocals/noUnusedParameters, lint, build, npm test và 45 E2E Chat/Host/giao diện. Kiểm thử singleton dùng cấu hình Module Federation và hành vi Hook; lỗi render dùng Remote giả trong Playwright.

## T251 — Tăng tần suất UI tương tác

- Files: packages/ai-service-facade/src/{engine,prompt,reply-suggestions}.ts, packages/ai-service-facade/test/llm-ui.test.ts, packages/chat-state/src/index.ts, packages/shared-types/src/index.ts, apps/chat-remote/src/useChat.ts, specs/000-master/tasks.md, specs/002-ai-service-facade/clarify.md.
- AC: Ưu tiên form hợp lệ do LLM chọn; khi thiếu form, xin tối đa hai gợi ý trả lời theo ngữ cảnh qua Facade. Kiểm tra dữ liệu trước khi phát thẻ, giữ hội thoại nếu provider lỗi và tuân thủ giới hạn gọi/budget/hủy.
- Kiểm tra typecheck, lint, test và build.
