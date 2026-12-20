# 000 — Đặc tả tổng

## Phạm vi

Cu Tít là nền tảng web responsive hỗ trợ người nước ngoài luyện giao tiếp tiếng Việt. Host tích hợp ba Remote và AI Service Facade. Chuẩn giao diện là [HTML](../../CuTit-Toi-De-Doc.html) và [handoff](../../CuTit-Design-Handoff.md).

## Module

| Module | Phạm vi |
|---|---|
| [Host](../001-host-shell/spec.md) | Bố cục, điều hướng, nạp Remote |
| [Facade](../002-ai-service-facade/spec.md) | Hội thoại, quy tắc, dữ liệu và tài khoản |
| [Chat](../003-chat-remote/spec.md) | Tình huống, hội thoại và tương tác |
| [Progress](../004-progress-remote/spec.md) | Tiến độ và biểu đồ |
| [Personalization](../006-personalization/spec.md) | Hồ sơ người học |
| [CI/Docker](../008-cicd-docker/spec.md) | Kiểm tra và chạy tích hợp |

Phạm vi web gồm học, luyện tập, công cụ, hộ chiếu, tài khoản, bạn bè, góp ý và quản trị. Xem [hiến chương](../../.specify/memory/constitution.md) và [ma trận nghiệm thu](../../docs/verification.md).



## Lịch ôn thẻ

T243 lưu lịch theo người học qua Facade. Thẻ mới hoặc chưa nhớ đến hạn ngay. Khi nhớ được, lịch tăng 1, 3, 7 rồi tối đa 14 ngày. Giao diện hiển thị thẻ đến hạn và lần ôn kế tiếp.

## T248 — LLM duy nhất khi chạy ứng dụng

Facade yêu cầu cấu hình LLM khi khởi động. Không dùng hội thoại kịch bản, fallback mock hoặc API seed phát triển trong ứng dụng. Kiểm thử tự động dùng fixture riêng.
