# 008 — Tasks

T201, T202: phạm vi Files và acceptance criteria tại `../000-master/tasks.md`. Người dùng đã duyệt triển khai ngày 2026-11-11.

## T214 — Sửa CI cài dependency
- User giao sửa CI; Agent Codex; branch codex/t214-fix-ci-install.
- Files: .github/workflows/ci.yml; Dockerfile; specs/008-cicd-docker/{spec,plan,tasks}.md; docs/acceptance/ci-install-fix.md.
- AC: sửa nguyên nhân npm ci EUSAGE trong verify/mobile và Docker build; giữ lockfile/dependencies và quality gates; kiểm tra clean install, YAML, Docker consistency; ghi rõ chưa có run GitHub mới nếu chưa push.
- Trạng thái: đang triển khai.

T214 kiểm chứng local hoàn tất 2026-11-17: clean install npm 10.9.9 web 128 packages / Mobile 846 packages đều exit 0, lockfile không đổi; YAML hợp lệ, Docker consistency 7/7, diff check pass. Chưa push/run GitHub mới; không tuyên bố toàn pipeline Linux/Docker xanh. Chi tiết docs/acceptance/ci-install-fix.md.

## T233 — Chuẩn bị khởi chạy CI/Docker

- Files: specs/008-cicd-docker/{spec,plan,tasks}.md; README.md; .dockerignore; docs/acceptance/ci-docker-local.md.
- AC: hướng dẫn PowerShell cho lần chạy mock, smoke test năm dịch vụ, kiểm tra xung đột cổng, dừng giữ dữ liệu và chạy GitHub Actions. Loại file môi trường khỏi Docker build context. Kiểm tra local và ghi rõ bằng chứng còn thiếu.
- Kiểm chứng local: lint, typecheck, npm test (gồm 7 kiểm tra nhất quán Docker), build web và 6 kiểm tra mô phỏng cấu trúc image đều đạt. Chờ chạy Compose trên Docker Desktop và một lượt GitHub Actions để có bằng chứng thực tế.

T238: bỏ job React Native/Expo. Các cổng chất lượng web và Facade tiếp tục áp dụng.
