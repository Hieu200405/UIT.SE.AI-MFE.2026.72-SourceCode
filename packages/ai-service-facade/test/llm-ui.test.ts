import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { RateLimiter, streamCompletion } from '../src/llm.ts';
import { ReplyParser } from '../src/reply-parser.ts';
import { buildMessages } from '../src/prompt.ts';
import { resolveAddressTerms } from '../../rules-xung-ho/src/index.ts';
import { rules, renting, feed, FULL, fake, reset, start, run, msg, viText, generated, uiReply, formFrom } from './llm-fixture.ts';

test('T251: missing or null form offers contextual reply suggestions; valid forms take priority', async () => {
  reset(); const { client } = await start();
  for (const reply of ['<vi>Phòng ở tầng hai.</vi><en>The room is on the second floor.</en>',
    '<vi>Phòng ở tầng hai.</vi><en>The room is on the second floor.</en><ui>null</ui>']) {
    fake.reply = reply;
    const result = await run(client, { ...msg('Phòng ở đâu?'), interactive: true, replySuggestions: true });
    assert.equal(result.outcome, 'done');
    assert.ok(result.events.some(e => e.type === 'ui_card' && e.card.type === 'reply_suggestion'));
  }
  fake.reply = uiReply(generated());
  const result = await run(client, { ...msg('Help me choose'), interactive: true, replySuggestions: true });
  assert.ok(result.events.some(e => e.type === 'ui_card' && e.card.type === 'scenario_form'));
  assert.ok(!result.events.some(e => e.type === 'ui_card' && e.card.type === 'reply_suggestion'));
});

test('T251: invalid fallback preserves completed dialogue', async () => {
  let calls = 0;
  const { client } = await start({ engine: { llm: { baseUrl: 'http://localhost', apiKey: 'test', model: 'test' },
    fetchImpl: async () => {
      const content = ++calls === 1 ? '<vi>Phòng ở tầng hai.</vi><en>Second floor.</en>' : '{invalid';
      return new Response('data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\ndata: [DONE]\n\n');
    } } });
  const result = await run(client, { ...msg('Phòng ở đâu?'), interactive: true, replySuggestions: true });
  assert.equal(result.outcome, 'done');
  assert.ok(!result.events.some(e => e.type === 'ui_card' && e.card.type === 'reply_suggestion'));
  assert.ok(viText(result.events).includes('Phòng ở tầng hai.'));
});

test('UI parser handles every chunk boundary without mixing JSON into speech; incomplete block is detectable', () => {
  const raw = uiReply(generated());
  for (let size = 1; size <= raw.length; size++) {
    const p = new ReplyParser(); const pieces: ReturnType<typeof p.push> = [];
    for (let i = 0; i < raw.length; i += size) pieces.push(...p.push(raw.slice(i, i + size)));
    pieces.push(...p.end());
    assert.deepEqual(JSON.parse(pieces.filter((x) => x.section === 'ui').map((x) => x.text).join('')), generated());
    assert.equal(pieces.filter((x) => x.section === 'vi').map((x) => x.text).join(''), 'Bạn muốn chọn món nào?');
    assert.equal(p.uiStarted, 1); assert.equal(p.uiCompleted, 1);
  }
  const p = new ReplyParser(); p.push(raw.slice(0, -5)); p.end(); assert.equal(p.uiCompleted, 0);
});

test('LLM decides UI/no UI; selections and original question return to model; next UI is different', async () => {
  reset(); const { client } = await start();
  fake.reply = uiReply(generated('Choose your lunch'));
  const first = await run(client, { ...msg('I want to order lunch'), interactive: true });
  const form = formFrom(first.events);
  assert.equal(form.title, 'Choose your lunch');
  assert.ok(!JSON.stringify(first.events.filter((e) => e.type === 'text_delta')).includes('submitLabel'));
  assert.ok(fake.requests[0].body.messages[0].content.includes('Do not follow a fixed form sequence'));
  assert.equal(fake.requests[0].body.max_tokens, 2400);
  fake.reply = uiReply({ title: 'Choose spice level', description: 'How spicy would you like your phở?', submitLabel: 'Use this preference',
    fields: [{ id: 'spice', label: 'Spice level', kind: 'select', required: true, options: ['Not spicy', 'A little spicy'] }] }).replace('Bạn muốn chọn món nào?', 'Bạn muốn ăn cay không?');
  const second = await run(client, { ...msg('Phở'), interactive: true, interaction: { formId: form.formId, values: { dish: 'Phở' } } });
  const next = formFrom(second.events);
  assert.equal(next.title, 'Choose spice level'); assert.notEqual(next.formId, form.formId);
  const userMessage = fake.requests.at(-1)!.body.messages.at(-1);
  assert.equal(userMessage.role, 'user');
  assert.deepEqual(JSON.parse(userMessage.content).answers, [{ field: 'dish', question: 'Dish', value: 'Phở' }]);
  assert.equal(JSON.parse(userMessage.content).question, 'Choose your lunch');
  assert.ok(!fake.requests.at(-1)!.body.messages[0].content.includes('Choose your lunch'));
  assert.equal((await client.getProgress()).totals.turns, 1, 'selection is not graded as a Vietnamese practice turn');
  fake.reply = '<vi>Được rồi.</vi><en>All right.</en><ui>null</ui>';
  const third = await run(client, { ...msg('Not spicy'), interactive: true, interaction: { formId: next.formId, values: { spice: 'Not spicy' } } });
  assert.equal(third.outcome, 'done');
  assert.ok(!third.events.some((e) => e.type === 'ui_card' && e.card.type === 'scenario_form' && (e.card.data as { fields: { id: string }[] }).fields[0]?.id !== 'next_step'));
  assert.ok(fake.requests.at(-1)!.body.messages.some((m: any) => m.role === 'user' && m.content.includes('Phở')));
  await assert.rejects(run(client, { ...msg('Replay'), interactive: true, interaction: { formId: next.formId, values: { spice: 'Not spicy' } } }), (e: any) => e.status === 409);
});

test('generated UI bound to user and scenario; reject invalid/missing/unknown values before calling provider', async () => {
  reset(); const { client, base } = await start(); fake.reply = uiReply(generated());
  const form = formFrom((await run(client, { ...msg('Help me choose'), interactive: true })).events);
  const submit = async (values: Record<string, string>, scenarioId = 'renting', id = client.anonymousId) => fetch(base + '/chat/stream', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-anonymous-id': id },
    body: JSON.stringify({ ...msg('Choose'), scenarioId, interactive: true, interaction: { formId: form.formId, values } }),
  });
  const count = fake.requests.length;
  for (const values of [{}, { dish: 'invalid' }, { dish: 'Phở', extra: 'x' }, { dish: 'x'.repeat(301) }]) assert.equal((await submit(values)).status, 400);
  assert.equal((await submit({ dish: 'Phở' }, 'market')).status, 409);
  assert.equal((await submit({ dish: 'Phở' }, 'renting', 'another-anonymous-user')).status, 409);
  assert.equal(fake.requests.length, count);
  fake.reply = '<vi>Cảm ơn.</vi><en>Thank you.</en>';
  await run(client, { ...msg('I will type instead'), interactive: true });
  assert.equal((await submit({ dish: 'Phở' })).status, 409);
});

test('T226: a repeated Vietnamese opener cannot leak the translation or card into speech', async () => {
  const json = JSON.stringify(generated());
  const raw = '<vi>Cháu muốn so sánh hai phòng ạ? <vi> <en>Would you like to compare rooms?</en> <ui>' + json + '</ui>';
  const unclosed = raw.replace('<vi> <en>', '<en>').replace('</en>', '');
  for (const output of [raw, unclosed]) {
    for (let size = 1; size <= output.length; size++) {
      const parser = new ReplyParser();
      const pieces = [];
      for (let offset = 0; offset < output.length; offset += size) pieces.push(...parser.push(output.slice(offset, offset + size)));
      pieces.push(...parser.end());
      const section = (name: string) => pieces.filter(piece => piece.section === name).map(piece => piece.text).join('').trim();
      assert.equal(section('vi'), 'Cháu muốn so sánh hai phòng ạ?', `size ${size}`);
      assert.equal(section('en'), 'Would you like to compare rooms?', `size ${size}`);
      assert.equal(section('ui'), json, `size ${size}`);
      assert.equal(parser.uiCompleted, 1);
    }
  }
  const {client} = await start({engine: {fetchImpl: async () => new Response(
    'data: ' + JSON.stringify({choices: [{delta: {content: raw}}]}) + '\n\ndata: [DONE]\n\n',
  )}});
  const result = await run(client, {...msg('Help me compare rooms'), interactive: true});
  assert.equal(result.outcome, 'done');
  assert.equal(viText(result.events).trim(), 'Cháu muốn so sánh hai phòng ạ?');
  assert.equal(formFrom(result.events).title, generated().title);
});

test('T226: malformed, unsupported, oversized, duplicate and truncated UI preserve speech without exposing a card', async () => {
  reset(); const { client } = await start();
  const baseText = '<vi>Chọn món nhé.</vi><en>Choose a dish.</en>';
  const invalid = [
    '<ui>{bad json}</ui>',
    `<ui>${JSON.stringify({ ...generated(), actionUrl: 'https://example.invalid' })}</ui>`,
    `<ui>${JSON.stringify({ ...generated(), fields: [{ id: 'run', label: 'Run', kind: 'html', required: true }] })}</ui>`,
    `<ui>${JSON.stringify(generated())}`,
    `<ui>${JSON.stringify(generated())}</ui><ui>null</ui>`,
    `<ui>${JSON.stringify({ ...generated(), description: 'x'.repeat(12_001) })}</ui>`,
  ];
  for (const [index, suffix] of invalid.entries()) {
    fake.chunkSize = 512;
    fake.reply = baseText + suffix;
    const r = await run(client, { ...msg('Ask me'), interactive: true });
    assert.equal(r.outcome, 'done');
    assert.ok(r.events.some((e) => e.type === 'done'));
    assert.equal((await client.getProgress()).totals.turns, index + 1);
    assert.ok(!r.events.some((e) => e.type === 'ui_card' && e.card.type === 'scenario_form' && (e.card.data as { fields: { id: string }[] }).fields[0]?.id !== 'next_step'));
    assert.ok(r.events.some((e) => e.type === 'ui_card'));
    assert.ok(!JSON.stringify(r.events).includes('actionUrl'));
    assert.ok(!JSON.stringify(r.events).includes('Run'));
  }
});

test('T226: a disconnected repair cannot publish or save even a complete JSON object', async () => {
  let calls = 0;
  const {client} = await start({engine: {fetchImpl: async () => {
    const first = ++calls === 1;
    const content = first ? '<vi>Chọn món nhé.</vi><ui>{broken}</ui>' : JSON.stringify(generated());
    return new Response('data: ' + JSON.stringify({choices: [{delta: {content}}]}) + '\n\n' + (first ? 'data: [DONE]\n\n' : ''));
  }}});
  const result = await run(client, {...msg('Choose a dish.'), interactive: true});
  assert.equal(result.outcome, 'done');
  assert.equal(calls, 2);
  assert.ok(result.events.some(event => event.type === 'ui_card'));
  assert.ok(!result.events.some(event => event.type === 'ui_card' && event.card.type === 'scenario_form' && (event.card.data as { fields: { id: string }[] }).fields[0]?.id !== 'next_step'));
});

test('legacy client ignores LLM UI; web open can generate UI without counting a turn', async () => {
  reset(); const { client } = await start(); fake.reply = uiReply(generated());
  const legacy = await run(client, msg('Hi'));
  assert.ok(!legacy.events.some((e) => e.type === 'ui_card' && e.card.type === 'scenario_form' && (e.card.data as { fields: { id: string }[] }).fields[0]?.id !== 'next_step'));
  const open = await run(client, { requestId: 'generated-open', scenarioId: 'renting', kind: 'open', interactive: true });
  formFrom(open.events);
  const openingPrompt = fake.requests.at(-1)!.body.messages;
  assert.match(openingPrompt.at(-1)!.content, /Open this conversation in character as the landlord/i);
  assert.doesNotMatch(openingPrompt[0].content, /possible line for the learner/);
  assert.equal((await client.getProgress()).totals.turns, 1);
  assert.ok(!open.events.some((e) => e.type === 'user_translation'));
});

test('failed generation preserves submitted form for retry; completed submission consumes it', async () => {
  let now = 0;
  reset(); const { client } = await start({ engine: { limiter: new RateLimiter(100, () => now) } }); fake.reply = uiReply(generated());
  const form = formFrom((await run(client, { ...msg('Choose'), interactive: true })).events);
  const action = { ...msg('Phở'), interactive: true, interaction: { formId: form.formId, values: { dish: 'Phở' } } };
  fake.mode = '429';
  assert.equal((await run(client, action)).outcome, 'error');
  fake.mode = 'ok'; fake.reply = '<vi>Được.</vi><en>Okay.</en>';
  assert.equal((await run(client, { ...action, requestId: 'too-soon' })).outcome, 'error');
  now = 60001;
  assert.equal((await run(client, { ...action, requestId: 'retry-action' })).outcome, 'done');
  await assert.rejects(run(client, { ...action, requestId: 'replay-action' }), (e: any) => e.status === 409);
});

test('length termination is a retryable error instead of accepting a truncated answer', async () => {
  const wire = 'data: {"choices":[{"delta":{"content":"<vi>Hello"}}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"length"}]}\n\n';
  await assert.rejects(async () => {
    for await (const _ of streamCompletion({ baseUrl: 'https://fixture.invalid', apiKey: 'test', model: 'test' }, [], undefined, async () => new Response(wire))) { /* consume */ }
  }, (e: any) => e.code === 'truncated' && e.retryable);
});

test('long conversation retains valid UI and the latest answer with bounded context', async () => {
  reset(); fake.chunkSize = 2048; const { client } = await start();
  let form;
  for (let i = 0; i < 14; i++) {
    const decision = generated(`Decision ${i}`); decision.fields[0].label = `Decision ${i}`;
    fake.reply = uiReply({ ...decision, summary: [{ label: 'Practice turn', value: String(i) }] }).replace('Bạn muốn chọn món nào?', 'Mình tiếp tục nhé.');
    const r = await run(client, { ...msg(`Practice ${i}`), interactive: true, ...(form ? { interaction: { formId: form.formId, values: { dish: 'Phở' } } } : {}) });
    assert.equal(r.outcome, 'done'); form = formFrom(r.events);
    assert.equal(form.title, `Decision ${i}`);
    const messages = fake.requests.at(-1)!.body.messages;
    assert.ok(messages.length <= 9);
    assert.ok(messages.slice(1, -1).reduce((n: number, m: any) => n + m.content.length, 0) <= 10_000);
    if (i) assert.ok(messages.at(-1).content.includes('Phở'));
  }
});

test('oversized history is bounded without cutting a message or promoting it to system', () => {
  const result = resolveAddressTerms({ learner: { age: 28 }, counterpart: { gender: 'male', ageRange: 'over50' }, relationship: 'landlord' }, rules);
  const messages = buildMessages({ scenario: renting, profile: { purpose: 'settling', age: 28, gender: 'unknown', region: 'south' }, result, history: [{ role: 'user', text: 'x'.repeat(20000) }, { role: 'assistant', text: 'Latest complete answer' }], userMessage: 'Continue', interactive: true });
  assert.equal(messages.length, 3); assert.equal(messages[1].content, 'Latest complete answer');
  assert.ok(messages[0].content.includes('Do not start every reply with Dạ'));
});

test('transport heartbeat prevents client idle timeout while provider prepares first token', async () => {
  const { client } = await start({ engine: { fetchImpl: async () => {
    await new Promise((r) => setTimeout(r, 5200));
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: '<vi>Còn phòng nhé.</vi><en>A room is available.</en>' } }] })}\n\ndata: [DONE]\n\n`);
  } } }, { timeoutMs: 6500 });
  const r = await run(client, { ...msg('Is a room available?'), interactive: true }, { idleTimeoutMs: 4500 });
  assert.equal(r.outcome, 'done'); assert.equal(viText(r.events), 'Còn phòng nhé.');
});

test('prose before protocol never leaks UI or tags regardless of chunk boundary', () => {
  const input = 'Có trà đá. ' + FULL + '<ui>{"title":"private UI payload"}</ui>';
  for (const size of [1, 2, 7, 30, 500]) {
    const r = feed(input, size);
    assert.equal(r.vi, 'Điện ba nghìn rưỡi một số.');
    assert.ok(!r.vi.includes('<') && !r.vi.includes('private UI payload'));
  }
});
