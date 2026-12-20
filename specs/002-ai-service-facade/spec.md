# 002 — AI Service Facade

## Phạm vi

Facade cung cấp HTTP/SSE cho hội thoại, hồ sơ, tiến độ, bài học và dữ liệu tài khoản. Hợp đồng kiểu nằm trong `packages/shared-types`, API hiện thực tại [docs/api.md](../../docs/api.md).

## Yêu cầu

- Tính xưng hô bằng `rules-xung-ho` trước khi gọi LLM. Thiếu dữ kiện thì hỏi làm rõ; không suy đoán giới tính.
- Mở hội thoại, trả lời và gợi ý đều gọi LLM. Thiếu cấu hình thì dừng khởi động. Lỗi provider được trả về cho client.
- Truyền sự kiện theo `requestId`. Hủy lượt không ghi tiến độ. Chỉ lưu lượt hoàn tất và dữ liệu hợp lệ.
- UI động theo schema đã duyệt. Sửa đầu ra tối đa theo giới hạn hiện có, giữ giới hạn thời gian, lượt gọi và ngân sách.
- Giữ lịch sử có giới hạn. Chỉ dùng nguồn văn hóa đã ghi nhận; nội dung chưa xác minh giữ nhãn Sample.
- Dữ liệu người học được tách theo định danh hoặc tài khoản. SQLite lưu bền khi có cấu hình.

## Nghiệm thu

- TC-XH-01…15 đạt; kiểm hợp đồng SSE, hủy, thử lại và lỗi provider bằng fixture.
- Gợi ý điền vào ô nhập sau khi người học chọn. Lượt lỗi không tăng tiến độ.
- Kiểm tra lưu và nạp dữ liệu sau khởi động lại SQLite. Xem [kiểm thử](../../docs/verification.md).
