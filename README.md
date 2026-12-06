# AI-MFE – Vietnamese for real life

**Đợt hoàn tất baseline 2026-11-11:** xem [hồ sơ nghiệm thu](docs/acceptance/README.md), [đối chiếu tài liệu](docs/acceptance/source-audit.md) và [task T201–T206](specs/000-master/tasks.md). Từ 2026-12-06, repo tập trung vào Cu Tít web responsive. Theo dõi chuyển đổi tại T238–T242.

Kiểm tra thêm trước PR: `npm run lint` (kiến trúc + CSS); `npm test` bao gồm kiểm tra hai catalog nguồn không bị Git bỏ qua. File dữ liệu mới cần được đưa vào commit cùng code. Không đưa SQLite hoặc file môi trường cục bộ vào Git.

```
npm install
npm test                  # unit + contract + facade + reducer + biểu đồ + CSS isolation
npm run typecheck
npm run poc:build         # build Host + 3 Remote
npm run dev               # http://localhost:3000 (Host, Remote 3001–3003, Facade mock :4000, dev mode)
PW_CHROMIUM_PATH=<đường dẫn chromium> npx playwright test   # e2e; hoặc: npx playwright install chromium
```
Thử nhanh: Practice → Renting a place → gõ "Bạn ơi, tiền điện bao nhiêu?" (thẻ sửa xưng hô + bản dịch); "Need a hint?"; "Mark as done"; Progress → "Load demo data".
Chỉ dùng khi phát triển: `/error`, `/timeout`, `/crash`; `?mic=0`, `?hint=0`, `?streamTimeout=1500`, `?facade=http://localhost:4001`.

**Docker và CI:** xem [hướng dẫn PowerShell và GitHub Actions](docs/acceptance/ci-docker-local.md) để khởi chạy năm dịch vụ bằng Compose và kiểm tra Facade ở chế độ mock.
**LLM thật:** đặt `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY` trong `.env` (mặc định đề xuất Groq free; nhà cung cấp OpenAI-compatible nào cũng được). `LLM_FALLBACK=mock` cho ngày demo. Dữ liệu người dùng lưu SQLite (`FACADE_DB`).

Đọc trước: docs/code-tour.md, AGENTS.md, .specify/memory/constitution.md, docs/dependencies-approved.md, docs/adr/.

**Góp ý và quản trị Cu Tít.** Người dùng đã đăng nhập gửi và theo dõi phiếu ở `/feedback`. Trang `/admin` dùng danh sách ID tài khoản bất biến trong biến môi trường máy chủ `CUTIT_ADMIN_IDS` (phân cách bằng dấu phẩy). Giá trị rỗng không cấp quyền quản trị cho tài khoản nào.
