# Facade — Tasks nghiệm thu

## T219 — Kiểm tra chất lượng lời thoại trước khi hiển thị (2026-11-19)
- Files: specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/ai-service-facade/src/{dialogue-quality,engine,prompt,reply-parser,llm}.ts; packages/ai-service-facade/test/llm.test.ts; scripts/verify-live-ui.cjs; docs/acceptance/dialogue-quality.md.
- AC: chữ ngoài Latin trong vi không bị stream ra; câu kết generic lặp gần đây được yêu cầu viết lại, không chặn câu hỏi nghiệp vụ hoặc yêu cầu nhắc lại; tối đa một recovery chung với empty/network, cùng limiter/budget; không commit lượt/UI lỗi; Stop/partial failure giữ hành vi có kiểm chứng; test hồi quy, build/lint/typecheck/E2E và Groq web thật. Không dependency/secret/quy tắc văn hóa mới.
- Kết quả: 184/184 test, LLM cuối58/58, E2E28/28, build/lint/typecheck pass. Groq thật comparison→submit→4 followups pass kiểm tra hệ chữ/generic closer, không Retry; còn lỗi tổng tiền/ngôn ngữ facts ngoài gate. Bằng chứng/giới hạn: docs/acceptance/dialogue-quality.md. Chưa commit/push/PR.

T218: UI so sánh và lời thoại tự nhiên, Files/AC tại ../003-chat-remote/tasks.md; triển khai trên codex/t218-rich-agent-ui, giữ các thay đổi T216/T217 chưa commit.

## T217 — Tôn trọng thời gian chờ của provider (2026-11-18)
- Files: specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/ai-service-facade/src/{llm,engine}.ts; packages/ai-service-facade/test/llm.test.ts; docs/acceptance/provider-cooldown.md.
- AC: HTTP429 đọc Retry-After dạng giây/ngày HTTP; header thiếu/sai dùng 60s, giới hạn tối đa 24h; limiter dùng chung giữ cooldown, không gọi provider hoặc reserve budget khi bị chặn; hết hạn gọi được; message thời gian còn lại; không tự retry429, không commit lượt lỗi. Test deterministic, build/lint/typecheck/E2E. Không gây 429 thật để kiểm thử, không secret/dependency mới.
- Kết quả: 177/177 tests (LLM 52/52), E2E 27/27, build/lint/typecheck pass. Bằng chứng/giới hạn tại docs/acceptance/provider-cooldown.md. Không gọi Groq mới trong T217, không commit/push; giữ thay đổi T216 có sẵn.

## T216 — Network recovery và tránh hỏi lặp (2026-11-18)
- Files: specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/ai-service-facade/src/{engine,prompt,llm}.ts; packages/ai-service-facade/test/llm.test.ts; scripts/verify-live-ui.cjs; docs/acceptance/agent-network-dialogue.md.
- AC: retry network tối đa một lần trước khi xuất lời thoại, chung ngân sách recovery empty, delay hủy được, không retry HTTP/429/timeout hoặc partial speech; không double commit. Giữ câu trả lời text cũ trong ngân sách memory, prompt không ép hỏi tiếp/thanh toán khi người học hỏi khác. Test hồi quy và browser Groq 10 followups, ghi rõ lỗi và giới hạn nếu có.
- Kết quả: npm test 173/173, LLM 48/48; Groq cuối 10/10 followups, không Retry/error, không hỏi lại thanh toán sau chọn tiền mặt, không lộ UI JSON; chi tiết và các lần live thất bại giữ tại docs/acceptance/agent-network-dialogue.md. Chưa commit/push/PR.

## T215 — Ổn định hội thoại Agent (user giao 2026-11-17)
- Files: specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/ai-service-facade/src/{llm,prompt,store,engine}.ts; packages/ai-service-facade/test/llm.test.ts; docs/acceptance/agent-stability.md.
- AC: ngắt SSE không có terminal không được done/commit; stream có heartbeat vẫn hết hạn tổng; abort trước request không gọi provider; dọn reader khi lỗi/hủy; lựa chọn UI đã commit còn trong context sau hơn 6 tin, bounded và không nâng thành system instruction; reset phiên xóa lịch sử; build/lint/typecheck/test pass. Kiểm chứng LLM thật nếu môi trường sẵn sàng, ghi rõ giới hạn.
- Không thêm dependency, không đọc secret, không đổi registry/quy tắc văn hóa, không tự retry 429 hoặc thay provider bằng mock.
- Branch: codex/t215-agent-stability. Trạng thái: đang triển khai.
- Bổ sung sau live test: provider trả UI nhưng không có vi sau submit; cho phép đúng một lần phục hồi empty qua cùng provider, cùng limiter/budget. Không hiển thị UI/translation của output rỗng, không retry HTTP/429, lỗi cả hai lần không commit. Thêm regression tương ứng.
- Kết quả: triển khai xong đợt sửa; npm test 167/167, LLM 42/42, E2E cuối 27/27, build/lint/typecheck pass. Live Groq sinh UI/submit và 4 followups, sau đó network; chưa nghiệm thu 10 followups. Bằng chứng/giới hạn: docs/acceptance/agent-stability.md. Chưa commit/push/PR.

T205 và T206: Files/AC tại `../000-master/tasks.md`. T206 hiện thực yêu cầu FR-1, Constitution #11 và Chat AC-4; không thay đổi schema hợp lệ hoặc thêm loại thẻ.
T209: xem Files/AC và trạng thái tại ../003-chat-remote/tasks.md.
T210: Files/AC tại ../003-chat-remote/tasks.md; thay biểu mẫu cố định T209.

## T211 — Cấu hình và nghiệm thu LLM thật trên web
- Người dùng yêu cầu chạy provider thật, không giả lập. Phiên hiện chưa có biến LLM_API_KEY/LLM_BASE_URL/LLM_MODEL; health 4000/4010 và local model 11434/1234 không kết nối được.
- Files: scripts/start-live-llm.ps1; scripts/verify-live-ui.cjs; docs/acceptance/live-llm.md; specs/002-ai-service-facade/{spec,plan,tasks,clarify}.md.
- AC: người dùng chọn provider/model; khóa nhập riêng trên máy, không vào chat/file/log; Facade chạy mode llm, fallback=error, dev=false; trình duyệt thật gửi hội thoại, nhận UI model, thao tác rồi nhận phản hồi tiếp; lưu bằng chứng thật và giới hạn. Không tuyên bố pass khi chưa gọi provider thật.
- Trạng thái: chuẩn bị công cụ; chờ provider/model và cấu hình khóa tại máy.

T211: công cụ đã chuẩn bị; chưa nghiệm thu do người dùng chưa có key Groq (đã xác nhận). Bằng chứng và bước tiếp theo: docs/acceptance/live-llm.md. Không đánh dấu hoàn tất LLM thật.

T211 tiếp tục 2026-11-12: user giao chọn nhà cung cấp miễn phí thay Groq signup_blocked. Chọn Gemini API qua Google AI Studio, gemini-3.8-flash theo pricing/docs hiện hành. Phạm vi Files T211 giữ nguyên; launcher đặt default Gemini nhưng vẫn nhận tham số override. Chờ người dùng tự tạo/nhập key; không giả lập hoặc coi cấu hình là bằng chứng LLM thật đã chạy.

T211 2026-11-13: có key do user nhập tại máy, đã quan sát health llm/dev=false; nghiệm thu thật chưa pass do lỗi provider http_503 (user xác nhận log). Hiện process Facade không còn chạy; cần user mở lại launcher, không còn ở trạng thái chưa tạo key. Host đã được khởi động lại. Chưa có bằng chứng UI do model thật sinh.

T211 kiểm tra lại sau user khởi động Facade (2026-11-13): Host HTTP200, health {ok:true,dev:false,mode:llm}. Chạy browser thật hai lần, chờ 10 giây giữa hai lần; cả hai dừng ở lời chào với thông báo “The AI service is busy”. Chưa có UI/interaction pass. Không suy diễn mã HTTP mới từ thông báo chung; mã http_503 là log user cung cấp ở lượt trước. Đề xuất thử gemini-3.5-flash-lite bằng tham số launcher trong cùng tài khoản; chưa chạy model đó, chưa đổi default.

T211 hoàn tất kiểm chứng cơ chế ngày 2026-11-13: sau user chạy model mới, browser thật exit 0/status passed, health llm/dev=false. AI sinh chọn món, độ cay; chọn Không cay được phản ánh trong câu trả lời, sau đó AI sinh UI Payment. Đã đối chiếu ảnh và DOM. Launcher mặc định gemini-3.5-flash-lite; tên model dựa trên lệnh user xác nhận, health không công bố model. Bằng chứng/giới hạn tại docs/acceptance/live-llm.md. Không đồng nghĩa nghiệm thu toàn sản phẩm hoặc nội dung văn hóa.

T211 kiểm chứng Groq 2026-11-16 theo yêu cầu user: Node nạp .env tại runtime, agent không mở/in/sửa secret. llama-3.3-70b-versatile trả http_404; override runtime Groq base URL + openai/gpt-oss-120b, live browser passed với UI chọn món/độ cay và phản hồi đúng rồi UI thanh toán. Chi tiết docs/acceptance/live-llm.md.

T213: phạm vi Files/AC/Analyze tại ../003-chat-remote/tasks.md. Facade/prompt/schema và test thực hiện trên codex/t213-agent-quality.

T213: parser preamble, bounded UI repair, heartbeat và lỗi phân biệt đã kiểm chứng hồi quy. Groq dài còn mở (empty/http_429); xem docs/acceptance/agent-quality.md. Không tuyên bố provider ổn định tuyệt đối.

## T220 — Nhất quán báo giá và tiếng Anh trong UI (2026-11-19)
- Files: specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/ai-service-facade/src/{response-quality,engine,prompt}.ts; packages/ai-service-facade/test/llm.test.ts; scripts/verify-live-ui.cjs; docs/acceptance/quote-ui-quality.md.
- AC: giữ báo giá cũ trong memory bounded; khi chỉ hỏi lại tổng sau một báo giá duy nhất, không xuất số tiền mới vô cớ; UI explanatory fields có tiếng Việt có dấu bị repair trước render, giữ tên món/options; một repair qua limiter/budget, thất bại không commit. Test hồi quy và Groq thật trên web; ghi rõ giới hạn heuristic, không coi đây là ledger giao dịch thật. Không dependency/secret mới.

- T220 kết quả chốt 2026-11-20: npm test 192/192; LLM sau tinh chỉnh cuối 66/66; E2E chạy lại đầy đủ 28/28; build/lint/typecheck pass. Groq thật trên web sinh UI, nhận lựa chọn và 6 followups; tổng 55.000đ rồi 100.000đ đúng, mô tả UI kiểm tra bằng DOM là tiếng Anh. Giới hạn bộ kiểm tra và lỗi hỏi thanh toán còn sót ghi tại docs/acceptance/quote-ui-quality.md. Hoàn tất phạm vi AC T220; chưa commit/push/PR.

## T221 — Không tự chuyển thanh toán; giảm hỏi lặp (2026-11-20)
- Files: specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/ai-service-facade/src/{dialogue-quality,engine,prompt}.ts; packages/ai-service-facade/test/llm.test.ts; scripts/verify-live-ui.cjs; docs/acceptance/natural-dialogue.md.
- AC: chặn câu hỏi/UI thanh toán khi người học chưa yêu cầu chọn cách trả; trả lời hỏi tổng không kéo sang checkout; chặn câu hỏi trùng gần đây và hỏi lại số lượng/độ cay/ăn tại chỗ đã cung cấp rõ; cho phép người học yêu cầu nhắc lại/đổi lựa chọn. Recovery bounded, cùng limiter/budget, không commit output lỗi, không thay bằng hội thoại cố định. Kiểm thử hồi quy và hội thoại dài Groq thật; công bố giới hạn nhận diện.

- T221 kết quả: 199/199 tests (LLM 73/73), E2E 28/28, build/lint/typecheck pass. Groq thật 13 phản hồi, gồm chọn UI/gửi lựa chọn + 10 followups, không Retry thủ công; không hỏi/UI thanh toán ngoài yêu cầu, không hỏi lại sau chọn tiền mặt trong phiên kiểm chứng. Một recovery chất lượng tự động. Giới hạn heuristic và lời kết còn khuôn mẫu ghi tại docs/acceptance/natural-dialogue.md. Hoàn tất đợt T221, chưa commit/push/PR.

## T222 — Câu kết theo ngữ cảnh, kiểm chứng đa tình huống (2026-11-20)
- Files: specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/ai-service-facade/src/{dialogue-quality,engine,prompt}.ts; packages/ai-service-facade/test/llm.test.ts; scripts/verify-live-scenarios.cjs; docs/acceptance/contextual-closings.md.
- AC: câu kết quảng cáo/chăm sóc khách hàng rập khuôn được yêu cầu viết lại; lời chào kết thông thường vẫn hợp lệ; người học kết thúc rõ thì không thêm câu hỏi/UI mới; giữ ngoại lệ nhắc lại và thông tin đã thống nhất. Kiểm chứng Groq web thật ở thuê nhà, đi chợ, gặp hàng xóm; UI vẫn do model quyết định. Recovery bounded, test/build/lint/typecheck/E2E, ghi rõ giới hạn; không thêm dependency/secret/quy tắc văn hóa.

- T222 kết quả 2026-11-21: 203/203 tests (LLM77), E2E28/28, build/lint/typecheck pass. Groq web thật kiểm tra 3 tình huống qua hai báo cáo, tổng17 phản hồi và2 lần gửi UI; câu kết không có cụm corporate/câu hỏi/UI mới. Lần chạy tổng trước đó bị rate limit khi mở market; continuation market+neighbors đã pass cổng tự động. Đã hoàn tất đợt triển khai/kiểm chứng câu kết; chưa nghiệm thu nội dung hội thoại toàn diện: market đổi kg thành trái và tự thêm phí túi, một số diễn đạt còn gượng. Bằng chứng/giới hạn tại docs/acceptance/contextual-closings.md. Không commit/push/PR.

## T223 — Giữ đơn vị khối lượng, không tự cộng phí túi (2026-11-21)
- Files: specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/ai-service-facade/src/{response-quality,engine,prompt}.ts; packages/ai-service-facade/test/llm.test.ts; scripts/verify-live-scenarios.cjs; docs/acceptance/market-quantity.md.
- AC: market giữ yêu cầu kg/ký và khối lượng tương đương gram, không đổi thành trái; yêu cầu túi không mặc nhiên chấp nhận phí; chặn phí túi chưa được đồng ý trước hiển thị/commit trong speech và UI. Giữ một recovery/repair bounded, cùng limiter/budget. Test và Groq web thật chọn trái cây → một ký → túi → tổng → đổi nửa ký → tổng; ghi rõ phạm vi nhận diện, không gọi đây là ledger tổng quát.

- T223 kết quả 2026-11-28: hoàn tất AC đơn hàng hẹp; Groq web 9 phản hồi giữ 1kg/120.000đ → 0,5kg/60.000đ, thêm túi không tăng tổng. Test cuối231/231 (LLM96), E2E38/38, build/lint/typecheck pass. Bằng chứng/giới hạn tại docs/acceptance/market-quantity.md; không coi là ledger tổng quát.

## T225 — Hội thoại/UI theo vai trên cả 8 tình huống (2026-11-21)
- Files: specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/ai-service-facade/src/{prompt,dialogue-quality,response-quality}.ts; packages/ai-service-facade/test/llm.test.ts; scripts/verify-live-scenarios.cjs; docs/acceptance/adaptive-agent-ui.md.
- AC: hướng dẫn capabilities theo8 vai, không catalog/wizard; chọn control theo nhu cầu thật, không hỏi lại dữ kiện rõ; tiếng Việt ngắn tự nhiên, đại từ vẫn rule engine; sửa false positive payment trong banking và 'dùng thẻ'; tương thích multi values. Test deterministic + browser Groq với8 tình huống, ghi rõ giới hạn. Không tự đặt nội dung văn hóa hoặc tư vấn chuyên môn thật.
- Phân công: agent audit_dialogue phụ trách prompt, dialogue-quality, llm tests; root giữ response-quality/T223 và live/report. Không sửa chéo file đang phụ trách.
- T225 bổ sung Files packages/ai-service-facade/src/engine.ts: giới hạn hướng dẫn phục hồi kg/phí túi ở market; không đưa ngữ cảnh đi chợ vào sửa lời thoại/UI của vai khác.
- T225 phát hiện qua Groq 2026-11-23: banking tự đưa phí 0/10.000 đồng sau khi chọn chủ đề. Trong Files hiện có, thêm guard hẹp cho số phí VND thiếu dữ kiện user, áp dụng speech/UI qua recovery bounded; kiểm chứng lại ngân hàng. Không mở rộng thành xác thực mọi tư vấn tài chính/y tế/pháp lý.
- T225 kết quả 2026-11-28: triển khai và kiểm thử kỹ thuật hoàn tất (231 tests, LLM96, E2E38, build/lint/web+mobile typecheck pass; mobile Jest29 serial). Bằng chứng Groq tổng hợp8 tình huống/32 phản hồi/8 UI submissions; lượt cuối banking+street_food pass, không Retry browser. Đã chặn phí VND thiếu dữ kiện và cho phép chủ động xem lại lựa chọn. Nghiệm thu nội dung toàn diện CÒN MỞ: lời Việt đôi khi khuôn mẫu/đại từ lệch và model còn sinh checklist giấy tờ ngân hàng chưa đối chiếu. Chi tiết docs/acceptance/adaptive-agent-ui.md. Không commit/push/PR.
- T225 tiếp tục xử lý checklist giấy tờ ngân hàng chưa đối chiếu trong phạm vi Files hiện có. UI có thể cho chọn câu hỏi về hồ sơ và không được yêu cầu khai giấy tờ đang có hoặc trình bày danh mục bắt buộc.

- T225 tiếp tục xử lý timeout trong lượt sửa UI, trong Files hiện có. Checklist ngân hàng dùng yêu cầu sửa ngắn với ngân sách đầu ra riêng. Nếu sửa UI timeout sau khi đã có lời thoại hợp lệ, giữ lời thoại và mời tiếp tục bằng chat. Kiểm thử hồi quy và chạy Groq thật với Retry tự động tắt.
- T225 tiếp tục trong Files hiện có: bám hồ sơ ngay lần sinh thẻ đầu, kiểm tra lại sau lần sửa duy nhất; kiểm thử thẻ hỗn hợp, thẻ đúng chủ đề và Edge → Host → Facade → Groq banking với Retry tự động tắt.
- Bổ sung kiểm tra checklist trong lời thoại theo spec T225. `npm test` và 102/102 ca LLM, lint và typecheck pass. Edge → Host → Facade → Groq banking đạt với bốn phản hồi, một lần gửi thẻ và hai câu đúng về hồ sơ mở tài khoản. Bằng chứng tại `test-results/t225-paperwork-groq-topic` và `docs/acceptance/adaptive-agent-ui.md`.
T226: Files và nghiệm thu tại specs/003-chat-remote/tasks.md. Áp dụng fallback cho lỗi chỉ ở UI sau khi stream chính hoàn tất.

## T228 — Cả tám tình huống trong một lần chạy Groq

- Files: specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/ai-service-facade/src/{engine,prompt,reply-parser,dialogue-quality,response-quality,interactive}.ts; packages/ai-service-facade/test/llm.test.ts; scripts/verify-live-scenarios.cjs; docs/acceptance/adaptive-agent-ui.md.
- AC: báo cáo duy nhất trạng thái passed cho tám tình huống, mỗi tình huống ít nhất một lần gửi thẻ, Retry web tắt, audit xác nhận model sinh UI; ghi lỗi/quota và sửa theo bằng chứng; build, lint, test nếu có thay đổi mã. Mobile để sau.
- Kết quả: một lần chạy Groq `openai/gpt-oss-20b` đạt 8/8 tình huống trên Edge, 24 phản hồi, 8 lần gửi thẻ và 0 Retry web. Audit: 7/9 khối UI hợp lệ ngay lần đầu, 8/9 sau sửa. Facade phục hồi một thẻ gọi món và bỏ một thẻ bổ sung ở đi chợ sau sửa sai schema, giữ lời thoại. Không gặp 429. Lint, typecheck, npm test qua. Báo cáo tại `test-results/t228-groq/full/report.json`.

## T234 — Chốt nghiệm thu Agent web

- Files: phạm vi T228 và `packages/ai-service-facade/src/llm.ts` nếu báo cáo chỉ ra lỗi xử lý stream.
- AC: một báo cáo mới 8/8 trên Edge → Host → Facade → Groq, Retry web tắt, mỗi tình huống gửi thẻ và nhận lời đáp tiếp theo. Giữ kiểm tra riêng cho câu hỏi về hồ sơ mở tài khoản và ghi tỷ lệ thẻ hợp lệ. Sửa theo lỗi quan sát được và kiểm thử hồi quy nếu đổi mã. Docker và Mobile người dùng thực hiện riêng.
- Kết quả: 8/8 trong cùng một đợt trên Groq `openai/gpt-oss-120b`, 25 lời đáp, 8 lần gửi thẻ, 0 Retry web. Audit 11/12 ngay lần đầu, 12/12 sau sửa. Ca hồ sơ ngân hàng đạt sau một lần sửa UI. Build, lint, typecheck, npm test (LLM 108/108) và Edge E2E 40/40 đạt. Hai đợt 20B gặp 429. Chi tiết tại docs/acceptance/adaptive-agent-ui.md.

## T235 — Đổi lựa chọn qua chat và thẻ

- Files: specs/002-ai-service-facade/{spec,plan,tasks}.md; packages/ai-service-facade/src/{prompt,engine,dialogue-quality,response-quality}.ts; packages/ai-service-facade/test/llm.test.ts; scripts/verify-live-context.cjs; docs/acceptance/adaptive-agent-ui.md.
- AC: dùng Edge/Groq thật, Retry tắt và lần lượt kiểm đi chợ, thuê nhà, ngân hàng. Mỗi ca chuyển từ chat sang thẻ rồi quay lại chat. Xác nhận lựa chọn mới thay lựa chọn cũ, giữ dữ kiện liên quan và không hỏi lại điều đã rõ. Ghi lại từng thao tác và lời thoại.
- Kết quả: market và renting đạt trên Edge/Groq 120B, Retry tắt. Banking đã hiện thẻ nhưng bị chặn khi gửi trong đợt chung. Các đợt riêng bị 429 trên cả hai model, còn mở nghiệm thu live. Bộ LLM 109/109 đạt, gồm kiểm tra Facade gửi đúng lịch sử chat và lựa chọn ngân hàng đã xác thực. Bằng chứng tại docs/acceptance/adaptive-agent-ui.md.

## T237 — Tài khoản web (duyệt 2026-12-01)

- Files: .specify/memory/constitution.md; specs/{000-master,001-host-shell,002-ai-service-facade}/{spec,plan,tasks}.md; specs/002-ai-service-facade/clarify.md; packages/ai-service-facade/src/{accounts,server,main,store,sqlite-store}.ts; packages/ai-service-facade/test/facade.test.ts; packages/{shared-types,facade-client}/src/index.ts; apps/host/src/{App,Account,RemoteSlot}.tsx; apps/{chat-remote,progress-remote,personalization-remote}/src/*App.tsx; docs/acceptance/web-accounts.md.
- AC: username không phân biệt hoa thường và duy nhất, mật khẩu băm, phiên cookie, Google OIDC và liên kết khi xác thực, dữ liệu tách biệt và bền, nhập khách có xác nhận. Mobile tiếp tục dùng guest. Kiểm local và nêu rõ kết quả Google thật.

T237 bổ sung Files docker-compose.yml và .env.example để truyền các biến cấu hình tài khoản tùy chọn qua Compose và giữ test nhất quán.

Kết quả T237: build, lint, typecheck, npm test 248/248 và kiểm luồng Account riêng trên Edge đạt. Google xác minh bằng provider giả lập và token ký; cần OAuth client để kiểm trên Google thật. Xem docs/acceptance/web-accounts.md.
