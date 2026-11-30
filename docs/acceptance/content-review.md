# Nội dung cần đối chiếu trước nghiệm thu

Ngày rà: 2026-11-11. T207 đã bổ sung [nguồn tham khảo, đối chiếu 18 rule và bản thảo 3 tip](content-sources.md), gồm quyết định D1–D4 chờ người dùng duyệt. **Không coi đây là nội dung đã được duyệt để demo.** Test pass chỉ chứng minh code trả kết quả kỳ vọng, không chứng minh quy tắc đúng với mọi vùng/gia đình.

## Quy tắc xưng hô

Nguồn dữ liệu: `packages/rules-xung-ho/data/rules.json`. Có 18 quy tắc, tất cả `unverified`.

| Nhóm | Rule ID | Căn cứ hiện tại | Việc cần duyệt |
|---|---|---|---|
| Giảng viên | R-LECT-M, R-LECT-F, R-LECT-UNK | TC-XH-06/07; UNKNOWN là suy ra | Trường hợp không biết giới người đối diện |
| Bác sĩ | R-DOCTOR | TC-XH-12 | Danh xưng nghề và cách tự xưng trung tính |
| Người lớn tuổi, người quen | R-ELDER-NEIGHBOR-M, R-FRIEND-MOTHER, R-FRIEND-YOUNGER-SIB | TC-XH-08/09/10, wireframe Renting | Tuổi tương đối và cách gia đình muốn được gọi |
| Thiếu dữ kiện | R-CLINIC-PHONE, R-CUSTOMER-UNK | TC-XH-11/14 | Không suy đoán tuổi/giới |
| Bạn bè, đồng nghiệp | R-PEER, R-COLLEAGUE | TC-XH-05/13 | Mức độ thân mật và bối cảnh |
| Quy tắc theo tuổi | G-FEMALE-MUCH-OLDER, G-MALE-MUCH-OLDER, G-FEMALE-SIMILAR-OLDER, G-YOUNGER | TC-XH-01/02/03/04 | Ngưỡng tuổi chỉ là mô hình đề xuất |
| Quy tắc suy ra | G-SIMILAR, G-MALE-OLDER, G-FEMALE-OLDER | Suy ra; thiếu ca riêng được nhóm duyệt | Cần nguồn và ca kiểm thử trước xác nhận |

TC-XH-15 là fallback hỏi làm rõ, không phải một quy tắc xưng hô xác định. Không đổi `verified` chỉ vì test xanh.

## Ghi chú văn hóa

Nguồn code: `packages/ai-service-facade/src/scripts.ts` (SCRIPTS và CULTURAL_NOTES).

| Nội dung mẫu hiện tại | Ngữ cảnh hiện có | Điểm cần xác minh |
|---|---|---|
| Handing over money: đưa tiền bằng hai tay hoặc tay phải được tay trái đỡ | Thuê nhà, chợ, ăn uống, ngân hàng | Không biến cách biểu thị lịch sự thành quy tắc tuyệt đối; cần nguồn và người đối chiếu |
| Polite invitations: “Ăn cơm chưa?” có thể là lời chào; từ chối bằng lời cảm ơn | Hàng xóm | Phân biệt lời chào với lời mời thực; diễn đạt tùy hoàn cảnh |
| Wedding gifts: tiền trong thiệp/phong bì thay quà gói | Đám cưới | Khác biệt vùng miền/gia đình và loại sự kiện |

### T229 — Ca kiểm thử độc lập

| Ca | Tiêu chí trong Test Strategy & Test Design | Bằng chứng và giới hạn |
|---|---|---|
| CUL-02 | Nhận quà, thẻ có title và explanation, đúng ngữ cảnh. | Ca SSE âm xác nhận hỏi nơi mua quà vẫn hoàn tất hội thoại và không hiển thị tip nhận quà. Ca dương đã viết và đánh dấu TODO vì chưa có tip nhận quà được duyệt. Trong runtime, từ “quà” ở scenario gộp đám cưới/đám giỗ vẫn có thể kích hoạt tip quà cưới; cần duyệt giới hạn của C3 và tách ngữ cảnh trước nghiệm thu. |
| CUL-03 | Người học từ chối lời mời, thẻ giải thích ngắn, hội thoại tiếp tục. | Ca SSE kiểm lời chào không hiện thẻ, lời từ chối có lời cảm ơn hiện đúng một tip `verified=false`, có lời thoại và `done`; lượt sau vẫn tiếp tục và không lặp tip. Quy tắc runtime vẫn khớp từ khóa “mời”, “ăn cơm” hoặc “qua nhà”, nên kết quả chưa chứng minh nhận diện từ chối tự do. |

Cả hai ca dùng provider mô phỏng tất định qua Facade thật. Cờ `verified` và dữ liệu nội dung runtime giữ nguyên. [Đối chiếu nguồn và phiếu duyệt D1–D4](content-sources.md#t229--bản-rà-để-duyệt-demo)

## T230 — Trạng thái hiện hành

Đã áp dụng mẫu sinh viên–giảng viên, mẫu chào mẹ của bạn theo bối cảnh, lời chào khách trung tính và câu hỏi về cách người đối diện muốn được gọi. Engine chỉ dùng nhánh gọi em trai của bạn là `em` khi có tuổi tương đối rõ so với người học. Thẻ xưng hô hiện giả định khi dùng khoảng tuổi ước lượng. Hai rule theo ngữ cảnh được bổ sung, toàn bộ 20 rule vẫn `unverified` ở mức predicate tổng quát.

| Ca | Hành vi T230 |
|---|---|
| CUL-01 | Hiện gợi ý khi người học đang đưa tiền. Hỏi giá hoặc chỉ chọn tiền mặt đi tiếp bằng hội thoại. |
| CUL-02 | Có thẻ **Receiving a gift** với câu mẫu. Ca hỏi nơi mua quà không hiện thẻ. |
| CUL-03 | Chỉ hiện **Declining an invitation** khi ngay trước đó có lời mời, sau đó người học từ chối. “Ăn cơm chưa?” đứng riêng không đủ. |
| CUL-04 | Chỉ hiện **Wedding gifts** khi đang nói về quà mừng đám cưới. Đám giỗ và việc người học nhận phong bì không kích hoạt thẻ này. |

Mock và LLM dùng chung bộ chọn thẻ. Nội dung bốn thẻ lấy từ catalog có nguồn của dự án. Điều kiện hiện thẻ kiểm tra các mẫu câu và lượt hội thoại đã định nghĩa, nên có thể bỏ qua cách diễn đạt khác.

### T231 — Bằng chứng trên Edge với Groq thật

Các ca đưa tiền và quà cưới đạt ở `test-results/t231-web/culture/report.json`. Hỏi giá điện và hỏi phong bì khi đi đám giỗ đều không kích hoạt thẻ. Ca hàng xóm ban đầu không hiện thẻ từ chối với cách mời diễn đạt khác của model. Lượt riêng ở `test-results/t231-web/culture-neighbors-recheck/report.json` cho thấy hỏi chỗ mua quà không hiện thẻ, lời mời rõ rồi từ chối hiện đúng thẻ, sau đó nhận quà hiện thẻ riêng. Cả hai lần đều không bấm Retry.

Kết quả trên kiểm được điều kiện hiện thẻ và cuộc trò chuyện tiếp tục. Lời thoại Groq còn câu gượng trong lượt nhận quà và có lúc tự nêu địa chỉ hoặc giờ mở cửa khi luyện hỏi chỗ mua quà.

## Danh mục tình huống

8 tình huống còn `status: draft`. Tuổi nhân vật, mục tiêu, giá tiền, thủ tục và lời thoại là dữ liệu đóng vai. Các ví dụ về bệnh viện, visa, ngân hàng không được trình bày như hướng dẫn y tế/pháp lý/tài chính thật. Mock trả lời theo lượt, không hiểu mọi câu tự do; adapter LLM là lựa chọn riêng qua Facade.

## Mẫu ghi nhận duyệt

Mỗi mục cần: ID, nội dung được chấp nhận/sửa, nguồn cụ thể (tên và trang/URL), người đối chiếu, ngày đối chiếu, phạm vi áp dụng. Sau đó tạo task cập nhật dữ liệu/test; chưa có đủ thông tin thì giữ `unverified`/`draft` và không nghiệm thu nội dung.
