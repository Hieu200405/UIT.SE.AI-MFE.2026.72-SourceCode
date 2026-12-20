# Chat Remote — Kế hoạch

- Chat lấy tình huống, hồ sơ và tiến độ qua Facade client. Không import Remote khác.
- Reducer quản lý lượt theo requestId, hủy và bỏ sự kiện muộn. Retry tạo requestId mới.
- Kiểm tra SSE bằng shared-types. Registry hiển thị thẻ được duyệt và văn bản dự phòng khi dữ liệu không hợp lệ.
- Chọn gợi ý chỉ điền ô nhập. Đánh dấu hoàn thành và gửi event sau khi Facade lưu thành công.
- Kiểm bằng contract, chat-state và E2E Chat.
