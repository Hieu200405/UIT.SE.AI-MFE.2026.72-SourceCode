import { defineConfig } from '@playwright/test';

// E2E dùng fixture cục bộ, không gọi provider thật.

// PW_CHROMIUM_PATH: dùng Chromium có sẵn (môi trường không tải được trình duyệt). Trên CI: `npx playwright install chromium`.
export default defineConfig({
  testDir: 'tests/e2e', timeout: 30_000, workers: 1, reporter: 'list',
  use: { baseURL: 'http://localhost:3000', launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH || undefined } },
  webServer: [
    { // Host + Remote tĩnh. Progress (3002) cố ý KHÔNG chạy sẵn: test tự bật/tắt để kiểm tra cô lập lỗi và Retry.
      command: 'node scripts/poc-serve.cjs host=3000 chat-remote=3001 personalization-remote=3003',
      url: 'http://localhost:3000', reuseExistingServer: false, timeout: 15_000 },
    { // Fixture nhanh
      command: 'node --experimental-strip-types tests/fixtures/test-server.ts',
      env: { PORT: '4000', FACADE_DELAY_SCALE: '0.2' }, url: 'http://localhost:4000/health', reuseExistingServer: false, timeout: 15_000 },
    { // Fixture chậm (để thử nút Stop)
      command: 'node --experimental-strip-types tests/fixtures/test-server.ts',
      env: { PORT: '4001', FACADE_DELAY_SCALE: '12' }, url: 'http://localhost:4001/health', reuseExistingServer: false, timeout: 15_000 },
  ],
});
