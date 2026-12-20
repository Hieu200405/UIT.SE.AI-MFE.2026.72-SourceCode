# 008 — Tasks

T201, T202: phạm vi Files và acceptance criteria tại `../000-master/tasks.md`. Người dùng đã duyệt triển khai ngày 2026-11-11.

## T214 — Sửa CI cài dependency
- User giao sửa CI; Agent Codex; branch codex/t214-fix-ci-install.
- Files: .github/workflows/ci.yml; Dockerfile; specs/008-cicd-docker/{spec,plan,tasks}.md; docs/operations.md.
- Trạng thái: đang triển khai.


## T233 — Chuẩn bị khởi chạy CI/Docker

- Files: specs/008-cicd-docker/{spec,plan,tasks}.md; README.md; .dockerignore; docs/operations.md.
- AC: hướng dẫn PowerShell cho lần chạy Compose, smoke test năm dịch vụ, kiểm tra xung đột cổng, dừng giữ dữ liệu và chạy GitHub Actions. Loại file môi trường khỏi Docker build context. Kiểm tra local và ghi rõ bằng chứng còn thiếu.
- Kiểm chứng local: lint, typecheck, npm test (gồm 7 kiểm tra nhất quán Docker), build web và 6 kiểm tra mô phỏng cấu trúc image đều đạt. Chờ chạy Compose trên Docker Desktop và một lượt GitHub Actions để có bằng chứng thực tế.
