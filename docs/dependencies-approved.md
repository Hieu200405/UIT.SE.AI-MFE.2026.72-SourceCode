# Dependency đã duyệt

Danh sách phiên bản hiện hành nằm trong `package.json` và `package-lock.json`. Cần được duyệt trước khi thêm dependency.

- React, React DOM và Webpack phục vụ ứng dụng và Module Federation.
- TypeScript, ts-loader, kiểu React phục vụ kiểm kiểu và build.
- Tailwind, PostCSS và các loader phục vụ CSS.
- Playwright phục vụ kiểm thử trình duyệt.
- Facade dùng các API có sẵn của Node 22, gồm SQLite và fetch.

Dùng `npm ci` để cài đúng lockfile.
