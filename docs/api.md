# API và sự kiện

Nguồn chuẩn của kiểu dữ liệu là `packages/shared-types`. Endpoint được hiện thực tại `packages/ai-service-facade/src/server.ts`.

| Endpoint | Mục đích |
|---|---|
| GET /health | Trạng thái Facade và chế độ LLM |
| GET /scenarios | Danh mục tình huống |
| GET, PUT /profile | Đọc và lưu hồ sơ |
| GET /progress | Tiến độ, buổi luyện và đề xuất |
| PUT /progress/scenarios/:id/done | Đánh dấu hoàn thành khi đủ điều kiện |
| POST /chat/stream | Mở hội thoại, gửi tin hoặc xin gợi ý qua SSE |

Yêu cầu của khách dùng `x-anonymous-id`. Tài khoản đăng nhập dùng phiên phía máy chủ. Xem kiểu request/response và các endpoint tài khoản, học tập, xã hội trong mã Facade và shared-types.

SSE gồm `text_delta`, `user_translation`, `ui_card`, `needs_clarification`, `error` và `done`. Mỗi sự kiện có `requestId`. Client hủy bằng AbortController và bỏ sự kiện đến muộn. Chỉ lượt tin nhắn hoàn tất mới tăng tiến độ.

Event bus phát `conversationTurnCompleted`, `profileUpdated` và `scenarioStatusChanged`. Bên nhận tải lại dữ liệu từ Facade. UI chỉ dựng thẻ thuộc registry đã duyệt.
