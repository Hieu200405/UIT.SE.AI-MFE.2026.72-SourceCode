# Facade — Kế hoạch

- `engine.ts` điều phối lượt; `generated-ui.ts` xử lý thẻ và sửa đầu ra; `recovery-prompts.ts` tạo yêu cầu phục hồi.
- `llm.ts` quản lý streaming, timeout, giới hạn lượt và ngân sách. `turn-context.ts` áp dụng quy tắc và chọn ghi chú có nguồn.
- `server.ts` cung cấp HTTP/SSE; store quản lý dữ liệu trong bộ nhớ hoặc SQLite.
- Kiểm bằng các nhóm `test:facade`, `test:llm` và `test:xungho`. Kiểm LLM thật theo [hướng dẫn chạy](../../docs/operations.md) khi có cấu hình.
