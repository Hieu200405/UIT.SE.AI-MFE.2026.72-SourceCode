import { test, expect, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';

let progressServer: ChildProcess | null = null;
const startProgress = async () => {
  if (progressServer && progressServer.exitCode === null && !progressServer.killed) return;
  progressServer = spawn('node', ['scripts/poc-serve.cjs', 'progress-remote=3002'], { stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { try { if ((await fetch('http://localhost:3002/remoteEntry.js')).ok) return; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('progress server did not start');
};
test.afterAll(() => { progressServer?.kill(); });
test.describe.configure({ mode: 'serial' });

const pick = (page: Page, id: string) => page.getByTestId(`scenario-${id}`).click();
const say = async (page: Page, text: string) => { await page.getByLabel('Câu trả lời của bạn').fill(text); await page.getByTestId('send-button').click(); };
const lastAgentDone = (page: Page) => expect(page.getByTestId('replying')).toHaveCount(0);

// ---------------------------------------------------------------- Host / MFE
test('routing: Landing → /chat; nav; refresh trực tiếp; 404; Back; mobile dùng bottom-nav', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Đi một vòng, học một câu.' })).toBeVisible();
  await page.getByRole('button', { name: 'Chợ quê' }).click();
  await expect(page.getByRole('button', { name: 'Chợ quê' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Giao diện tối' }).click();
  await expect(page.getByRole('button', { name: 'Giao diện tối' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Giao diện tối' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: 'Bắt đầu học' }).click();
  await page.getByRole('radio', { name: '10 phút' }).check();
  await page.getByRole('button', { name: 'Vào lộ trình' }).click();
  await expect(page.getByRole('heading', { name: 'Lộ trình học' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: 'Cu Tít', exact: true }).click();
  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.getByRole('heading', { name: 'Hôm nay bạn muốn luyện gì?' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: 'Hồ sơ' }).click();
  await expect(page).toHaveURL(/\/personalization$/);
  await expect(page.getByTestId('profile')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/chat$/);
  await page.goto('/personalization');
  await expect(page.getByTestId('profile')).toBeVisible();
  await page.goto('/khong-co');
  await expect(page.getByTestId('not-found')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/chat');
  await expect(page.getByTestId('bottom-nav')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Điều hướng chính' })).toBeHidden();
});

test('Cu Tít: trả lời, thử lại, mở chặng và giữ XP sau khi tải lại', async ({ page }) => {
  await page.goto('/learn');
  await expect(page.getByRole('region', { name: 'Bản đồ Làng sớm' }).getByText('Chưa mở', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Vào chặng' }).click();
  await page.getByRole('radio', { name: 'Chào bạn!' }).check();
  await page.getByRole('button', { name: 'Kiểm tra' }).click();
  await expect(page.getByText('Thử lại nhé.')).toBeVisible();
  await page.getByRole('radio', { name: 'Cháu chào bà ạ!' }).check();
  await page.getByRole('button', { name: 'Kiểm tra' }).click();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await page.getByRole('radio', { name: 'Cháu chào cô ạ!' }).check();
  await page.getByRole('button', { name: 'Kiểm tra' }).click();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(page.getByRole('heading', { name: 'Qua chặng!' })).toBeVisible();
  await page.reload();
  await expect(page.getByText('20 XP', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Bản đồ Làng sớm' }).getByText('Chưa mở', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Luyện lại' })).toBeVisible();
  await page.goto('/passport');
  await expect(page.getByRole('heading', { name: 'Tem đã nhận · 20 XP' })).toBeVisible();
  await expect(page.getByText('phút để đạt mục tiêu', { exact: false })).toBeVisible();
});

test('T241: Sổ luyện ghi lại lượt làm và bài ôn có thao tác tự đánh giá', async ({ page }) => {
  await page.goto('/practice');
  await expect(page.getByText('0 lượt · 0% đúng')).toBeVisible();
  await page.getByRole('link', { name: 'Ghép câu' }).click();
  for (const word of ['Cháu', 'chào', 'bà', 'ạ!']) await page.getByRole('button', { name: word, exact: true }).click();
  await page.getByRole('button', { name: 'Kiểm tra câu' }).click();
  await expect(page.getByText('Đúng rồi!', { exact: false })).toBeVisible();
  await expect(page.getByText('Đã lưu lượt làm đúng.')).toBeVisible();
  await page.getByRole('link', { name: '← Luyện tập' }).click();
  await expect(page.getByText('1 lượt · 100% đúng')).toBeVisible();
  await page.getByRole('link', { name: 'Mở thẻ' }).click();
  await page.getByText('Bạn chào bà thế nào?', { exact: true }).click();
  await page.getByRole('button', { name: 'Ôn thêm lần nữa' }).first().click();
  await expect(page.getByText('Đã lưu lượt cần ôn thêm.')).toBeVisible();
  await expect(page.getByText('Đến hạn ôn hôm nay')).toHaveCount(3);
  await page.getByRole('button', { name: 'Mình nhớ được' }).first().click();
  await expect(page.getByText(/Ôn lại ngày/)).toBeVisible();
});

test('T241: Chợ quê và Bến sông mở tuần tự, lưu kết quả cả sáu chặng', async ({ page }) => {
  await page.goto('/learn');
  const finish = async (answers: number[]) => {
    await page.getByRole('button', { name: 'Vào chặng' }).click();
    for (const answer of answers) {
      await page.getByRole('radio').nth(answer).check();
      await page.getByRole('button', { name: 'Kiểm tra' }).click();
      await expect(page.getByText('Chính xác!')).toBeVisible();
      await page.getByRole('button', { name: /Tiếp tục/ }).click();
    }
    await expect(page.getByRole('heading', { name: 'Qua chặng!' })).toBeVisible();
    await page.getByRole('button', { name: /Về lộ trình/ }).click();
  };

  await finish([1, 0]);
  await finish([0, 1]);
  await page.getByRole('button', { name: /Chợ quê/ }).click();
  await finish([0, 0]);
  await finish([0, 0]);
  await page.getByRole('button', { name: /Bến sông/ }).click();
  await finish([0, 0]);
  await finish([0, 0]);
  await expect(page.getByText('120 XP', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: /Bến sông/ }).click();
  await expect(page.getByText('2 / 2 chặng')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Luyện lại' })).toHaveCount(2);
});

test('singleton: một instance React, Remote không tải React riêng, không lỗi Hook', async ({ page }) => {
  const reqs: string[] = []; const errors: string[] = [];
  page.on('request', (r) => reqs.push(r.url()));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/lab');
  await expect(page.getByTestId('practice-screen')).toBeVisible();
  await expect(page.getByTestId('profile')).toBeVisible();
  expect(reqs.filter((u) => /:300[13]\//.test(u) && u.includes('node_modules_react'))).toEqual([]);
  expect(errors.filter((e) => e.includes('Invalid hook call'))).toEqual([]);
});

test('lỗi: Progress tắt → fallback đúng vùng; Chat vẫn dùng được; bật lại + Retry', async ({ page }) => {
  await page.goto('/lab');
  const fb = page.getByTestId('progress-fallback');
  await expect(fb).toBeVisible();
  await expect(fb).toContainText('Tạm thời chưa tải được tiến độ');
  await expect(fb).toContainText('Dữ liệu luyện tập và hồ sơ vẫn được lưu');
  await pick(page, 'renting');
  await expect(page.getByTestId('agent-text').first()).toContainText('Chào cháu');
  await startProgress();
  await fb.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByTestId('progress')).toBeVisible();
});

test('lỗi render trong Chat được cô lập và Retry khôi phục', async ({ page }) => {
  await page.route('**/remoteEntry.js*', async route => {
    if (!route.request().url().includes(':3001/')) return route.continue();
    await route.fulfill({
      contentType: 'application/javascript',
      body: `window.chat = {
        init() {},
        async get() {
          const attempt = ++window.__testChatLoads;
          return () => ({ default: function TestChat() {
            if (attempt === 1) throw new Error('Test render failure');
            return 'Chat recovered';
          } });
        }
      }; window.__testChatLoads = 0;`,
    });
  });
  await startProgress();
  await page.goto('/lab');
  const fallback = page.getByTestId('chat-fallback');
  await expect(fallback).toBeVisible();
  await expect(page.getByTestId('profile')).toBeVisible();
  await expect(page.getByTestId('progress')).toBeVisible();
  await fallback.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByText('Chat recovered')).toBeVisible();
  await expect(fallback).toHaveCount(0);
});

// ---------------------------------------------------------------- Practice
test('Practice: 8 tình huống, lọc theo nhóm, Recommended (Renting + Gặp hàng xóm), badge New', async ({ page }) => {
  await page.goto('/chat');
  await expect(page.locator('[data-testid^="scenario-"]')).toHaveCount(8);
  const street = page.getByRole('img', { name: 'Cu Tít', exact: true });
  await expect.poll(() => street.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByTestId('scenario-neighbors')).toHaveAttribute('data-scenario-group', 'social');
  await page.screenshot({ path: test.info().outputPath('vietnam-practice-desktop.png'), fullPage: true });
  await expect(page.getByTestId('scenario-renting')).toHaveAttribute('data-recommended', 'true');
  await expect(page.getByTestId('scenario-neighbors')).toHaveAttribute('data-recommended', 'true');
  await expect(page.locator('[data-recommended="true"]')).toHaveCount(2);
  await expect(page.getByTestId('scenario-doctor').getByTestId('badge')).toHaveText('Mới');
  await page.getByRole('button', { name: 'Giao tiếp xã hội' }).click();
  await expect(page.locator('[data-testid^="scenario-"]')).toHaveCount(2);
});

test('Practice: Facade tắt → thông báo lỗi + Retry (Host và nav không ảnh hưởng)', async ({ page }) => {
  await page.goto('/chat?facade=http://localhost:4999');
  await expect(page.getByTestId('practice-error')).toContainText('Tạm thời chưa tải được tình huống');
  await expect(page.getByTestId('host-title')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();
});

// ---------------------------------------------------------------- Chat theo wireframe
test('hội thoại Renting theo wireframe: xưng hô, giả định tuổi, ngữ cảnh đưa tiền, Đánh dấu hoàn thành', async ({ page }) => {
  await page.goto('/chat');
  await pick(page, 'renting');
  await page.getByText('Minh họa tình huống', { exact: true }).click();
  const townhouse = page.getByRole('img', { name: 'Nhà phố Việt Nam với cửa chớp và bậc thềm lát gạch hoa' });
  await expect.poll(() => townhouse.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByTestId('character')).toHaveText('Chủ nhà, Nam, ~60');
  await expect(page.getByTestId('ctx-age')).toHaveText('Bạn: 28');
  await expect(page.getByTestId('ctx-rel')).toHaveText('Quan hệ: chủ nhà');
  await expect(page.getByTestId('agent-text').first()).toHaveText('Chào cháu, cháu muốn hỏi gì về căn phòng?');
  await expect(page.getByTestId('agent-translation').first()).toHaveText('Hello, what would you like to ask about the room?');
  await expect(page.getByTestId('mark-done')).toBeDisabled();

  await say(page, 'Bạn ơi, tiền điện bao nhiêu?');
  await expect(page.getByTestId('user-translation')).toHaveText('Hey, how much is the electricity?');   // Facade dịch tin của người học
  await expect(page.getByTestId('address-suggested')).toHaveText('Bác ơi, tiền điện bao nhiêu ạ?');
  await expect(page.getByTestId('card-address')).toContainText('Cách dùng có thể khác nhau theo vùng và gia đình.');
  await expect(page.getByTestId('card-address')).toContainText('cháu–bác là một cách');
  await expect(page.getByTestId('card-address')).toContainText('Tuổi tương đối là ước tính');
  await expect(page.getByTestId('agent-text').nth(1)).toHaveText('Điện ba nghìn rưỡi một số. Cháu đặt cọc một tháng nhé?');
  await expect(page.getByTestId('agent-translation').nth(1)).toContainText('3,500 VND per unit');
  await expect(page.getByTestId('card-cultural')).toHaveCount(0);
  await lastAgentDone(page);
  await say(page, 'Cháu gửi bác tiền cọc đây ạ.');
  await expect(page.getByTestId('card-cultural')).toContainText('Trao tiền');
  await expect(page.getByTestId('sample-badge')).toHaveCount(0);
  await lastAgentDone(page);

  await expect(page.getByTestId('mark-done')).toBeEnabled();      // sau ≥ 1 lượt hoàn tất
  await page.getByTestId('mark-done').click();
  await expect(page.getByTestId('mark-done')).toContainText('Đã hoàn thành');
  await page.getByRole('button', { name: 'Đổi tình huống' }).click();
  await expect(page.getByTestId('scenario-renting').getByTestId('badge')).toHaveText('Đã xong');
  await expect(page.getByTestId('scenario-renting')).toHaveAttribute('data-recommended', 'false'); // Done thì không gợi ý nữa
});

test('T230: hàng xóm có thẻ riêng khi từ chối lời mời và nhận quà', async ({ page }) => {
  await page.goto('/chat');
  await pick(page, 'neighbors'); await lastAgentDone(page);
  await say(page, 'Dạ, cháu mới chuyển đến ạ.'); await lastAgentDone(page);
  await say(page, 'Cháu ở tầng ba ạ.'); await lastAgentDone(page);
  await expect(page.getByTestId('agent-text').last()).toContainText('Qua nhà cô ăn cơm nhé.');
  await expect(page.getByTestId('card-cultural')).toHaveCount(0);
  await say(page, 'Dạ, cháu cảm ơn cô. Tối nay cháu bận mất rồi ạ.'); await lastAgentDone(page);
  await expect(page.getByTestId('card-cultural').last()).toContainText('Từ chối lời mời');
  await say(page, 'Dạ, cháu xin nhận món quà này. Cháu cảm ơn cô ạ.'); await lastAgentDone(page);
  await expect(page.getByTestId('card-cultural').last()).toContainText('Nhận quà');
  await expect(page.getByTestId('sample-badge')).toHaveCount(0);
  await expect(page.getByLabel('Câu trả lời của bạn')).toBeEnabled();
});

test('"Cần gợi ý?" → 2 gợi ý; chọn một → điền vào ô nhập, KHÔNG gửi', async ({ page }) => {
  await page.goto('/chat');
  await pick(page, 'renting');
  await expect(page.getByTestId('agent-text').first()).toBeVisible(); await lastAgentDone(page);
  await expect(page.getByTestId('suggestions')).toHaveCount(0);
  await page.getByTestId('hint-button').click();
  await expect(page.getByTestId('suggestions').getByRole('button')).toHaveCount(2);
  await page.getByTestId('suggestions').getByRole('button').nth(1).click();
  await expect(page.getByLabel('Câu trả lời của bạn')).toHaveValue('Bác cho cháu xin giấy biên nhận ạ.');
  await expect(page.getByTestId('msg-user')).toHaveCount(0);
});

test('thiếu ngữ cảnh (TC-XH-15) → thẻ hỏi làm rõ; chọn chip → gửi như câu trả lời', async ({ page }) => {
  await page.goto('/chat');
  await pick(page, 'renting'); await lastAgentDone(page);
  await say(page, 'Tôi muốn hỏi người đó nên gọi thế nào');
  const card = page.getByTestId('card-clarify');
  await expect(card).toContainText('Bạn đang nói chuyện với ai? Nếu biết, họ muốn được gọi thế nào và khoảng bao nhiêu tuổi so với bạn?');
  await expect(card).toContainText('Xin phép hỏi, tôi nên xưng hô thế nào cho tiện ạ?');
  await expect(page.getByLabel('Câu trả lời của bạn')).toBeEnabled();
  await card.getByRole('button', { name: 'Lớn tuổi hơn tôi', exact: true }).click();
  await expect(page.getByTestId('msg-user').last()).toHaveText('Lớn tuổi hơn tôi');
  await expect(card.getByRole('button')).toHaveCount(0); // đã trả lời
});

test('nút micro: chỉ hiển thị, vô hiệu; ?mic=0 ẩn đi', async ({ page }) => {
  await page.goto('/chat');
  await pick(page, 'renting');
  await expect(page.getByTestId('mic-button')).toBeDisabled();
  await page.goto('/chat?mic=0'); await pick(page, 'renting');
  await expect(page.getByTestId('mic-button')).toHaveCount(0);
});

test('nút Stop: dừng giữa chừng, giữ phần đã nhận, không tính lượt, gửi tiếp được', async ({ page }) => {
  await page.goto('/chat?facade=http://localhost:4001');
  await pick(page, 'renting');
  await expect(page.getByTestId('agent-text').first()).toContainText('Chào cháu', { timeout: 15_000 }); await lastAgentDone(page);
  await say(page, 'Bác ơi, tiền điện bao nhiêu ạ?');
  await expect(page.getByTestId('replying')).toBeVisible();
  await page.getByRole('button', { name: /Dừng/ }).click();
  await expect(page.getByTestId('replying')).toHaveCount(0);
  await expect(page.getByTestId('stopped')).toBeVisible();
  await expect(page.getByLabel('Câu trả lời của bạn')).toBeEnabled();
  await expect(page.getByTestId('mark-done')).toBeDisabled();         // lượt bị hủy không được tính
  await page.waitForTimeout(1500);                                    // sự kiện muộn không được làm đổi nội dung
  await expect(page.getByTestId('agent-text').last()).not.toContainText('đặt cọc');
});

test('lỗi stream ("/error") → banner + Retry; vẫn gõ được tin mới', async ({ page }) => {
  await page.goto('/chat');
  await pick(page, 'renting'); await lastAgentDone(page);
  await say(page, '/error');
  const banner = page.getByTestId('chat-error');
  await expect(banner).toContainText('Phản hồi bị gián đoạn');
  await expect(page.getByText('Phản hồi chưa đầy đủ')).toBeVisible();
  await expect(page.getByLabel('Câu trả lời của bạn')).toBeEnabled();
  await banner.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByTestId('chat-error')).toBeVisible();          // Facade mock lỗi lại: Retry đã gửi request mới
  await expect(page.getByTestId('msg-user')).toHaveCount(1);           // không nhân đôi tin nhắn của người học
  await say(page, 'Bác ơi, tiền điện bao nhiêu ạ?');
  await expect(page.getByTestId('chat-error')).toHaveCount(0);
  await expect(page.getByTestId('agent-text').last()).toContainText('đặt cọc');
});

test('treo luồng ("/timeout") → hết idle timeout thì báo lỗi, không chờ vô hạn', async ({ page }) => {
  await page.goto('/chat?streamTimeout=1500');
  await pick(page, 'renting'); await lastAgentDone(page);
  await say(page, '/timeout');
  await expect(page.getByTestId('replying')).toBeVisible();
  await expect(page.getByTestId('chat-error')).toContainText('Máy chủ phản hồi quá chậm', { timeout: 6000 });
  await expect(page.getByTestId('replying')).toHaveCount(0);
});


test('câu tự gõ mà Facade mock chưa dịch được → chỉ hiện tiếng Việt, không lỗi', async ({ page }) => {
  await page.goto('/chat');
  await pick(page, 'renting'); await lastAgentDone(page);
  await say(page, 'Xin chào, tôi mới đến');
  await expect(page.getByTestId('msg-user')).toHaveText('Xin chào, tôi mới đến');
  await expect(page.getByTestId('user-translation')).toHaveCount(0);
  await expect(page.getByTestId('agent-text').last()).toBeVisible();
});

test('Progress phản ánh các lượt luyện đã lưu', async ({ page }) => {
  await startProgress();
  const id = 'progress-e2e-123456';
  await page.addInitScript((value) => localStorage.setItem('anonymousId', value), id);
  const headers = { 'x-anonymous-id': id };
  const chat = async (scenarioId: string, kind: 'open' | 'message', message?: string) => {
    const response = await page.request.post('http://localhost:4000/chat/stream', {
      headers, data: { requestId: crypto.randomUUID(), scenarioId, kind, message },
    });
    expect(response.ok()).toBeTruthy();
    expect(await response.text()).toContain('event: done');
  };
  await chat('renting', 'open');
  await chat('renting', 'message', 'Bạn ơi, tiền điện bao nhiêu?');
  await chat('banking', 'open');
  await chat('banking', 'message', 'Tôi muốn hỏi giờ mở cửa ạ.');
  const saved = await page.request.get('http://localhost:4000/progress', { headers });
  expect((await saved.json()).sessions).toHaveLength(2);
  await page.goto('/progress');
  await expect(page.getByTestId('progress')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('anonymousId'))).toBe(id);
  await expect(page.getByTestId('chart-point')).toHaveCount(2);
  await expect(page.getByTestId('mistakes-chart')).toHaveAttribute('aria-label', /1, 0/);
  await expect(page.getByTestId('map-renting')).toHaveAttribute('data-status', 'in_progress');
  await expect(page.getByTestId('progress-empty')).toHaveCount(0);
});

test('event-bus + Facade xuyên Remote: Chat → Progress; Personalization → Chat; lưu hồ sơ qua Facade', async ({ page }) => {
  await page.goto('/lab');
  await expect(page.getByTestId('progress')).toBeVisible();
  await expect(page.getByTestId('progress-empty')).toBeVisible();
  await pick(page, 'renting'); await lastAgentDone(page);
  await say(page, 'Bác ơi, tiền điện bao nhiêu ạ?');
  await expect(page.getByTestId('progress-turns')).toContainText('Lượt hoàn thành: 1');
  await expect(page.getByTestId('map-renting')).toHaveAttribute('data-status', 'in_progress');
  await expect(page.getByTestId('chart-point')).toHaveCount(1);                           // buổi luyện đầu tiên xuất hiện trên biểu đồ
  await lastAgentDone(page);
  await page.getByTestId('mark-done').click();
  await expect(page.getByTestId('map-renting')).toHaveAttribute('data-status', 'done');   // scenarioStatusChanged → Progress tải lại

  await expect(page.getByTestId('ctx-age')).toHaveText('Bạn: 28');
  await page.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByTestId('profile-msg')).toHaveText('Chưa có thay đổi');
  await page.getByLabel('Tuổi').fill('70');
  await page.getByRole('button', { name: 'Miền Bắc' }).click();
  await page.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByTestId('profile-msg')).toHaveText('Đã lưu (v1)');
  await expect(page.getByTestId('ctx-age')).toHaveText('Bạn: 70');                        // profileUpdated → Chat lấy lại từ Facade
  await page.reload();                                                                    // Facade giữ hồ sơ theo anonymousId
  await expect(page.getByLabel('Tuổi')).toHaveValue('70');
  await expect(page.getByRole('button', { name: 'Miền Bắc' })).toHaveAttribute('aria-pressed', 'true');
});

test('Personalization: tuổi không hợp lệ bị chặn; lỗi Facade khi lưu → thông báo, không mất dữ liệu nhập', async ({ page }) => {
  await page.goto('/personalization');
  await page.getByLabel('Tuổi').fill('abc');
  await page.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByTestId('profile-msg')).toContainText('từ 5 đến 120');
  await page.getByLabel('Tuổi').fill('35');
  await page.route('**/profile', (r) => (r.request().method() === 'PUT' ? r.abort() : r.continue()));
  await page.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByTestId('profile-msg')).toContainText('Chưa lưu được hồ sơ');
  await expect(page.getByLabel('Tuổi')).toHaveValue('35');
});


// ---------------------------------------------------------------- Cấu hình theo môi trường (/config.json)
const CFG = { facadeUrl: 'http://localhost:4000', remotes: { chat: 'http://localhost:3001/remoteEntry.js', progress: 'http://localhost:3002/remoteEntry.js', personalization: 'http://localhost:3003/remoteEntry.js' } };
const serveConfig = (page: Page, cfg: object | number) => page.route('**/config.json', (r) => (typeof cfg === 'number' ? r.fulfill({ status: cfg, body: 'nope' }) : r.fulfill({ json: cfg })));

test('config.json: URL Remote lấy từ cấu hình – trỏ Chat tới cổng chết → fallback đúng vùng, Profile vẫn chạy', async ({ page }) => {
  await serveConfig(page, { ...CFG, remotes: { ...CFG.remotes, chat: 'http://localhost:3999/remoteEntry.js' } });
  await page.goto('/lab');
  await expect(page.getByTestId('chat-fallback')).toBeVisible();
  await expect(page.getByTestId('profile')).toBeVisible();
  await expect(page.getByTestId('config-warning')).toHaveCount(0);        // cấu hình hợp lệ → không cảnh báo
});
test('config.json: facadeUrl lấy từ cấu hình – trỏ tới cổng chết → Practice báo lỗi + Retry, Host vẫn chạy', async ({ page }) => {
  await serveConfig(page, { ...CFG, facadeUrl: 'http://localhost:4999' });
  await page.goto('/chat');
  await expect(page.getByTestId('practice-error')).toBeVisible();
  await expect(page.getByTestId('host-title')).toBeVisible();
});
test('config.json sai (javascript:) → cảnh báo, dùng mặc định cho trường đó, ứng dụng vẫn chạy', async ({ page }) => {
  await serveConfig(page, { ...CFG, remotes: { ...CFG.remotes, chat: 'javascript:alert(1)' } });
  await page.goto('/chat');
  await expect(page.getByTestId('config-warning')).toContainText('remotes.chat');
  await expect(page.getByTestId('practice-screen')).toBeVisible();        // dùng URL mặc định hợp lệ
});
test('config.json không có (404) → cảnh báo, dùng mặc định, ứng dụng vẫn chạy', async ({ page }) => {
  await serveConfig(page, 404);
  await page.goto('/chat');
  await expect(page.getByTestId('config-warning')).toContainText('config.json not found');
  await expect(page.getByTestId('practice-screen')).toBeVisible();
});

// ---------------------------------------------------------------- CSS
test('CSS: Host reset toàn cục; style Remote không đè nhau (cùng token màu, khác prefix)', async ({ page }) => {
  await page.goto('/lab');
  await pick(page, 'renting');
  await expect(page.getByTestId('profile')).toBeVisible();
  const bg = (loc: ReturnType<typeof page.getByRole>) => loc.evaluate((el) => getComputedStyle(el).backgroundColor);
  const send = await bg(page.getByTestId('send-button'));
  const save = await bg(page.getByRole('button', { name: 'Lưu' }));
  expect(send).toBe('rgb(40, 99, 68)');   // token xanh rừng của Cu Tít
  expect(save).toBe(send);
  expect(await page.evaluate(() => getComputedStyle(document.body).margin)).toBe('0px');
  expect(await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: 'Cu Tít', exact: true }).evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe('none');
});


test.describe('Generative Agent UI (real Facade, deterministic test provider)', () => {
  let fixtureServer: ChildProcess;
  const url = '/chat?facade=http://127.0.0.1:4002';
  test.beforeAll(async () => {
    fixtureServer = spawn('node', ['--experimental-strip-types', 'tests/fixtures/generative-provider.ts'], { stdio: 'pipe' });
    for (let i = 0; i < 60; i++) {
      try { if ((await fetch('http://127.0.0.1:4002/health')).ok) return; } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('Generative test provider did not start');
  });
  test.afterAll(() => fixtureServer?.kill());

  test('same scenario: conversation produces different UI, user action changes next UI, then text only', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url);
    await pick(page, 'renting');
    await lastAgentDone(page);
    await expect(page.getByTestId('scenario-form')).toHaveCount(0);
    await expect(page.getByTestId('agent-mode')).toContainText('Luyện tập tương tác');
    await say(page, 'I want to order noodles');
    await lastAgentDone(page);
    const form = page.getByTestId('scenario-form').last();
    await expect(form).toContainText('What would you like to order?');
    await expect(form).toContainText('Rice noodles in a warm broth');
    await form.getByRole('radio', { name: 'Phở', exact: true }).check();
    await form.getByLabel('Anything else?').fill('Vegetables please');
    await form.screenshot({ path: 'test-results/generative-ui-narrow.png' });
    await form.getByRole('button', { name: 'Continue' }).click();
    await lastAgentDone(page);
    await expect(page.getByTestId('agent-text').filter({ hasText: 'Bạn chọn Phở' })).toBeVisible();
    await expect(page.getByTestId('scenario-form').first()).toContainText('Phở · Vegetables please');
    await expect(page.getByTestId('scenario-form').first().getByRole('radio')).toHaveCount(0);
    const next = page.getByTestId('scenario-form').last();
    await expect(next).toContainText('How spicy?');
    await expect(next).toContainText('Tóm tắt hội thoại');
    await next.getByLabel('Spice level').selectOption('Not spicy');
    await next.getByLabel('Try saying your order').fill('Không cay ạ.');
    await next.getByRole('button', { name: 'Continue' }).click();
    await lastAgentDone(page);
    await expect(page.getByTestId('scenario-form')).toHaveCount(2);
    await expect(page.getByTestId('scenario-form').last()).toContainText('Not spicy · Không cay ạ.');
    await expect(page.getByTestId('scenario-form').last().locator('button[type=submit]')).toHaveCount(0);
    await say(page, 'Help me find a room');
    await lastAgentDone(page);
    await expect(page.getByTestId('scenario-form').last()).toContainText('What matters in your room?');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('Retry retains generated form answers; duplicate submit produces one request', async ({ page }) => {
    await page.goto(url); await pick(page, 'street_food'); await lastAgentDone(page);
    await say(page, 'I want noodles'); await lastAgentDone(page);
    const form = page.getByTestId('scenario-form').last();
    await form.getByRole('radio', { name: 'Bún', exact: true }).check();
    let submissions = 0;
    page.on('request', (r) => { if (r.url().endsWith('/chat/stream') && r.postDataJSON()?.interaction) submissions++; });
    await page.route('**/chat/stream', (route) => route.abort(), { times: 1 });
    await form.evaluate((el) => { (el as HTMLFormElement).requestSubmit(); (el as HTMLFormElement).requestSubmit(); });
    await expect(page.getByTestId('chat-error')).toBeVisible();
    expect(submissions).toBe(1);
    await page.getByTestId('chat-error').getByRole('button', { name: 'Thử lại' }).click();
    await lastAgentDone(page);
    await expect(page.getByTestId('agent-text').filter({ hasText: 'Bạn chọn Bún' })).toBeVisible();
    expect(submissions).toBe(2);
    await page.getByTestId('scenario-form').last().screenshot({ path: 'test-results/generative-ui-desktop.png' });
  });

  test('Stop prevents late UI; invalid output falls back to chat; keyboard selects generated choices', async ({ page }) => {
    await page.goto(url); await pick(page, 'street_food'); await lastAgentDone(page);
    await say(page, 'slow noodles');
    await expect(page.getByTestId('replying')).toBeVisible();
    await page.getByRole('button', { name: 'Dừng' }).click();
    await expect(page.getByTestId('stopped')).toBeVisible();
    await expect(page.getByTestId('scenario-form')).toHaveCount(0);
    await say(page, 'invalid ui'); await lastAgentDone(page);
    await expect(page.getByTestId('agent-text').filter({ hasText: 'Chưa hiển thị được câu hỏi tương tác' })).toBeVisible();
    await expect(page.getByTestId('chat-error')).toHaveCount(0);
    await expect(page.getByTestId('scenario-form')).toHaveCount(0);
    await say(page, 'noodles'); await lastAgentDone(page);
    const option = page.getByRole('radio', { name: 'Phở', exact: true });
    await option.focus(); await page.keyboard.press('Space'); await expect(option).toBeChecked();
    await page.getByRole('button', { name: 'Continue' }).click(); await lastAgentDone(page);
    await expect(page.getByTestId('scenario-form').last()).toContainText('How spicy?');
  });


  test('T226: compose, sequence and revise send edited answers at 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url); await pick(page, 'street_food'); await lastAgentDone(page);
    await say(page, 'practice workshop'); await lastAgentDone(page);
    const form = page.locator('form[data-testid="scenario-form"]');
    await form.getByRole('button', {name: 'một bát phở', exact: true}).press('Space');
    await form.getByRole('button', {name: 'Continue'}).click();
    await expect(form.getByRole('alert')).toContainText('build a sentence');
    await form.getByRole('button', {name: 'Cho tôi', exact: true}).press('Space');
    await form.getByRole('button', {name: 'Đưa Cho tôi lên trước'}).press('Enter');
    await form.getByRole('button', {name: 'Đưa Ask about the dish lên trước'}).press('Enter');
    await form.getByRole('button', {name: 'Cho tôi một bát phở ạ.'}).click();
    await expect(form.getByRole('textbox', {name: /Edit your sentence/})).toHaveValue('Cho tôi một bát phở ạ.');
    await form.getByRole('textbox', {name: /Edit your sentence/}).fill('Cho mình một bát phở nhé.');
    await expect(form.getByTestId('selection-preview')).toContainText('Ask about the dish → Find a seat');
    expect(await form.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await form.getByRole('button', {name: 'Continue'}).click(); await lastAgentDone(page);
    await expect(page.getByTestId('agent-text').last()).toContainText('Mình nhận được câu bạn vừa sửa.');
  });

  test('replaced questions collapse honestly; receipts expand; reduced motion and narrow layout', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url);
    const street = page.getByRole('img', { name: 'Cu Tít', exact: true });
    await expect(street).toBeVisible();
    await expect.poll(() => street.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    expect(await page.getByTestId('practice-screen').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.screenshot({ path: 'test-results/vietnam-practice.png', fullPage: true });
    await pick(page, 'street_food'); await lastAgentDone(page);
    const context = page.getByRole('button', { name: 'Bối cảnh', exact: true });
    await context.click();
    await expect(page.getByTestId('objectives')).toBeVisible();
    await context.click();
    await expect(page.getByTestId('objectives')).toBeHidden();
    await say(page, 'noodles'); await lastAgentDone(page);
    await say(page, 'Help me find a room'); await lastAgentDone(page);
    const receipt = page.getByTestId('scenario-form').first();
    await expect(receipt).toContainText('Đã tiếp tục trong hội thoại');
    await receipt.locator('summary').focus(); await page.keyboard.press('Enter');
    await expect(receipt.getByText('Tin nhắn sau của bạn đã thay thế câu hỏi này.')).toBeVisible();
    await expect(receipt.getByRole('button')).toHaveCount(0);
    const active = page.getByTestId('scenario-form').last();
    expect(await active.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: 'test-results/agent-polish-mobile.png', fullPage: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({ path: 'test-results/agent-polish-desktop.png', fullPage: true });
  });

  test('default chat shows interactive mode without fixed forms', async ({ page }) => {
    await page.goto('/chat'); await pick(page, 'renting'); await lastAgentDone(page);
    await expect(page.getByTestId('agent-mode')).toContainText('Luyện tập tương tác');
    await expect(page.getByTestId('scenario-form')).toHaveCount(0);
    await say(page, 'I want noodles'); await lastAgentDone(page);
    await expect(page.getByTestId('scenario-form')).toHaveCount(0);
  });

  test('comparison criteria, unsent preview, keyboard and mobile stay interactive', async ({ page }) => {
    await page.goto(url); await pick(page, 'street_food'); await lastAgentDone(page);
    await say(page, 'Compare two dishes'); await lastAgentDone(page);
    const form = page.getByTestId('scenario-form').last();
    await expect(form).toContainText('In warm broth'); await expect(form).toContainText('Thin round noodles');
    await expect(form.getByTestId('selection-preview')).toHaveCount(0);
    await form.getByRole('radio', { name: 'Phở', exact: true }).focus(); await page.keyboard.press('Space');
    await expect(form.getByTestId('selection-preview')).toContainText('Your dish: Phở');
    expect(await page.locator('[class~="chat:composer-shell"]').evaluate(el => getComputedStyle(el).position)).toBe('static');
    await page.screenshot({ path: 'test-results/comparison-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(form.getByRole('radio', { name: 'Phở', exact: true })).toBeChecked();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await form.getByRole('radio', { name: 'Bún', exact: true }).check();
    await expect(form.getByTestId('selection-preview')).toContainText('Your dish: Bún');
    await page.screenshot({ path: 'test-results/comparison-mobile.png', fullPage: true });
    await form.getByRole('button', { name: 'Continue', exact: true }).click(); await lastAgentDone(page);
    await expect(page.getByTestId('agent-text').filter({ hasText: 'Bạn chọn Bún' })).toBeVisible();
  });

  // T224: deterministic capability coverage, separate from live Groq acceptance.
  const adaptiveCases = [
    { id: 'renting', topics: ['Quiet street', 'Natural light'] },
    { id: 'doctor', topics: ['When it started', 'How it feels'] },
    { id: 'visa', topics: ['Documents to bring', 'Where to submit'] },
    { id: 'banking', topics: ['Documents to bring', 'Opening hours'] },
    { id: 'market', topics: ['Check ripeness', 'Ask the price'] },
    { id: 'neighbors', topics: ['Introduce myself', 'Ask about noise'] },
    { id: 'weddings', topics: ['Introduce myself', 'Offer congratulations'] },
    { id: 'street_food', topics: ['Less spicy', 'Extra herbs'] },
  ];
  for (const scenario of adaptiveCases) {
    test(`T224 test-only capability fixture: ${scenario.id} supports typed choices and quantity at 390px`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(url); await pick(page, scenario.id); await lastAgentDone(page);
      await say(page, `adaptive controls: ${scenario.id}`); await lastAgentDone(page);
      const form = page.getByTestId('scenario-form').last();
      await expect(form).toHaveAttribute('data-purpose', 'prepare');
      await expect(form).toContainText('Test-only capability fixture');
      await expect(form).toContainText('Chọn theo nhu cầu');
      await expect(form).toContainText('Choose two things you want to include.');
      await expect(form.getByTestId('selection-preview')).toHaveCount(0);
      await expect(form.getByRole('checkbox')).toHaveCount(3);
      const submissions: any[] = [];
      page.on('request', request => {
        if (request.url().endsWith('/chat/stream') && request.postDataJSON()?.interaction) submissions.push(request.postDataJSON());
      });
      const first = form.getByRole('checkbox', { name: scenario.topics[0], exact: true });
      await first.focus(); await page.keyboard.press('Space'); await expect(first).toBeChecked();
      await form.getByRole('checkbox', { name: scenario.topics[1], exact: true }).check();
      const value = scenario.id === 'market' ? '1.5' : '2';
      const unit = scenario.id === 'market' ? 'kg' : 'turns';
      await form.getByRole('spinbutton').fill(value);
      const preview = form.getByTestId('selection-preview');
      await expect(preview).toContainText('Chưa gửi');
      await expect(preview).toContainText(scenario.topics.join(', '));
      await expect(preview).toContainText(`${value} ${unit}`);
      expect(submissions).toHaveLength(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await form.getByRole('button', { name: 'Continue', exact: true }).click(); await lastAgentDone(page);
      expect(submissions).toHaveLength(1);
      expect(submissions[0].interaction.values).toEqual({ topics: scenario.topics, quantity: value });
      await expect(page.getByTestId('chat-error')).toHaveCount(0);
      // The fixture checks the structured message received FROM the real Facade too.
      await expect(page.getByTestId('agent-text').last()).toHaveText('Mình bắt đầu từ những ý bạn vừa chọn.');
      await expect(page.getByTestId('scenario-form')).toHaveCount(1);
      const receipt = page.getByTestId('scenario-form');
      await expect(receipt).toContainText(`${scenario.topics.join(', ')} · ${value} ${unit}`);
      await receipt.locator('summary').click();
      await expect(receipt.locator('dd').first()).toHaveText(scenario.topics.join(', '));
      await expect(receipt.locator('dd').last()).toHaveText(`${value} ${unit}`);
      await expect(receipt.getByRole('checkbox')).toHaveCount(0);
      await expect(receipt.getByRole('button')).toHaveCount(0);
    });
  }

  test('T224 checkbox limits and numeric min/max/step block invalid sends; steppers use the keyboard', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(url); await pick(page, 'market'); await lastAgentDone(page);
    await say(page, 'adaptive controls: market'); await lastAgentDone(page);
    const form = page.getByTestId('scenario-form');
    const quantity = form.getByRole('spinbutton', { name: 'Amount *', exact: true });
    const send = form.getByRole('button', { name: 'Continue', exact: true });
    let submissions = 0;
    page.on('request', request => { if (request.url().endsWith('/chat/stream') && request.postDataJSON()?.interaction) submissions++; });
    await quantity.fill('1');
    await send.click(); await expect(form.getByRole('alert')).toHaveText('Kiểm tra mục conversation topics trước khi tiếp tục.');
    const first = form.getByRole('checkbox', { name: 'Check ripeness', exact: true });
    const second = form.getByRole('checkbox', { name: 'Ask the price', exact: true });
    const third = form.getByRole('checkbox', { name: 'Bring my bag', exact: true });
    await first.check(); await expect(form).toContainText('Đã chọn 1');
    await send.click(); await expect(form.getByRole('alert')).toBeVisible();
    await second.check(); await expect(form).toContainText('Đã chọn 2'); await expect(third).toBeDisabled();
    await first.uncheck(); await expect(third).toBeEnabled();
    await third.check(); await expect(first).toBeDisabled();
    await expect(quantity).toHaveAttribute('min', '0.5');
    await expect(quantity).toHaveAttribute('max', '3');
    await expect(quantity).toHaveAttribute('step', '0.5');
    await expect(quantity).toHaveAttribute('data-unit', 'kg');
    await expect(quantity).toHaveAccessibleDescription(/Use the buttons or type a value within the range\./);
    await expect(quantity).toHaveAccessibleDescription(/0\.5–3 kg.*bước 0\.5/);
    for (const [typed, canonical] of [['.5', '0.5'], ['01', '1'], ['1e0', '1']]) {
      await quantity.fill(typed); await quantity.press('Tab');
      await expect(quantity).toHaveValue(canonical);
      expect(submissions).toBe(0);
    }
    for (const invalid of [
      { value: '0.25', reason: 'rangeUnderflow' },
      { value: '3.5', reason: 'rangeOverflow' },
      { value: '1.25', reason: 'stepMismatch' },
    ] as const) {
      await quantity.fill(invalid.value);
      expect(await quantity.evaluate((el, reason) => (el as HTMLInputElement).validity[reason], invalid.reason)).toBe(true);
      await send.click();
      expect(submissions).toBe(0);
      await expect(form.getByRole('spinbutton')).toHaveValue(invalid.value);
    }
    await quantity.fill('0.5');
    const increase = form.getByRole('button', { name: 'Tăng Amount', exact: true });
    const decrease = form.getByRole('button', { name: 'Giảm Amount', exact: true });
    await expect(decrease).toBeDisabled();
    await increase.focus(); await page.keyboard.press('Space'); await expect(quantity).toHaveValue('1');
    await decrease.focus(); await page.keyboard.press('Enter'); await expect(quantity).toHaveValue('0.5');
    await quantity.fill('3'); await expect(increase).toBeDisabled();
    await decrease.focus(); await page.keyboard.press('Space'); await expect(quantity).toHaveValue('2.5');
    await quantity.fill('1.5');
    expect(submissions).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await form.screenshot({ path: 'test-results/adaptive-controls-mobile.png' });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await form.screenshot({ path: 'test-results/adaptive-controls-desktop.png' });
    await send.click(); await lastAgentDone(page);
    expect(submissions).toBe(1);
    await expect(page.getByTestId('chat-error')).toHaveCount(0);
  });

  test('T224 Retry preserves arrays, decimal quantity and receipt without duplicate submissions', async ({ page }) => {
    await page.goto(url); await pick(page, 'market'); await lastAgentDone(page);
    await say(page, 'adaptive controls: market'); await lastAgentDone(page);
    const form = page.getByTestId('scenario-form');
    await form.getByRole('checkbox', { name: 'Check ripeness', exact: true }).check();
    await form.getByRole('checkbox', { name: 'Ask the price', exact: true }).check();
    await form.getByRole('spinbutton').fill('1.5');
    const submissions: any[] = [];
    page.on('request', request => {
      if (request.url().endsWith('/chat/stream') && request.postDataJSON()?.interaction) submissions.push(request.postDataJSON());
    });
    await page.route('**/chat/stream', route => route.abort(), { times: 1 });
    await form.evaluate(el => { (el as HTMLFormElement).requestSubmit(); (el as HTMLFormElement).requestSubmit(); });
    await expect(page.getByTestId('chat-error')).toBeVisible();
    expect(submissions).toHaveLength(1);
    await expect(form).toContainText('Check ripeness, Ask the price · 1.5 kg');
    await form.locator('summary').click();
    await expect(form).toContainText('Nếu phản hồi bị gián đoạn, hãy bấm Thử lại.');
    await page.getByTestId('chat-error').getByRole('button', { name: 'Thử lại' }).click(); await lastAgentDone(page);
    expect(submissions).toHaveLength(2);
    expect(submissions[1].interaction).toEqual(submissions[0].interaction);
    expect(submissions[1].interaction.values).toEqual({ topics: ['Check ripeness', 'Ask the price'], quantity: '1.5' });
    expect(submissions[1].requestId).not.toBe(submissions[0].requestId);
    await expect(page.getByTestId('chat-error')).toHaveCount(0);
    await expect(page.getByTestId('agent-text').last()).toHaveText('Mình bắt đầu từ những ý bạn vừa chọn.');
    await expect(form.getByRole('button')).toHaveCount(0);
  });
});
