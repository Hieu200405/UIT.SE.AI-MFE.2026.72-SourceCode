# Kiểm thử và nghiệm thu

Chạy từ thư mục gốc

```powershell
npm run typecheck
npm run lint
npm test
npm run poc:build
npm run test:e2e
```

E2E cần bản build và Chromium tương thích. Có thể đặt `PW_CHROMIUM_PATH` tới trình duyệt cục bộ.

| Phạm vi | Kiểm tra |
|---|---|
| Quy tắc xưng hô | `npm run test:xungho`, TC-XH-01 đến TC-XH-15 |
| Hợp đồng SSE và UI | `npm run test:contract`, `npm run test:llm` |
| Hội thoại và lưu tiến độ | `npm run test:facade`, E2E Chat và Progress |
| Host và Remote | E2E điều hướng, singleton, lỗi tải và thử lại |
| Docker | `npm run test:docker`, `npm run test:images` sau build |

Test dùng provider cục bộ để kiểm tra hành vi. Chất lượng LLM thật, nội dung văn hóa và triển khai cần được xác nhận riêng trên môi trường tương ứng. Xem [nguồn nội dung](content-review.md) và [hướng dẫn chạy](operations.md).
