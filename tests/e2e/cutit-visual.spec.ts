import { expect, test } from '@playwright/test';

test('Cu Tít: Landing responsive, theme giữ bố cục và bưu thiếp hoạt động', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [320, 390, 810, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const theme = page.getByRole('button', { name: 'Giao diện tối' });
    const start = page.getByRole('link', { name: 'Bắt đầu học' });
    const title = page.getByRole('heading', { name: 'Đi một vòng, học một câu.' });
    await expect(title).toBeVisible();
    const fit = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(await fit()).toBe(true);
    const before = await start.boundingBox();
    if (width === 1440) await page.screenshot({ path: info.outputPath('landing-sang.png'), fullPage: true });
    await theme.click();
    await expect(theme).toHaveAttribute('aria-pressed', 'true');
    expect(await start.boundingBox()).toEqual(before);
    expect(await fit()).toBe(true);
    await page.getByRole('button', { name: 'Bến sông' }).click();
    await expect(page.getByRole('button', { name: 'Bến sông' })).toHaveAttribute('aria-pressed', 'true');
    const scene = page.locator('[data-scene="2"]');
    await expect.poll(() => scene.evaluate(async element => {
      const value = getComputedStyle(element).backgroundImage;
      const image = new Image();
      image.src = value.slice(5, -2);
      await image.decode();
      return image.naturalWidth;
    })).toBeGreaterThan(0);
    if (width === 1440) await page.screenshot({ path: info.outputPath('landing-toi.png'), fullPage: true });
    await theme.click();
  }
});

test('Cu Tít: ghép câu, thanh điệu, phương ngữ và bản xem trước camera', async ({ page }) => {
  await page.addInitScript(() => {
    const voice = { lang: 'vi-VN' };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => [voice],
        cancel: () => {},
        speak: (utterance: { text: string; lang: string; onend: () => void }) => {
          document.body.dataset.testSpoken = utterance.lang + ':' + utterance.text;
          utterance.onend();
        },
      },
    });
  });
  await page.goto('/practice');
  await expect(page.getByRole('heading', { name: 'Ghép lời chào' })).toBeVisible();
  await page.getByRole('link', { name: 'Ghép câu' }).click();
  const bank = page.getByRole('group', { name: 'Các mảnh từ' });
  for (const word of ['Cháu', 'chào', 'bà', 'ạ!']) await bank.getByRole('button', { name: word, exact: true }).click();
  await page.getByRole('button', { name: 'Kiểm tra câu' }).click();
  await expect(page.getByText('Đúng rồi! “Cháu chào bà ạ!”')).toBeVisible();
  await page.getByRole('link', { name: '← Luyện tập' }).click();
  await page.getByRole('link', { name: 'Thử thanh điệu' }).click();
  await page.getByRole('group', { name: 'Chọn tiếng có thanh sắc' }).getByRole('button', { name: 'má', exact: true }).click();
  await expect(page.getByText('Đúng! “Má” có dấu sắc.')).toBeVisible();
  await page.getByRole('link', { name: '← Luyện tập' }).click();
  await page.getByRole('link', { name: 'Luyện phát âm' }).click();
  await page.getByRole('group', { name: 'Từ luyện phát âm' }).getByRole('button', { name: 'má', exact: true }).click();
  await page.getByRole('button', { name: 'Nghe mẫu' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-test-spoken', 'vi-VN:má');
  await page.getByRole('link', { name: '← Luyện tập' }).click();
  await page.getByRole('link', { name: 'Xem ví dụ' }).click();
  await page.getByRole('button', { name: 'Nam', exact: true }).click();
  await expect(page.getByText('trái khóm', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: '← Luyện tập' }).click();
  await page.getByRole('link', { name: 'Xem thẻ từ' }).click();
  await expect(page.getByText('Camera sẽ được bổ sung sau.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mở camera' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Thẻ tiếp theo' }).click();
  await expect(page.getByText('cái cốc', { exact: true })).toBeVisible();
});
