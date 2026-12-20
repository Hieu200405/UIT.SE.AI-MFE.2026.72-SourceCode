# Chạy dự án

## Local

Dùng Node 22 và npm. Đặt `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY` trong môi trường máy chủ. Provider cần hỗ trợ streaming tương thích OpenAI. Giữ khóa ngoài repo và giao diện.

```powershell
npm ci
npm run poc:build
npm run dev
```

Mở [localhost:3000](http://localhost:3000). Remote dùng cổng 3001–3003, Facade dùng 4000. Thiếu cấu hình LLM thì Facade dừng.

Có thể dùng `.\scripts\start-live-llm.ps1` để chạy riêng Facade và nhập khóa qua lời nhắc PowerShell. Hoặc chạy `npm run facade` khi đã đặt biến môi trường. Đặt `FACADE_DB` tới đường dẫn SQLite để lưu dữ liệu qua lần khởi động. Tài khoản web cần `AUTH_WEB_ORIGIN` và SQLite. Google cần cấu hình OAuth của dự án. Sau khi đăng nhập, người học có thể xác nhận nhập tiến độ khách một lần.

## Docker và CI

Đặt biến LLM trong môi trường chạy Compose, sau đó chạy `docker compose up --build -d --wait`. Kiểm tra `docker compose ps` và `docker compose logs --tail 80` khi cần. Dừng bằng `docker compose down`.

Workflow `.github/workflows/ci.yml` chạy kiểm thử trên pull request. Health xác nhận Facade khởi động, chưa xác nhận provider trả lời thành công.

## Kiểm tra LLM thật

Chạy Host và Facade rồi dùng `node scripts/verify-live-ui.cjs`. Bài kiểm tra gọi provider và có thể tính phí. Đối chiếu lời thoại, lựa chọn và báo cáo trong `test-results/live-llm`.
