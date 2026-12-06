# T237 — Tài khoản web

## Chạy local trên PowerShell

Tại thư mục gốc repo, bật SQLite và origin của Host khi khởi động Facade. Dùng lại đường dẫn DB đang chứa dữ liệu guest nếu cần nhập dữ liệu cũ. Dùng cùng hostname `localhost` cho Host, Facade và Google callback.

```powershell
New-Item -ItemType Directory -Force data | Out-Null
$env:FACADE_DB = 'data/facade.db'
$env:AUTH_WEB_ORIGIN = 'http://localhost:3000'
$env:PORT = '4000'
npm run facade
```

Ở terminal khác, chạy `npm run poc:build` và `npm run poc:serve`. Vào [Practice](http://localhost:3000/chat), chọn **Sign in → Create a new account**. Practise, lưu hồ sơ rồi mở **Account → View history** hoặc Progress. Có thể kiểm bằng cửa sổ InPrivate, đăng nhập cùng username và xem lại dữ liệu.

Compose dùng volume SQLite hiện có. Để bật tài khoản bằng Compose, đặt `AUTH_WEB_ORIGIN=http://localhost:3000` trước khi chạy `docker compose up`. Cấu hình triển khai cần Host và Facade cùng site qua HTTPS, với origin của Host khớp chính xác `AUTH_WEB_ORIGIN`.

## Google

Tạo OAuth client loại Web application trong Google Cloud Console. Với cổng local mặc định, đăng ký chính xác redirect URI `http://localhost:4000/auth/google/callback`. Đặt `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` và `GOOGLE_REDIRECT_URI` trong môi trường của Facade rồi khởi động lại. Chỉ dùng secret phía server. [Thiết lập OpenID Connect của Google](https://developers.google.com/identity/openid-connect/openid-connect)

Nếu đã tạo username, đăng nhập tài khoản đó rồi chọn **Link Google**. Nếu tạo tài khoản bằng Google trước, có thể thêm username và mật khẩu trong **Account**. Username chuẩn hóa về chữ thường và Google `sub` chỉ thuộc một tài khoản. Nếu hai cách đăng nhập đã tạo thành hai tài khoản riêng, hệ thống báo xung đột khi liên kết.

## Dữ liệu luyện tập

**Import guest progress → Confirm import** nhập hồ sơ khách nếu hồ sơ tài khoản còn mặc định, đồng thời cộng lượt luyện, trạng thái hoàn tất, buổi luyện và lịch sử còn lưu. Mỗi bản ghi guest chỉ nhập được một lần. Những hội thoại đã bị phiên bản cũ đặt lại trước đây không thể khôi phục. Sau khi bật tính năng, lời thoại đã hoàn tất được lưu để đọc lại kể cả khi bắt đầu buổi luyện mới. Mobile tiếp tục dùng định danh khách.

## Kiểm chứng local

Build, lint, typecheck và 248/248 ca `npm test` đạt. Edge đã chạy đăng ký bằng mật khẩu, lưu dữ liệu guest, nhập qua xác nhận, sửa hồ sơ, đăng xuất, rồi đăng nhập ở phiên trình duyệt mới 390px để đọc hồ sơ, hội thoại và tiến độ. Tab cũ bị từ chối nếu tài khoản trong cookie đã khác. Bộ Facade kiểm tra username trùng hoa/thường, xác thực sai mật khẩu, một lần nhập guest, tách dữ liệu, khởi động lại SQLite và liên kết rồi đăng nhập lại cùng Google `sub` bằng token ký từ provider giả lập. Google thật chờ cấu hình OAuth client.
