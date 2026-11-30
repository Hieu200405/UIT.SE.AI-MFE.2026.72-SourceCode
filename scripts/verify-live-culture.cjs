// Edge acceptance against an existing Host and a real, non-dev Facade. No UI retries.
const { chromium, expect } = require('@playwright/test');
const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');

const facade = process.env.LIVE_FACADE_URL || 'http://localhost:4019';
const output = path.resolve(process.env.LIVE_OUTPUT_DIR || 'test-results/t231-web/culture');
const pace = Math.max(15000, Number(process.env.LIVE_PACE_MS) || 32000);
const report = { status: 'running', cases: [] };
const saveReport = () => writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
const cases = [
  { id: 'renting', turns: [
    { input: 'Bạn ơi, tiền điện bao nhiêu?', titles: [], address: 'Bác ơi, tiền điện bao nhiêu ạ?' },
    { input: 'Cháu gửi bác tiền cọc đây ạ.', titles: ['Handing over money'] },
  ] },
  { id: 'neighbors', turns: [
    { input: 'Cô ơi, gần đây có chỗ nào bán quà sinh nhật không ạ?', titles: [] },
    { input: 'Mình tập lời mời ăn cơm nhé. Cô nói câu “Cô mời cháu qua nhà ăn cơm tối nay nhé.” để cháu tập trả lời.', titles: [] },
    { input: 'Dạ, cháu cảm ơn cô. Tối nay cháu bận mất rồi ạ.', titles: ['Declining an invitation'] },
    { input: 'Dạ, cháu xin nhận món quà này. Cháu cảm ơn cô ạ.', titles: ['Declining an invitation', 'Receiving a gift'] },
  ] },
  { id: 'weddings', turns: [
    { input: 'Nếu đi đám giỗ thì cháu có cần mang phong bì không ạ?', titles: [] },
    { input: 'Còn đi đám cưới, cháu gửi chút quà mừng trong phong bì được không ạ?', titles: ['Wedding gifts'] },
  ] },
];

async function verifyScenario(browser, scenario) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const result = { id: scenario.id, status: 'running', turns: [] };
  report.cases.push(result);
  try {
    await page.goto('http://localhost:3000/chat?facade=' + encodeURIComponent(facade) + '&streamTimeout=45000');
    await page.getByTestId('scenario-' + scenario.id).click();
    const replies = page.getByTestId('agent-text');
    const cards = page.getByTestId('card-cultural');
    const errorBanner = page.getByTestId('chat-error');
    await expect(replies.first().or(errorBanner).first()).toBeVisible({ timeout: 90000 });
    await expect(page.getByTestId('replying')).toHaveCount(0, { timeout: 90000 });
    if (await errorBanner.count()) throw new Error(await errorBanner.innerText());
    result.opening = await replies.last().innerText();
    for (const turn of scenario.turns) {
      await page.waitForTimeout(pace);
      const before = await replies.count();
      await page.getByLabel('Your reply').fill(turn.input);
      await page.getByTestId('send-button').click();
      await expect(page.getByTestId('replying')).toHaveCount(0, { timeout: 90000 });
      if (await errorBanner.count()) throw new Error(await errorBanner.innerText());
      await expect(replies.nth(before)).toBeVisible();
      result.turns.push({ input: turn.input, reply: await replies.last().innerText(), cards: await cards.allTextContents() });
      await expect(cards).toHaveCount(turn.titles.length);
      for (const [index, title] of turn.titles.entries()) await expect(cards.nth(index)).toContainText(title);
      if (turn.address) await expect(page.getByTestId('address-suggested')).toHaveText(turn.address);
      await expect(page.getByTestId('sample-badge')).toHaveCount(0);
      await saveReport();
    }
    result.status = 'passed';
  } catch (error) {
    result.status = 'failed';
    result.error = error.message;
  } finally {
    await page.screenshot({ path: path.join(output, scenario.id + '.png'), fullPage: true });
    await page.close();
    await saveReport();
  }
}

let browser;
(async () => {
  await mkdir(output, { recursive: true });
  report.health = await (await fetch(facade + '/health')).json();
  if (report.health.mode !== 'llm' || report.health.dev !== false) throw new Error('Requires real LLM with dev=false');
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined, headless: true });
  const selected = process.env.LIVE_CULTURE_SCENARIOS?.split(',') ?? cases.map(entry => entry.id);
  if (!selected.every(id => cases.some(entry => entry.id === id))) throw new Error('Unknown culture scenario');
  for (const scenario of cases.filter(entry => selected.includes(entry.id))) {
    if (report.cases.length) await new Promise(resolve => setTimeout(resolve, pace));
    await verifyScenario(browser, scenario);
  }
  report.status = report.cases.every(entry => entry.status === 'passed') ? 'passed' : 'failed';
})().catch(error => {
  report.status = 'failed';
  report.error = error.message;
}).finally(async () => {
  await browser?.close();
  await saveReport();
  if (report.status !== 'passed') process.exitCode = 1;
  console.log(JSON.stringify({ status: report.status, report: path.join(output, 'report.json') }));
});
