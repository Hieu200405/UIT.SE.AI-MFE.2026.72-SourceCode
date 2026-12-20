# Cu Tít – AI-MFE

Nền tảng luyện giao tiếp tiếng Việt qua tình huống thực tế. Repo gồm Host, ba React Remote và AI Service Facade.

## Chạy local

Đặt ba biến môi trường máy chủ LLM_BASE_URL, LLM_MODEL và LLM_API_KEY trong terminal trước khi khởi chạy. Facade dừng nếu thiếu cấu hình. Chọn endpoint tương thích OpenAI streaming của nhà cung cấp.

```powershell
npm ci
npm run poc:build
npm run dev
```

Mở [Cu Tít](http://localhost:3000). Host chạy ở cổng 3000, các Remote ở 3001–3003 và Facade ở 4000. Mọi lượt mở hội thoại, gợi ý và trả lời dùng LLM. Kiểm thử tự động dùng fixture cục bộ.

## Kiểm tra

```powershell
npm run typecheck
npm run lint
npm test
npm run test:e2e
```

E2E cần trình duyệt Playwright và bản build web. Xem [hướng dẫn CI và Docker](docs/operations.md) để chạy bằng Compose.

## Tài liệu

- [Hướng dẫn và kiến trúc](docs/README.md)
- [Quy tắc làm việc](AGENTS.md) và [hiến chương](.specify/memory/constitution.md)
- [Đặc tả tổng](specs/000-master/spec.md)

Người dùng đăng nhập có thể gửi góp ý tại `/feedback`. Trang `/admin` dành cho tài khoản được cấu hình trong `CUTIT_ADMIN_IDS`.
