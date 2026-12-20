import { chromium, expect, test, type BrowserContext } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const webOrigin = 'http://localhost:3000';
const fixture = `
  import { readFileSync } from 'node:fs';
  import { createTestFacade as createFacade } from './tests/fixtures/test-facade.ts';
  import { SqliteStore } from './packages/ai-service-facade/src/sqlite-store.ts';
  const [database, webOrigin] = process.argv.slice(1);
  const scenarios = JSON.parse(readFileSync('./packages/ai-service-facade/data/scenarios.json', 'utf8')).scenarios;
  const store = new SqliteStore(database);
  const server = createFacade({ scenarios, rules: [], store, guestStore: store, accounts: { database, webOrigin } });
  server.listen(0, () => console.log('CUTIT_PORT=' + server.address().port));
`;

test('Cu Tít: hai tài khoản kết bạn, nhắn tin, gọi thoại và đọc góp ý', async () => {
  test.setTimeout(55_000);
  const folder = mkdtempSync(join(tmpdir(), 'cutit-social-e2e-'));
  const database = join(folder, 'state.db');
  const service = spawn(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', fixture, database, webOrigin], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const stopped = new Promise<void>(resolve => { service.once('close', () => resolve()); });
  const port = new Promise<string>((resolve, reject) => {
    let output = '';
    let errors = '';
    service.stderr.on('data', chunk => { errors += chunk.toString(); });
    const timeout = setTimeout(() => reject(new Error('Facade test service did not start. ' + output + errors)), 12_000);
    service.stdout.on('data', chunk => {
      output += chunk.toString();
      const match = output.match(/CUTIT_PORT=(\d+)/);
      if (match) { clearTimeout(timeout); resolve(match[1]); }
    });
    service.once('error', error => { clearTimeout(timeout); reject(error); });
    service.once('close', code => { clearTimeout(timeout); reject(new Error('Facade test service exited with ' + code)); });
  });
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    const server = 'http://localhost:' + await port;
    browser = await chromium.launch({
      executablePath: process.env.PW_CHROMIUM_PATH || undefined,
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    });
    const [one, two] = await Promise.all([
      browser.newContext({ permissions: ['microphone'] }),
      browser.newContext({ permissions: ['microphone'] }),
    ]);
    const register = async (context: BrowserContext, username: string) => {
      const response = await context.request.post(server + '/auth/register', {
        headers: { origin: webOrigin },
        data: { username, password: 'fixture password only' },
      });
      expect(response.ok()).toBe(true);
    };
    await Promise.all([register(one, 'learn_one'), register(two, 'learn_two')]);
    const [a, b] = await Promise.all([one.newPage(), two.newPage()]);
    const pageUrl = (path: string) => webOrigin + path + '?facade=' + encodeURIComponent(server);
    await Promise.all([a.goto(pageUrl('/friends')), b.goto(pageUrl('/friends'))]);
    await a.getByLabel('Tên đăng nhập').fill('learn_two');
    await a.getByRole('button', { name: 'Tìm bạn' }).click();
    await a.getByRole('button', { name: 'Gửi lời mời' }).click();
    await b.getByRole('button', { name: 'Chấp nhận lời mời' }).click({ timeout: 12_000 });
    await b.getByRole('button', { name: 'Mở tin nhắn' }).click();
    await a.getByRole('button', { name: 'Mở tin nhắn' }).click({ timeout: 12_000 });
    await a.getByRole('textbox', { name: 'Tin nhắn' }).fill('Chào bạn, mình học tiếng Việt!');
    await a.getByRole('button', { name: 'Gửi', exact: true }).click();
    await expect(b.getByText('Chào bạn, mình học tiếng Việt!')).toBeVisible({ timeout: 10_000 });
    await a.getByRole('button', { name: 'Gọi thoại' }).click();
    await b.getByRole('button', { name: 'Nhận cuộc gọi' }).click({ timeout: 12_000 });
    await expect(a.getByText('Đang gọi thoại', { exact: true })).toBeVisible({ timeout: 12_000 });
    await expect(b.getByText('Đang gọi thoại', { exact: true })).toBeVisible({ timeout: 12_000 });
    await b.getByRole('button', { name: 'Kết thúc' }).click();
    await expect(a.getByRole('button', { name: 'Gọi thoại' })).toBeVisible({ timeout: 8_000 });
    await a.goto(pageUrl('/feedback'));
    await a.getByLabel('Tiêu đề').fill('Màn Chào hỏi');
    await a.getByLabel('Nội dung góp ý').fill('Thêm một câu luyện.');
    await a.getByRole('button', { name: 'Gửi góp ý' }).click();
    await expect(a.getByText('Màn Chào hỏi · Mới')).toBeVisible();
    await b.getByRole('button', { name: 'Báo cáo', exact: true }).click();
    await b.getByLabel('Lý do').fill('Cần kiểm tra nội dung.');
    await b.getByRole('button', { name: 'Gửi báo cáo' }).click();
    await expect(b.getByText('Đã gửi báo cáo cho quản trị.')).toBeVisible();
    await b.goto(pageUrl('/feedback'));
    await expect(b.getByText('Báo cáo tin nhắn · Mới')).toBeVisible();
    await expect(b.getByText('Màn Chào hỏi · Mới')).toHaveCount(0);
    await b.goto(pageUrl('/admin'));
    await expect(b.getByRole('alert')).toHaveText('Tài khoản của bạn chưa được cấp quyền quản trị.');
    await a.goto(pageUrl('/practice') + '#voice');
    await a.getByRole('button', { name: 'Ghi âm', exact: true }).click();
    const stop = a.getByRole('button', { name: 'Dừng ghi âm' });
    await expect(stop).toBeVisible();
    await stop.click();
    await expect(a.locator('audio[aria-label="Nghe lại bản ghi"]')).toHaveAttribute('src', /^blob:/);
  } finally {
    await browser?.close();
    service.kill();
    await stopped;
    for (const suffix of ['', '-wal', '-shm']) rmSync(database + suffix, { force: true });
    rmdirSync(folder);
  }
});
