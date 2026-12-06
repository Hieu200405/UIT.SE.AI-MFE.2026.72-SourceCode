# 003 – Plan (HOW) – cần người duyệt trước khi tạo tasks

| Quyết định | Lý do | Phương án đã loại |
|---|---|---|
| Rule-first: `resolveAddressTerms(context)` hàm thuần trong packages/rules-xung-ho; LLM chỉ diễn giải lý do và dịch EN, qua Facade. | Kiểm thử tất định bằng 15 ca, không tốn quota. | Giao LLM quyết định xưng hô. |
| Mô hình trạng thái lượt (`TurnState`) dùng reducer thuần theo requestId. | Dễ test hủy/muộn/lỗi; không lẫn lượt. | Nhiều useState rải rác. |
| Parse mọi SSE bằng `parseStreamEvent` (shared-types); null → bỏ qua + log, không crash. | Contract test được; an toàn (Constitution #11). | Tin payload trực tiếp. |
| UI registry là map `type → component` (3 loại); không có component hành động nhạy cảm. | Không thực thi nội dung AI. | Render HTML từ AI. |
| Practice badge lấy từ `GET /progress` qua Facade client; cache ngắn, refetch khi nhận event cục bộ. | Không import chéo Remote (Constitution #5). | Import selector từ Progress. |
| Retry = tạo requestId mới + gửi lại nội dung cũ; abort request cũ. | Tránh sự kiện muộn của request lỗi. | Dùng lại requestId. |
| Feature flag đọc từ config Host truyền qua props: `ui.hint`, `ui.micButton`. | Cắt giảm nhanh Should-have. | Hard-code. |
| Strategy cho chế độ phản hồi (1.9) chỉ đặt sẵn interface, chưa làm UI. | Nice-to-have. | – |

Rủi ro: streaming + abort (test với mock stream trước); MF cấu hình (PoC Ngày 15).

## T204 — Kiểm thử nghiệm thu 2026-11-11

Playwright sở hữu server thử nghiệm, không tái sử dụng server đang chạy của người phát triển. Facade test dùng bộ nhớ và mock, vô hiệu cấu hình LLM/SQLite kế thừa từ môi trường; không đọc .env. Chạy 22 ca trên Chromium hoặc Edge có sẵn qua PW_CHROMIUM_PATH.

## T209
Registry thêm scenario_form được user duyệt. Facade sở hữu định nghĩa form cho 8 scenario; client chỉ render select/text/textarea. ChatRequest có interactive và interaction; retry dùng nguyên payload với requestId mới. Mobile không opt-in nên giữ luồng cũ. Files/AC tại tasks.md.

## T210 — Kiến trúc hiện hành (thay T209)
LLM stream lời thoại và block <ui> JSON tùy chọn. Facade buffer/validate block trước ui_card; server cấp formId và lưu schema được phát ở turn done. Client render generic registry, không biết trường goal/detail/sentence cố định. Khi submit, server đối chiếu active form theo user/scenario, dựng structured user message từ labels+values đã validate. UI cũ hết hạn sau turn mới; hủy/lỗi giữ khả năng Retry. Không thêm dependency. Files/AC tại tasks.md.

## T212
Giữ contract hiện tại: model vẫn quyết định kind/fields/options/title và có thể không sinh UI. Renderer chọn cách trình bày theo kind, không tra tên scenario/từ khóa. Dùng CSS prefix chat, motion giảm theo prefers-reduced-motion, native inputs cho bàn phím. Form inactive thu gọn với details xem lại; sent ref phân biệt thao tác gửi thật và form bị thay bằng chat. Không thêm sửa form đã hết hạn (server chỉ chấp nhận active form). Không đổi rules/culture.

## T213
T218: schema additive v0.9, optionDetails.facts bounded; renderer tạo bảng tiêu chí bên trong các thẻ chọn, responsive một cột trên mobile cho comparison; live selection preview dùng state sẵn có. Bằng chứng Groq riêng test fixture.
HOW: mở rộng scenario_form tương thích ngược bằng metadata được validate; model chọn presentation, mô tả option và summary. Render icon registry + summary dl; không HTML hay ảnh URL từ model. Minh họa SVG React tự vẽ (phố, xe đạp, hàng quán, mái ngói), palette giấy/ngói/xanh, dùng ở Practice và Sidebar/header. Không đổi shell/Remote khác. Lỗi UI chuyển sang error retryable; giữ text đã nhận, Retry dùng request cũ.

## T224
Contract additive: purpose enum clarify/compare/prepare/practice/review; helpText tùy chọn; multi_choice trả string[] được đối chiếu options và giới hạn lựa chọn; number trả numeric string được kiểm tra min/max/step/unit. Renderer generic, native controls và CSS prefix chat; không biết scenarioId. Không dependency mới, mobile không opt-in nhưng kiểm tra typecheck tương thích.
## T226

Thêm ba loại field đóng trong scenario_form. Ghép câu và thứ tự gửi mảng theo thứ tự thao tác; sửa câu gửi chuỗi. Dùng nút có nhãn, điều khiển bàn phím và preview hiện có.

## T227

Ảnh minh họa raster nội bộ, tham chiếu theo ba nhóm scenario. Dùng cùng hệ màu và họa tiết gạch cho Practice và Chat. Phần nhìn nằm trong CSS scoped của Chat Remote, giữ registry và dữ liệu văn hóa hiện có.

T236 tham khảo cách Busuu tổ chức lựa chọn và cách Memrise đặt câu luyện cùng bản dịch. Dùng ảnh Việt Nam nội bộ, kiểu chữ hệ thống và CSS scoped. Kiểm điều hướng, lọc, hội thoại và thao tác thẻ trên Edge.
