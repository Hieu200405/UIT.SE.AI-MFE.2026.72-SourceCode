const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');

const facade = process.env.LIVE_FACADE_URL || 'http://localhost:4023';
const host = process.env.LIVE_HOST_URL || 'http://localhost:3000';
const output = path.resolve(process.env.LIVE_OUTPUT_DIR || 'test-results/t235-context');
const pace = Math.max(15000, Number(process.env.LIVE_PACE_MS) || 32000);
const report = { status: 'running', retry: false, cases: [] };
const save = () => writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));

async function verify(browser, id, scenario) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const result = { id, status: 'running', turns: [] };
  report.cases.push(result);
  const replies = page.getByTestId('agent-text')
    .filter({ hasNotText: /^The interactive question could not be displayed\./ });
  const errors = page.getByTestId('chat-error');
  const form = page.locator('form[data-testid="scenario-form"]').last();

  async function turn(input, action) {
    const before = await replies.count();
    if (input !== null) await page.waitForTimeout(pace);
    await action();
    await expect(replies.nth(before).or(errors).first()).toBeVisible({ timeout: 90000 });
    await expect(page.getByTestId('replying')).toHaveCount(0, { timeout: 90000 });
    if (await errors.count()) throw new Error(await errors.innerText());
    const reply = await replies.nth(before).innerText();
    result.turns.push({ input, reply });
    await save();
    return reply;
  }

  async function send(input) {
    return turn(input, async () => {
      await page.getByLabel('Your reply').fill(input);
      await page.getByTestId('send-button').click();
    });
  }

  async function choose(pattern) {
    await expect(form).toBeVisible();
    const radio = form.getByRole('radio', { name: pattern }).first();
    const checkbox = form.getByRole('checkbox', { name: pattern }).first();
    const select = form.locator('select').first();
    let value;
    if (await radio.count()) {
      value = await radio.getAttribute('value');
      await radio.check();
    } else if (await checkbox.count()) {
      value = await checkbox.getAttribute('value');
      await checkbox.check();
    } else {
      const option = select.getByRole('option', { name: pattern }).first();
      await expect(option).toHaveCount(1);
      value = await option.getAttribute('value');
      await select.selectOption(value);
    }
    await expect(form.getByTestId('selection-preview')).toContainText(value);
    await form.screenshot({ path: path.join(output, id + '-' + result.turns.length + '-choice.png') });
    const reply = await turn({ choice: value }, () => form.locator('button[type=submit]').click());
    await expect(page.getByTestId('scenario-form').filter({ hasText: 'Sent' }).last()).toContainText(value);
    return reply;
  }

  try {
    await page.goto(host + '/chat?facade=' + encodeURIComponent(facade) + '&streamTimeout=45000');
    const opening = await turn(null, () => page.getByTestId('scenario-' + id).click());
    if (id === 'renting') assert.doesNotMatch(opening, /cháu (?:xin )?chào bác|cháu muốn thuê/iu);
    await scenario({ send, choose, form });
    result.status = 'passed';
  } catch (error) {
    result.status = 'failed';
    result.error = error.message;
  } finally {
    await page.screenshot({ path: path.join(output, id + '-conversation.png'), fullPage: true });
    await page.close();
    await save();
  }
}

let browser;
(async () => {
  await mkdir(output, { recursive: true });
  const { dongAmounts, bankingDocumentIssue, bankingSpokenDocumentIssue, bankingPaperworkOptions } =
    await import('../packages/ai-service-facade/src/response-quality.ts');
  const total = (reply, amount) => {
    assert.equal(dongAmounts(reply).at(-1), amount, reply);
  };
  const rentalBudget = (reply) => {
    assert.ok(dongAmounts(reply).includes(4000000) || /\b(?:4|bốn)\s+triệu(?:\s+đồng)?/iu.test(reply), reply);
  };
  const scenarios = {
    async market({ send, choose }) {
      total(await send('Mình lấy 1 kg xoài. Giá đã thống nhất cho bài luyện này là 120.000 đồng mỗi ký. Vậy tổng bao nhiêu?'), 120000);
      await send('Mình có thể đổi lượng xoài. Cho mình một thẻ để chọn giữa 1 kg và 0,5 kg, giữ nguyên giá theo ký nhé.');
      total(await choose(/(?:0[,.]5\s*(?:kg|ký)|nửa\s*(?:kg|ký)|500\s*g)/iu), 60000);
      await send('Cho mình xin thêm cái túi miễn phí nhé.');
      total(await send('Vậy tổng đơn hiện tại bao nhiêu?'), 60000);
      total(await send('Mình đổi lại lấy 1 kg xoài như lúc đầu. Tổng bây giờ bao nhiêu?'), 120000);
    },
    async renting({ send, choose }) {
      await send('Cháu ưu tiên phòng yên tĩnh, ngân sách tối đa 4 triệu đồng một tháng ạ.');
      await send('Cháu đang cân nhắc đổi ưu tiên. Bác cho cháu thẻ chọn một tiêu chí ưu tiên trước, phòng yên tĩnh hoặc phòng gần trạm xe buýt nhé.');
      await choose(/(?:xe buýt|bus)/iu);
      const recap = await send('Bác nhắc lại giúp cháu đúng một ưu tiên mới nhất và ngân sách đã nói với ạ.');
      assert.match(recap, /xe buýt/iu);
      assert.doesNotMatch(recap, /yên tĩnh/iu);
      assert.doesNotMatch(recap, /\?/);
      rentalBudget(recap);
      const changed = await send('Cháu đổi ý, giờ phòng yên tĩnh là ưu tiên số một. Bác nhắc lại đúng một ưu tiên và ngân sách giúp cháu.');
      assert.match(changed, /yên tĩnh/iu);
      assert.doesNotMatch(changed, /\?/);
      rentalBudget(changed);
    },
    async banking({ send, choose, form }) {
      await send('Mình muốn tập hỏi nhân viên về việc rút tiền mặt ạ.');
      await send('Mình đang cân nhắc đổi chủ đề. Cho mình thẻ chọn giữa rút tiền mặt và mở tài khoản để luyện nói nhé.');
      await choose(/(?:mở tài khoản|open(?:ing)? an? account)/iu);
      const request = 'Với dịch vụ mình vừa chọn, mình muốn tập hỏi về hồ sơ mở tài khoản. Cho mình chọn giữa vài câu hỏi tiếng Việt về giấy tờ của dịch vụ đó nhé.';
      const reply = await send(request);
      assert.equal(bankingSpokenDocumentIssue(reply), null, reply);
      await expect(form).toBeVisible();
      const options = await form.locator('[class~="chat:choice-text"],select option:not([value=""])').allTextContents();
      assert.ok(bankingPaperworkOptions(options, request), JSON.stringify(options));
      assert.equal(bankingDocumentIssue({
        title: await form.locator('h3').innerText(),
        description: await form.locator('[class~="chat:form-description"]').innerText(),
        submitLabel: await form.locator('button[type=submit]').innerText(),
        fields: (await form.locator('legend').allTextContents()).map(label => ({ label, options })),
      }), null);
      const question = options[0];
      const revised = await send(`Câu “${question}” nói sao cho tự nhiên hơn? Cho mình một câu tiếng Việt để hỏi nhân viên nhé.`);
      assert.match(revised, /(?:hồ sơ|giấy tờ)/iu);
      assert.match(revised, /mở tài khoản/iu);
      assert.match(revised, /\?/u);
      assert.equal(bankingSpokenDocumentIssue(revised), null, revised);
    },
  };
  report.health = await (await fetch(facade + '/health')).json();
  assert.equal(report.health.mode, 'llm');
  assert.equal(report.health.dev, false);
  assert.ok(process.env.PW_CHROMIUM_PATH && path.basename(process.env.PW_CHROMIUM_PATH).toLowerCase() === 'msedge.exe', 'Set PW_CHROMIUM_PATH to Edge');
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH, headless: true });
  report.browser = browser.version();
  const selected = process.env.LIVE_CONTEXT_SCENARIOS?.split(',') ?? Object.keys(scenarios);
  for (const id of selected) assert.ok(Object.hasOwn(scenarios, id), 'Unknown scenario ' + id);
  for (const id of selected) {
    if (report.cases.length) await new Promise(resolve => setTimeout(resolve, pace));
    await verify(browser, id, scenarios[id]);
  }
  report.status = report.cases.every(entry => entry.status === 'passed') ? 'passed' : 'failed';
})().catch(error => {
  report.status = 'failed';
  report.error = error.message;
}).finally(async () => {
  await browser?.close();
  await save();
  if (report.status !== 'passed') process.exitCode = 1;
  console.log(JSON.stringify({ status: report.status, report: path.join(output, 'report.json') }));
});
