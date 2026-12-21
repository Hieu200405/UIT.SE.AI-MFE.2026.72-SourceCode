# Facade — Quyết định

- Phạm vi tài khoản web đã được duyệt trong T237.
- LLM là bắt buộc khi chạy ứng dụng theo T248. Fixture chỉ dùng cho kiểm thử.
- Nội dung văn hóa và giới hạn nguồn theo [bản đối chiếu](../../docs/content-review.md).

## T251 — UI trong mỗi lượt chat

- Đã duyệt T251. Chat yêu cầu gợi ý dự phòng khi LLM không cung cấp form hợp lệ.
- Facade tạo gợi ý theo ngữ cảnh qua LLM và kiểm tra trước khi gửi. Nếu provider lỗi hoặc hết giới hạn, hội thoại vẫn hoàn tất.
