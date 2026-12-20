# Hiến chương Cu Tít

Đây là hiến chương duy nhất của dự án. Thay đổi hiến chương cần sự đồng ý của cả hai thành viên.

## Nguyên tắc bắt buộc

1. **React** — `react` và `react-dom` là singleton qua Module Federation. Giữ phiên bản đồng bộ giữa các package.
2. **CSS** — Cô lập style của từng Remote bằng CSS Modules hoặc Tailwind có prefix. Host quản lý reset toàn cục.
3. **Lỗi** — Host bọc từng Remote bằng Error Boundary độc lập. Xử lý lỗi bất đồng bộ để lỗi không làm sập ứng dụng.
4. **AI** — Mọi lời gọi LLM và Web Speech đi qua `packages/ai-service-facade`.
5. **Ranh giới** — Remote không import chéo. Dùng event bus để báo thay đổi, shared-types cho kiểu dữ liệu và Facade cho dữ liệu chuẩn.
6. **Xưng hô và văn hóa** — Dùng dữ liệu có cấu trúc, nguồn và kiểm thử trong `packages/rules-xung-ho`. LLM chỉ diễn giải quy tắc. Không suy đoán giới tính khi người học chưa cung cấp hoặc chọn “Prefer not to say”.
7. **Kiểm thử** — 15 ca TC-XH-01 đến TC-XH-15 phải đạt trước khi merge thay đổi prompt hoặc quy tắc.
8. **Bí mật** — Không đưa khóa vào repo, prompt hay bundle. Không đọc hoặc ghi `.env` và secret. Không tạo UI nhập khóa API.
9. **Phạm vi** — Cu Tít là web responsive cho người nước ngoài học giao tiếp tại Việt Nam. Dùng `CuTit-Toi-De-Doc.html` cho giao diện sáng và tối. Giữ các nhóm tính năng web đã duyệt trong T238–T242, gồm tài khoản username/mật khẩu hoặc Google. Native Mobile thuộc repo riêng.
10. **Công việc** — Đọc spec, plan và tasks của module. Chỉ sửa file trong `Files` của task được giao. Không thêm dependency chưa duyệt. Khi mơ hồ, ghi câu hỏi vào `clarify.md` của module và chờ trả lời.
11. **UI từ AI** — Chỉ dựng UI qua registry đã duyệt. Không render HTML tùy ý. Schema hoặc loại lạ phải hạ cấp thành văn bản.
12. **Stream** — Gắn `requestId` cho sự kiện và bỏ sự kiện đến muộn của request đã hủy.
13. **Nguồn văn hóa** — Gắn nhãn “Sample/chưa kiểm chứng” cho nội dung chưa đối chiếu nguồn. Không đưa nội dung đó vào demo nghiệm thu.
14. **TypeScript** — Giữ chế độ strict. Nếu cần `any`, ghi rõ lý do.
15. **Git** — Mỗi task có commit nhỏ theo Conventional Commits, mỗi spec có branch riêng.

## Nghiệm thu

- Theme sáng và tối giữ bố cục, thao tác; hỗ trợ bàn phím, màn hình nhỏ và giảm chuyển động.
- Cô lập dữ liệu theo người dùng. Kiểm tra quyền sở hữu và quyền quản trị ở máy chủ.
- Kiểm thử luồng với dữ liệu lưu thật, gồm lỗi, thử lại và từ chối quyền.
- Build, lint và test phải đạt. Kiểm chứng acceptance criteria, ghi mã task, file sửa và cách kiểm tra trong PR.
