# Facade — Plan nghiệm thu

## T219
ReplyParser theo dõi viCompleted; buffer events trước lời thoại, validate vi tối đa4000 ký tự. dialogue-quality kiểm tra Unicode letter ngoài Latin (giữ dấu tổ hợp/số/emoji), và nhóm câu hỏi kết thúc generic trong ba reply gần nhất; không semantic-dedup câu hỏi nghiệp vụ. Recovery có chỉ dẫn riêng, không promote lịch sử lên system. Lỗi transport với partial vi hợp lệ có thể hiển thị phần dở rồi error như trước; không auto-retry khi đã có vi. Stop không flush. Heartbeat SSE giữ hoạt động khi chờ phần vi.

## T217
T218 Files/AC tại ../003-chat-remote/tasks.md. Prompt mô tả comparison/facts, yêu cầu tiêu chí nhất quán, giữ giá/chi tiết hội thoại; validator dùng chung xử lý schema, repair hiện có giữ giới hạn quota.
Adapter parse Retry-After delta-seconds hoặc HTTP-date, fallback 60s, clamp 24h. LlmError thêm retryAfterMs tùy chọn nội bộ, contract SSE giữ nguyên. RateLimiter thêm blockFor/retryAfterMs, dùng clock inject để test. Engine acquire chung cho initial/recovery/repair; catch 429 cập nhật limiter; thông báo chỉ dùng thời gian, không header/response thô.

## T216
Recovery trong engine để mọi attempt qua limiter/budget. Delay 750ms dùng timer có AbortSignal; không retry ở adapter nên tránh nhân số attempts. Memory user cũ nguyên văn (bao gồm text, không chỉ ui_response) cùng giới hạn hiện tại; ưu tiên mới nhất. Prompt giữ quyền quyết định UI của model. Kiểm chứng test provider và Groq thật riêng.

## T215
Output không có lời thoại: buffer các event dịch/UI cho tới khi có vi; nếu EOF thành công nhưng vi rỗng, bỏ toàn bộ parser state và gọi lại đúng một lần với chỉ dẫn format, vẫn tính limiter/budget. Không retry transport/HTTP, không gửi lại lời thoại đã xuất hiện. Schema repair vẫn tối đa một lần riêng.
Parse terminal SSE [DONE]/finish_reason stop, xử lý CRLF qua ranh giới chunk; hủy reader trong finally. Deadline tổng độc lập idle timer, không bị heartbeat kéo dài. Store giữ tối đa 48 tin; prompt giữ 6 tin gần nhất trong 7000 ký tự và tối đa 3000 ký tự lựa chọn UI cũ, nguyên bản, mới nhất trước khi giới hạn, không tóm tắt bằng LLM hoặc suy ra lựa chọn. Bổ sung regression cho ngắt luồng/abort/deadline và lựa chọn cũ.

Giữ contract v0.5, HTTP/SSE qua facade-client, rule-first, SQLite tùy cấu hình. T205 ghi lại endpoint thực tế và thay đổi so với tài liệu Word v0.1 trong docs/acceptance/api-contract.md.

T206: validator là cổng vào dữ liệu UI; kiểm tra cả suggestedTerms.call/self, regionalNote, assumptions và options. Dữ liệu sai trả null/false; không ép kiểu hay suy đoán dữ liệu. Regression test mô phỏng giá trị object, number, null và mảng sai kiểu trước khi vào renderer.

T209: contract additive opt-in, registry scenario_form, catalog typed tại interactive.ts. Mọi input là dữ liệu, không thực thi HTML/URL/action từ LLM. Phạm vi tại ../003-chat-remote/tasks.md.

T210 thay pipeline T209: parser ui bounded, schema strict, opaque ID, active form lưu trong UserRecord (tương thích dữ liệu cũ). Commit schema/history khi done; abort/superseded không commit. Prompt LLM chứa UI protocol và thao tác ở role user. Test provider giả trả UI khác nhau/no UI/malformed; không dùng fixture trong production.

T211: launcher PowerShell nhận base URL/model không bí mật, nhập khóa bằng secure prompt vào environment của process con; không lưu file. Playwright chạy trực tiếp browser với server đã bật, không route mock và không khởi tạo fixture. Đang chờ người dùng chọn provider/model trước khi cấu hình/gọi API.

T211 đổi default launcher sang Gemini API sau lỗi đăng ký Groq. Dùng protocol tương thích hiện có, không thêm SDK. Vẫn yêu cầu nghiệm thu bằng response thật và thao tác web sau khi user cấu hình key.

## T213
HOW: heartbeat SSE comment mỗi 4s (không giả text/UI), clear khi hoàn tất/hủy; kiểm tra finish_reason length; tách rate_limit/daily_budget thông báo; output budget UI 2400, lịch sử tối đa 6 tin và 10000 ký tự. UI sai/truncated báo retryable sau lời thoại, không done; valid null vẫn done. Prompt bỏ khuôn lễ phép quá mức, giữ vai và đại từ rule engine, không bịa cultural rule. Contract additive rich presentation.

T213 cập nhật sau kiểm chứng Groq: tái hiện lỗi UI và raw protocol tags trong lời thoại khi model có prose trước thẻ. Parser giữ preamble bounded tới khi gặp tag hoặc EOF; một lần repair JSON qua cùng provider, cùng quota/budget, không stream raw repair. Không tự dựng form khi model lỗi. Nếu repair vẫn sai → error Retry, không commit. Spec/Files T213 bổ sung reply-parser.ts.

T213 Groq GPT-OSS: dùng max_completion_tokens, reasoning_effort=low, include_reasoning=false theo https://console.groq.com/docs/reasoning và /docs/api-reference. Profile chỉ áp dụng api.groq.com + hai model GPT-OSS, provider khác giữ protocol cũ. Summary từ chối template placeholder {{...}}/${...}. Empty output có thông báo riêng.

## T220
response-quality kiểm tra currency VND có đơn vị rõ ràng, chặn số mới trong câu hỏi chỉ về tổng ngay sau một báo giá duy nhất (không suy đoán giỏ hàng từ nhiều giá/đơn vị). Giữ các assistant quote cũ nguyên văn ở role assistant với giới hạn memory hiện tại. UI language gate kiểm tra dấu tiếng Việt ở explanatory fields sau loại tên lựa chọn, repair cùng pipeline schema. Đây là heuristic bounded, không nhận dạng toàn bộ ngôn ngữ hoặc thay thế ledger; Groq live phải được đánh giá cả nội dung ngoài gate.

## T221
Mở rộng dialogue-quality với kiểm tra payment question, exact normalized repeated questions, và nhóm thông tin quantity/spice/dining đã có trong tin hiện tại hoặc ui_response. UI kiểm tra tương ứng trước render qua một lần repair hiện có. Recovery cung cấp lý do hẹp để model viết lại; không hardcode lời nhân vật, không thêm dependency. Các heuristic không phải semantic evaluator tổng quát. Live harness có chế độ 10 lượt theo chủ đề, kiểm tra cả lời thoại và UI DOM, có bước chủ động hỏi phương thức để không cấm mọi UI payment.

## T222
dialogue-quality nhận diện hẹp các cụm kết kiểu corporate và lời rời cuộc trò chuyện rõ ở cuối tin, giữ ngoại lệ yêu cầu nhắc lại. Dùng recovery chung hiện có, không cắt chuỗi hoặc thay bằng mẫu cố định. Prompt mô tả cách nói theo vai, vẫn dùng đại từ rule engine. Script browser riêng chạy tuần tự 3 tình huống, lưu câu nói/DOM/ảnh, tương tác UI nếu model sinh, không ép phải có form ở mọi tình huống; không mock/fallback.

## T223
response-quality đọc khối lượng rõ từ tin người học/ui_response mới nhất trong history bounded, chuẩn hóa kg/ký/g/gram. Market gate chặn count-only thay cho mass và mass khác (cho phép nêu cả khối lượng yêu cầu và quy đổi). Phí túi được nhận diện theo mệnh đề có túi/phí và VND; câu hỏi giá túi được phép báo giá riêng, chỉ đồng ý rõ mới cho cộng. Không suy diễn trọng lượng từng quả hoặc xây ledger từ mọi câu. Cùng gate dùng cho UI; sửa một lần bằng model, không template.

## T225
Scenario guidance chỉ là mô tả capabilities và cách nói theo vai, không schema cố định; shared registry định nghĩa khả năng UI. Policy thanh toán phân biệt chọn dịch vụ ngân hàng với chọn phương thức trả; giữ dấu khi xét phủ định dùng/đừng. Prompt đồng bộ schema T224; test all8 và những false positives cụ thể, không khẳng định nhận dạng nghĩa tổng quát.

T225 banking guard: chỉ số VND rõ trong ngữ cảnh phí được đối chiếu với learner values (text/array/numeric+unit), không lấy assistant làm nguồn. Kiểm speech trước emit và partial flush; kiểm UI theo label/row/option/fact để giữ ngữ cảnh phí. Dùng cùng một quality recovery/UI repair bounded. Chưa kiểm số bằng chữ, phần trăm hoặc mọi điều kiện ngân hàng. UI repeat gate cho phép người học chủ động yêu cầu xem/chọn lại, vẫn giữ payment và answered-topic gate trước ngoại lệ này. Schema repair nhắc root allowlist và vị trí helpText/optionDetails; không nới validator.
T225 giới hạn UI ngân hàng ở lựa chọn chủ đề/câu hỏi luyện nói. Cổng kiểm tra nhận diện hẹp các nhãn checklist giấy tờ bắt buộc hoặc giấy tờ người học đang có. Chỉ dẫn sửa UI yêu cầu chuyển sang câu hỏi luyện tập và dùng giới hạn sửa hiện có.

T225: dùng yêu cầu sửa nhỏ cho checklist ngân hàng và một lần gọi qua limiter/budget hiện có. Khi repair timeout, hoàn tất text-only. Hủy lượt và các lỗi khác giữ xử lý hiện có.

T225: bổ sung chỉ dẫn cho lần sinh đầu. Áp dụng cổng kiểm tra hẹp theo yêu cầu luyện hồ sơ ngân hàng cho cả thẻ ban đầu và thẻ được sửa. Dùng lượt sửa ngắn hiện có cho lựa chọn lệch chủ đề.
T225: kiểm lời thoại ngân hàng trước khi phát để nhận diện danh sách giấy tờ được khẳng định. Dùng lượt phục hồi chất lượng có sẵn để model chuyển sang hướng dẫn luyện hỏi.
## T226

Tái dùng schema đóng, xác thực cả thẻ ban đầu và thẻ đã sửa. Lỗi riêng của repair hoàn tất bằng chat; vẫn tôn trọng hủy, ngân sách, giới hạn kích thước và cooldown 429.

Chế độ đo nghiệm thu ghi kết quả xác thực của từng thẻ theo requestId. Tỷ lệ dùng các lượt đã hoàn tất stream chính và có thử phát thẻ; không đếm lượt model chọn chat hoặc bị chặn trước khi có đầu ra. Báo riêng độ phủ tình huống và số lần gửi thẻ thành công.

## T228

Chạy tuần tự cùng model thật và một Facade local, giữ thời gian giãn yêu cầu để tránh dồn quota. Dùng log audit đối chiếu thẻ ban đầu và thẻ hợp lệ sau sửa với báo cáo Edge. Sửa lỗi tái hiện được rồi chạy lại đủ tám nếu lượt đầu chưa đạt.

T234: dùng lại nhánh phục hồi sớm và giữ giới hạn hai lần gọi cho stream chính. Sửa schema bằng ví dụ ngắn, bỏ trang trí tùy chọn. Báo cáo Edge ghi cấu hình Retry và tách thông báo lỗi riêng của thẻ khỏi lời nhân vật. Khi bị 429, chờ hết thời hạn do Groq trả về trước một đợt mới.

T235: ghi ca kiểm riêng cho từng tình huống. Đọc dữ liệu thật từ thẻ và DOM trên Edge, kiểm lựa chọn gửi đi, biên nhận và lời thoại sau đó. Khi phát hiện lỗi, thêm kiểm thử hồi quy vào vùng Facade chịu trách nhiệm và chạy lại với Groq.

T237: bật tài khoản khi có SQLite và origin web. Cookie HttpOnly, origin xác định, scrypt, OAuth code với state và PKCE, Google sub duy nhất. Namespace riêng cho tài khoản. Host sở hữu UI Account và truyền chế độ cookie cho Remote.
