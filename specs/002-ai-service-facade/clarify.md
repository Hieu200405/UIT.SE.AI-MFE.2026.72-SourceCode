
## T211 — 2026-11-12
Cần người dùng cho biết provider/model (hoặc local endpoint) và đã có key chưa. Không gửi key vào chat. Chưa có cấu hình LLM ở environment của agent, chưa có live Facade/local model đang chạy. Chỉ đang chuẩn bị công cụ, chưa nghiệm thu LLM thật.

T211 cập nhật: người dùng chỉ `.env.example`; xác định Groq/llama-3.3-70b-versatile, key trống. Người dùng xác nhận chưa có API key Groq. Đã chuẩn bị launcher nhập ẩn và browser live check, syntax pass; web đang chạy. Chờ người dùng tạo key và nhập tại terminal riêng; chưa gọi provider thật. Tự mở terminal bị policy chặn, không lặp lại thao tác.

Đã đối chiếu nguồn chính thức Groq: llama-3.3-70b-versatile deprecated từ 16/08/2026 (Enterprise được liệt kê riêng); lệnh T211 đổi sang openai/gpt-oss-120b theo model thay thế được Groq đề xuất. Không sửa file mẫu. Chờ API key do người dùng tự tạo/nhập tại máy.

T211 provider hiện hành: Gemini API, base URL https://generativelanguage.googleapis.com/v1beta/openai, model gemini-3.8-flash. User giao agent chọn provider có free tier. Tài liệu Google xác nhận model có free tier, endpoint streaming tương thích, Việt Nam được hỗ trợ. Quyền truy cập/quota dự án thực tế chỉ kiểm chứng sau khi user cấp key qua terminal riêng.

## Yêu cầu tài khoản — 2026-12-01

Yêu cầu đăng ký bằng username/mật khẩu, đăng nhập Google và lưu hồ sơ, hội thoại, tiến độ theo tài khoản xung đột với mục 9 của Constitution. Cần xác nhận cả hai thành viên đồng ý cập nhật phạm vi trước khi sửa Constitution và mở task triển khai.

Phạm vi đề xuất cho lần duyệt là web trước, username duy nhất và hai cách đăng nhập có thể liên kết sau khi xác thực quyền sở hữu. Dữ liệu khách hiện có chỉ gắn với trình duyệt. Nếu chuyển dữ liệu khách vào tài khoản, cần thao tác xác nhận rõ từ người dùng đang giữ dữ liệu khách.

Xác nhận ngày 2026-12-01: người dùng đồng ý phạm vi đề xuất và cập nhật Constitution. Triển khai theo T237.
