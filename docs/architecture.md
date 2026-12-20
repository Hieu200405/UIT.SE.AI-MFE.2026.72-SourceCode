# Kiến trúc Cu Tít

Host quản lý bố cục, điều hướng và tải ba Remote qua Module Federation. Mỗi Remote có Error Boundary riêng. React và React DOM dùng singleton.

| Thành phần | Vai trò |
|---|---|
| `apps/host` | Điều hướng, học tập, tài khoản và các màn web |
| `apps/chat-remote` | Tình huống và hội thoại |
| `apps/progress-remote` | Tiến độ và biểu đồ |
| `apps/personalization-remote` | Hồ sơ người học |
| `packages/ai-service-facade` | API, LLM, hội thoại và lưu dữ liệu |
| `packages/rules-xung-ho` | Quy tắc xưng hô và nguồn |
| `packages/shared-types`, `facade-client`, `event-bus` | Hợp đồng, client và tín hiệu giữa Remote |
| `packages/chat-state`, `chart-geometry` | Trạng thái hội thoại và hình học biểu đồ |

Chat gửi yêu cầu qua Facade client. Facade áp dụng quy tắc xưng hô rồi gọi LLM và trả SSE. Client kiểm tra sự kiện, cập nhật đúng request hiện hành. Khi hoàn tất, Chat báo qua event bus để Progress tải lại dữ liệu từ Facade.

Host tải Remote theo URL cấu hình lúc chạy. Remote cô lập CSS bằng prefix và không import chéo. Event bus chỉ báo thay đổi; dữ liệu chuẩn nằm ở Facade. SQLite lưu dữ liệu khi có `FACADE_DB`, bộ nhớ mất dữ liệu khi khởi động lại.

MFE tăng tính độc lập khi triển khai và xử lý lỗi, đồng thời cần quản lý phiên bản và cấu hình nhiều ứng dụng. Chưa có benchmark SPA tương đương để kết luận về hiệu năng.
