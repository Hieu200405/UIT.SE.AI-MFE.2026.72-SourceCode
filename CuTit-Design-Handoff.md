# CuTit · Bàn giao thiết kế & hướng dẫn MotionSites
*Cập nhật 04/12/2026 · Prototype thiết kế, không phải ứng dụng production*

## 1. Mở gì, sửa ở đâu?

| Tệp | Dùng để làm gì |
|---|---|
| `CuTit-Sang-Toi-Dong-Bo.html` | **Mốc giao diện mới nhất.** Mở bằng Chrome/Edge, không cần mạng. Chọn Landing / App học / Quản trị; bật Sáng/Tối ngay trên cùng màn. Chọn Mobile để giả lập hoặc mở trực tiếp trên trình duyệt điện thoại. Vào mục lục bản thử để duyệt màn. |
| `CuTit-UI-OpenPencil-v2.fig` | **Bộ khung chỉnh sửa, phiên bản trước** (288 khung/19 trang, có phác thảo). Import vào OpenPencil khi cần chỉnh layer. Không phải bản đồng bộ của HTML và không có motion runtime. Đối chiếu HTML khi dựng lại những phần đã đổi. |
| `CuTit-Design-Handoff.md` | Quyết định thiết kế, khung viết prompt MotionSites 10 mục, thông số motion và prompt CuTit có thể copy. |
| `CuTit-Route-Inventory.csv` | 31 mẫu route của app dùng để rà phạm vi. Một số route có màn mẫu, không đồng nghĩa đã triển khai; Landing và Quản trị duyệt riêng. |

Bộ này không ghi đè tài liệu OpenPencil hiện có và không thay đổi GitHub. HTML là bản duyệt tương tác; có thể sửa bằng trình soạn mã, không import nó như một file thiết kế vào OpenPencil. Bản CSV lưu UTF-8 có BOM để dễ mở bằng Excel.

## 2. Quyết định thiết kế từ các vòng trao đổi

**Tinh thần:** CuTit là hành trình học tiếng Việt như chơi game. Mượn cách Duolingo cho người học biết ngay chặng tiếp theo, nhận phản hồi nhanh và thấy tiến độ; dùng tạo hình chibi anime Nhật/Trung hiện đại làm tham chiếu, không sao chép mascot hay tài sản thương hiệu. Cảnh, vật phẩm, icon và pose nhân vật cùng một phong cách. Làng sớm, Chợ quê, Bến sông là các bối cảnh đề xuất trong bản duyệt, chưa phải bộ địa danh cuối cùng.

**Phân cấp:** Một hành động chính nổi nhất mỗi màn. Ví dụ: Vào chặng → Kiểm tra → Tiếp tục → nhận XP/tem. Chi tiết có chủ đích: biển chỉ đường trên bản đồ, dấu bưu điện trên bộ sưu tập, thẻ hồ sơ trong quản trị. Không rải texture hoặc hình nền đậm dưới đoạn văn, câu hỏi, nút hay bảng.

**Đồng bộ, không đồng phục:** Cùng họ icon nét tròn, nút, badge, mức bo, nhịp spacing và trạng thái. Mỗi khu có dấu hiệu riêng: Học dùng bản đồ/điểm dừng; Luyện dùng sổ tay và thẻ từ; Hội thoại dùng khung truyện; Bạn bè dùng bảng tin/thư; Hồ sơ dùng hộ chiếu/tem; Quản trị dùng phiếu và dấu xử lý, nhân vật chỉ trang trí ở khu giới thiệu. Heading chibi (Baloo 2 trong bản thử), thân bài/nhãn rõ dấu (Be Vietnam Pro). Đọc và thao tác dễ quan trọng hơn tạo hình.

**Sáng/tối:** Giữ nguyên bản sáng. Không tăng cỡ, đổi font/weight/line-height, dời CTA hay đổi kích thước khi bật tối. Landing giữ bảng màu tối và ba bưu thiếp chibi đã được khen; đừng áp nguyên màu hero lên mọi bảng dữ liệu. Trong app và admin, bản HTML mới thử nền graphite, phân lớp thẻ nổi, chữ trắng ấm và đường viền điều khiển có chủ đích. Đây là bản để duyệt, không coi phối màu tối đã được chốt.
- Token tối trong prototype: canvas `#1b1d27`, nav `#202331`, card `#272c3a`, lớp nổi `#303748`, input `#222633`; chữ chính `#f6f0e8`, phụ `#cbd2e0`, CTA mint `#b7e6cb`; hổ phách cho thưởng/focus nếu tương phản phù hợp.
- Dùng token ngữ nghĩa `canvas/surface/elevated/input/text/subtle/border/focus/primary/success/warning/danger`, không chỉnh từng nút cho “sáng hơn”. Trạng thái có chữ/icon, không dựa vào màu. Khi tích hợp, đo tương phản theo nền thực tế: chữ thường 4.5:1, chữ lớn 3:1 và dấu hiệu đồ họa/điều khiển cần thiết 3:1 theo điều kiện WCAG tương ứng. Không xem bảng màu là bằng chứng đạt toàn bộ WCAG.

**Responsive:** Cùng thành phần, cùng trạng thái, khác cách sắp xếp. Desktop dùng cột phụ cho thông tin (không lặp CTA), menu bên và bảng rộng. Mobile ưu tiên một cột, điều hướng trong tầm tay, phần tử tương tác chạm được, bảng chuyển thành mục tóm tắt/chi tiết khi cần. Hover là bổ trợ, không là điều kiện để phát hiện chức năng. Khung HTML trên điện thoại không phải bản build Android/iOS.

## 3. Blueprint cho từng nhóm màn

| Nhóm | Việc người dùng cần thấy/làm | Chi tiết nhận diện và giới hạn |
|---|---|---|
| Landing | Hero giải thích học gì + một CTA bắt đầu. Ba cảnh là ví dụ tình huống. Phần “cách học” mô tả vòng chơi; FAQ chỉ giải đáp câu hỏi mới. | Layers: cảnh → lớp che tạo tương phản → nội dung → thanh điều hướng/badge. Làng/Chợ/Bến phải cùng tạo hình, không dùng ảnh phong cách lạc tông. Không nói lại CTA/giá trị y hệt ở từng section. |
| Onboarding / xác thực | Chọn mục tiêu, biết bước kế tiếp, hiểu lỗi và quyền riêng tư. | Chibi chào một lần; form không nhảy, không dùng chuyển động dài làm chậm thao tác. |
| Lộ trình / bài học / kết quả | Đọc điểm dừng, phân biệt khóa/sẵn sàng/đã qua; chọn đáp án, nhận giải thích, quay về đường học. | Nhân vật hướng dẫn tại mốc quan trọng; dấu tiến độ và tem ở đúng thời điểm. Vùng câu hỏi yên tĩnh. HTML chơi được hai chặng Làng sớm; hai cảnh kia là bản xem. |
| Luyện / phát âm / phương ngữ / camera | Nêu mục tiêu bài, ví dụ, ghi âm/thử lại khi được hỗ trợ; có trạng thái chưa cấp quyền hoặc không có dữ liệu. | Thẻ từ, đường thanh điệu, khung máy ảnh. Dữ liệu và thiết bị ở màn mẫu không thật. |
| Văn hóa / AI / hội thoại | Phân vai, phân biệt nội dung nhân vật AI và chat với bạn, ghi rõ đang chờ/lỗi. | Một minh họa nhỏ hoặc pose đúng bối cảnh; giữ dòng đọc và thao tác ổn định. |
| Bạn bè / thư / cuộc gọi | Thấy lời mời, chưa đọc, đang kết nối hay tính năng chưa mở. | Tem thư, bảng tin, avatar. Không mô tả chat/call giả lập như kết nối thật. |
| Hồ sơ / cài đặt / góp ý | Xem thành tựu, tem, mục tiêu; sửa cài đặt và gửi góp ý. | Hộ chiếu, dấu mốc. Các hàng cài đặt không tranh sự chú ý. Giữ tùy chọn trợ năng giảm chuyển động, không có nút thử motion. |
| Quản trị | Quét KPI → lọc danh sách → mở phiếu → cập nhật trạng thái; báo cáo chat, nhật ký, truy cập. | Kiểu bàn hồ sơ. Badge có chữ, lựa chọn và focus rõ. Sau khi đổi trạng thái, phản hồi ngay tại phiếu và cập nhật bảng. Dữ liệu/auth minh họa, không nối hệ thống. |

Các nhóm màn cần đủ trạng thái: mặc định, focus, chọn, bị khóa/disabled, loading, không có kết quả, lỗi, thành công và quyền bị từ chối (khi có). Một màn chỉ được coi là xong khi xem được cả luồng chính lẫn đường quay lại/thử lại. Dùng CSS responsive hoặc khung desktop/mobile trong công cụ thiết kế, không chỉ thu nhỏ desktop.

## 4. Khung prompt MotionSites bạn gửi: đủ 10 mục

1. **Khóa ngữ cảnh.** Mở đầu bằng “Build a [loại website/app] cho [sản phẩm, người dùng] bằng [stack] với [phong cách hình ảnh]”. Ví dụ tách landing marketing, app học và bảng vận hành; tránh “làm đẹp hơn” không có tiêu chí.
2. **Design system.** Khai báo font heading/body, token màu sáng/tối, nhịp khoảng cách, radius, border/shadow và hiệu ứng dùng lại. Ví dụ gốc có `--background`, `--foreground`, `.liquid-glass` và `.liquid-glass-strong`; đó là ví dụ về cách khóa hệ thống, không phải yêu cầu CuTit phải dùng kính mờ.
3. **Layout theo layer.** Khai báo lớp nền (vector/ảnh/video) → lớp phủ tương phản → nội dung → UI nổi. Với hero CSS có thể dùng container `position: relative`, cảnh `absolute`, nội dung `relative` với z-index rõ; cảnh trang trí không chặn bấm hoặc focus. Panel câu hỏi và bảng admin ưu tiên phẳng, không đặt trên video.
4. **Section spec.** Mỗi section mô tả cùng sáu trường: **Container / Background / Overlay / Content / Position / Responsive**. Bổ sung trạng thái và tiêu chí nhận biết khi có tương tác. Ví dụ postcard hero: ở desktop chia chỗ cho copy và cảnh; ở mobile giữ CTA và lựa chọn cảnh dễ chạm, không ép chiều cao fullscreen hay vị trí tuyệt đối cho chữ.
5. **Component pattern.** Nêu biến thể và trạng thái của CTA, button phụ, badge, card, heading, tab, dialog, ô nhập. Mọi instance dùng lại component; mỗi vùng khác họa tiết và mục đích chứ không phát minh thêm một kiểu nút.
6. **Animation system.** Khai báo engine, trigger, phần tử, thuộc tính/mức đầu → cuối, thời gian, delay/stagger, easing, số lần chạy và reduced-motion. Tách mở màn, scroll, đổi cảnh, phản hồi thao tác. Ví dụ gốc blur → rõ và dịch Y theo từng chữ là cách đặc tả; CuTit không dùng hiệu ứng đó cho đoạn đang đọc hay bảng dữ liệu.
7. **Asset layer.** Ghi asset nào, nguồn/quyền dùng, tỉ lệ và fallback. Bốn lựa chọn trong brief: **(a)** MP4 tự lưu/CDN cho clip ngắn; **(b)** HLS/Mux cho footage dài hoặc nhiều bitrate, nếu thật sự cần streaming; dùng HLS native nếu hỗ trợ rồi mới cân nhắc `hls.js`, không mặc định HLS nhanh hơn MP4; **(c)** GIF/preview để minh họa tính năng, cân nhắc MP4/WebM nếu nhẹ hơn; **(d)** poster tĩnh lúc chưa tải, lỗi hoặc chế độ giảm chuyển động. Brief nêu Pexels/Pixabay/Coverr, R2/S3/CloudFront, Mux và Screen Studio/Kap là lựa chọn, không phải phụ thuộc bắt buộc. CuTit hiện ưu tiên SVG/WebP gốc, font nhúng và chạy offline. Không chép URL CDN của ví dụ.
8. **Constraint.** Khóa điều cấm bằng câu có thể kiểm tra: không thay theme sáng, không tăng size chữ ở theme tối, không lặp ý landing, không dùng ảnh lệch phong cách, không thêm nút motion hay treo câu hỏi lên nền chuyển động. Không bê nguyên ví dụ “cấm tím” hay “toàn chữ thường” nếu không hợp CuTit.
9. **Dependency & runtime.** Khai báo công nghệ thực tế và lý do thêm thư viện. HTML duyệt dùng SVG/CSS/JS + IntersectionObserver; bản tích hợp dùng stack/routing sẵn có. Chỉ chọn Motion/GSAP nếu CSS không đủ cho timeline phức tạp, không cài cả hai mặc định; icon dùng cùng một bộ. Không thêm Mux/HLS khi không có video. Có fallback khi JS/observer hoặc asset lỗi.
10. **Cấu trúc tổng thể.** Viết đúng thứ tự: ngữ cảnh → tokens → layer → section → components → motion → assets → constraints → runtime → checklist. Sau khi AI sinh giao diện, kiểm lại bằng tình huống thật trên desktop/mobile và hai theme, không chỉ nhìn ảnh hero.

## 5. Motion CuTit: tự phát, có mục đích

Thông số dưới đây là điểm đối chiếu từ prototype và đề xuất triển khai, không phải motion đã được duyệt trên mọi màn. Ưu tiên `transform/opacity`, intro chỉ ở vùng trang trí và không làm chậm CTA.

| Khi nào | Hiệu ứng / nhịp dùng làm mốc | Bản giảm chuyển động |
|---|---|---|
| Vào Landing | Bưu thiếp xuất hiện một lần khoảng 940 ms; các lớp mây/đèn/đốm trang trí chạy một lượt ≤4.2 s, rồi đứng yên. Copy và CTA đọc/bấm được ngay. | Cảnh tĩnh ở khung cuối; vẫn thấy tiêu đề và CTA. |
| Cuộn đến section Landing | Nội dung vào nhẹ (opacity + dịch ngắn) khoảng 660 ms, một lần khi lọt vào khung nhìn. Không scrub cả trang, không để nội dung vô hình nếu observer lỗi. | Hiện ngay. |
| Đổi một trong ba bưu thiếp | Trigger là chọn tab cảnh; thay lớp cảnh, mascot bước ngắn ~730 ms và lớp chuyển nhẹ ~710 ms; giữ tab và nội dung ổn định. Bấm nhanh hủy thay đổi cũ, cảnh cuối cùng được chọn phải thắng. | Đổi trực tiếp; lựa chọn có trạng thái rõ. |
| Nút/tương tác cơ bản | Nhấn nhẹ ~110 ms; hover chỉ khi thiết bị có con trỏ. Khi đổi màn ưu tiên chuyển ngắn, không đợi animation để nhập liệu. | Viền/focus đổi ngay. |
| Mở chặng / tiến độ | Vệt đường ~520 ms, mốc được nhấn ~250 ms với trễ ngắn. Chỉ nhấn nơi sắp làm/đã mở; không nháy liên tục. | Điểm dừng và trạng thái thể hiện bằng chữ/icon. |
| Đúng / sai / thử lại | Phản hồi ~220 ms, biểu cảm chibi và dòng giải thích; không rung cả màn khi sai. Cho xem lại đáp án và sửa được ngay. | Dòng phản hồi và icon hiện ngay. |
| Qua chặng | Mascot bật nhẹ ~850 ms, vé XP ~550 ms (trễ ~130 ms), tem ~520 ms (trễ ~400 ms). Chỉ phát một lần cho lần nhận thưởng, không che nút về bản đồ. | Hiện XP, tem và trạng thái hoàn thành ngay. |
| Mở mục / phiếu quản trị | Chuyển mục bằng opacity/dịch ngắn (panel mẫu ~560 ms), chi tiết phiếu ~390 ms. Không chờ animation để đọc bảng hoặc lọc; không chạy lại cả bảng sau mỗi thay đổi. | Hiện kết quả ngay; giữ vị trí đọc và focus. |

Nhịp thoát mềm trong mẫu: `cubic-bezier(.18,.76,.24,1)`; overshoot nhẹ kiểu dấu đóng: `cubic-bezier(.2,.91,.32,1.28)` chỉ dùng cho nhân vật/tem. Với tùy chọn app hoặc `prefers-reduced-motion: reduce`: tắt chuyển động trang trí, giữ kết quả thao tác tức thì; không tự bật lại, không có nút Play/Replay/Test motion. Nếu thêm video tự chạy sau này, chuẩn bị poster, không phát âm thanh tự động và đánh giá yêu cầu tạm dừng trước khi tích hợp.

## 6. Prompt CuTit · Copy từ đây

> **Build** một bộ giao diện cho CuTit, app học tiếng Việt theo chặng như chơi game, gồm landing công khai, app học responsive và quầy quản trị. Dùng stack hiện có của repo khi tích hợp; nếu làm prototype độc lập, dùng HTML/CSS/JS với SVG/WebP nội tuyến. Thẩm mỹ: chibi anime hiện đại trong bối cảnh Việt Nam, lấy vòng lặp học và thứ bậc hành động làm cảm hứng từ Duolingo, không sao chép nhận diện. Dùng bản HTML đi kèm làm mốc giao diện, file FIG cũ làm bộ khung.
>
> **Design system:** Khóa typography và kích thước từ bản sáng (Baloo cho tiêu đề, Be Vietnam Pro cho nội dung trong prototype); bảo toàn dấu tiếng Việt. Định nghĩa token màu ngữ nghĩa, khoảng cách, bán kính, border và focus. Theme tối chỉ đổi màu/lớp nền/viền/bóng khi cần, không đổi font, kích cỡ, vị trí hay thứ tự thao tác. Giữ palette tối của Landing; app và admin dùng các bề mặt đọc dịu, rõ trạng thái.
>
> **Layers:** Mỗi cảnh có nền → lớp che → nội dung → UI nổi. Tách cảnh và mascot khỏi câu hỏi, ô nhập, bảng. Giữ đọc/bấm được ngay cả khi ảnh chưa tải. Với mỗi section/màn khai báo Container, Background, Overlay, Content, Position, Responsive.
>
> **Sections:** Landing = hero có một CTA → ba bưu thiếp đổi cảnh thống nhất → các bước học riêng biệt → FAQ không lặp. App = onboarding → bản đồ → học/luyện → đúng/sai → XP/tem → quay lại đường học; thêm hội thoại/công cụ/bạn bè/hồ sơ/cài đặt theo CSV. Admin = KPI → bộ lọc và danh sách → phiếu chi tiết → trạng thái/nhật ký → truy cập. Phân biệt bản mẫu và tính năng thật.
>
> **Components:** Dùng lại CTA chính/phụ, card/heading, tab, badge có chữ, nút chặng, input, dialog và trạng thái. Mỗi vùng có một vật phẩm nhận dạng riêng; mọi màn cùng hệ thống. Desktop dùng menu bên/cột phụ, mobile một cột, điều hướng dễ chạm; không phụ thuộc hover.
>
> **Animation:** Lấy chuyển động tự phát theo nhịp của mục 5. Landing có intro, reveal theo scroll và chuyển lớp khi đổi cảnh; app có vệt tiến độ, phản hồi đáp án và thưởng; admin chỉ dùng chuyển nhẹ để định hướng. Khai báo trigger, property, thời lượng, easing, trễ/stagger, số lần, điều kiện hủy và fallback cho từng chuyển động. Không có nút motion. Tôn trọng giảm chuyển động trên hệ điều hành và trong app.
>
> **Assets:** Dùng cùng bộ nhân vật/pose, bối cảnh Làng–Chợ–Bến và icon/vector gốc. Chi tiết dồn vào bưu thiếp, biển chỉ đường, phần thưởng; không đặt ảnh rực dưới chữ. Ghi file nào dùng cho mục nào, tỉ lệ, giấy phép và poster. Không hotlink asset ví dụ; chỉ thêm MP4/HLS nếu có mục tiêu rõ.
>
> **Constraints & runtime:** Không sửa bản sáng, không thao tác gì với bản OpenPencil chính hay GitHub nếu chỉ xuất prototype. Không thêm dependency animation/video nếu CSS và asset tĩnh đủ. Có kiểm tra responsive, nền tối, bàn phím, giảm chuyển động, offline và lỗi asset.
>
> **Đầu ra:** Prototype chạy được + bảng inventory nêu từng màn/trạng thái và phần mô phỏng + bảng motion theo sự kiện. Kèm checklist và nếu có file thiết kế, ghi rõ phiên bản nào đồng bộ với prototype. Không tự đánh dấu bản UI tối là đã được duyệt.

## 7. Checklist sử dụng lại

- So Sáng/Tối **trên cùng màn và cùng viewport**: vị trí CTA, kích thước typography, chiều rộng cột và wrapping không đổi vì đổi theme. Tập trung thử đọc Lesson và bảng Quản trị, không chỉ hero.
- Thử 320/390/810/1440 px trong trình duyệt; kiểm một tay, zoom, bàn phím, focus, nhãn trạng thái, bảng dài. Kiểm máy Android/iOS thật trước khi nói đã hỗ trợ native.
- Thử đổi ba cảnh nhanh, cuộn vào reveal, đúng/sai/thử lại, thưởng và đổi trạng thái admin. Kiểm cả giảm chuyển động hệ thống và app, ảnh lỗi, không mạng. Không dùng chỉ số tương phản vài mẫu để kết luận mọi màn đều đạt.
- Kiểm trạng thái, copy có dấu và vật phẩm nhận diện cho từng nhóm; nếu là màn mẫu hoặc chưa phủ, ghi rõ thay vì đánh dấu hoàn tất.
- Tham chiếu: [MotionSites](https://motionsites.ai/) và khung 10 mục bạn gửi; [Material 3 color system](https://m3.material.io/styles/color/the-color-system/); [WCAG: Contrast Minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html), [Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html).
