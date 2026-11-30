import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type http from 'node:http';
import type { FormValue, Scenario, ScenarioFormData, StreamEvent } from '@app/shared-types';
import { createFacadeClient, StreamTimeoutError, FacadeError } from '@app/facade-client';
import { createFacade } from '../src/server.ts';
import { detectAddressCorrection } from '../src/mock-llm.ts';
import { computeConfidence } from '../src/progress.ts';
import { translateLearnerMessage } from '../src/scripts.ts';
import { resolveAddressTerms } from '../../rules-xung-ho/src/index.ts';
import { loadRules } from '../../rules-xung-ho/src/load-node.ts';
import { interactionMessage, parseGeneratedForm, validInteraction } from '../src/interactive.ts';

const scenarios: Scenario[] = JSON.parse(readFileSync(new URL('../data/scenarios.json', import.meta.url), 'utf-8')).scenarios;
const rules = loadRules();
let server: http.Server; let devServer: http.Server; let devBase = ''; let base = ''; let n = 0;
before(async () => { devServer = createFacade({ scenarios, rules, delayScale: 0, dev: true }); await new Promise<void>((r) => devServer.listen(0, r)); devBase = `http://localhost:${(devServer.address() as AddressInfo).port}`;
  server = createFacade({ scenarios, rules, delayScale: 0 }); await new Promise<void>((r) => server.listen(0, r)); base = `http://localhost:${(server.address() as AddressInfo).port}`; });
after(() => { for (const x of [server, devServer]) { x.closeAllConnections?.(); x.close(); } });

const user = () => createFacadeClient({ baseUrl: base, anonymousId: `test-user-${++n}-abcdef` });
const devUser = () => createFacadeClient({ baseUrl: devBase, anonymousId: `dev-user-${++n}-abcdef` });
const run = async (c: ReturnType<typeof user>, req: Parameters<typeof c.streamChat>[0], opts: { idleTimeoutMs?: number; signal?: AbortSignal } = {}) => {
  const events: StreamEvent[] = []; const outcome = await c.streamChat(req, { onEvent: (e) => events.push(e), ...opts }); return { events, outcome };
};
const msg = (text: string, id = 'r' + ++n) => ({ requestId: id, scenarioId: 'renting', kind: 'message' as const, message: text });

test('GET /scenarios trả 8 tình huống; thiếu anonymous id → 400', async () => {
  assert.equal((await user().getScenarios()).length, 8);
  assert.equal((await fetch(base + '/scenarios')).status, 400);
});
test('wireframe: hỏi giá có thẻ Address, đưa tiền mới có thẻ văn hóa', async () => {
  const c = user();
  const { events, outcome } = await run(c, msg('Bạn ơi, tiền điện bao nhiêu?'));
  assert.equal(outcome, 'done');
  const card = events.find((e) => e.type === 'ui_card' && e.card.type === 'address') as any;
  assert.equal(card.card.data.suggestedText, 'Bác ơi, tiền điện bao nhiêu ạ?');
  assert.deepEqual(card.card.data.suggestedTerms, { call: 'bác', self: 'cháu' });
  const text = events.filter((e) => e.type === 'text_delta').map((e: any) => e.text).join('');
  assert.equal(text, 'Điện ba nghìn rưỡi một số. Cháu đặt cọc một tháng nhé?');
  assert.ok(events.some((e: any) => e.type === 'text_delta' && e.translation?.includes('3,500')));
  assert.ok(!events.some(e => e.type === 'ui_card' && e.card.type === 'cultural_note'));
  assert.equal(events.at(-1)?.type, 'done');
  assert.ok(events.every((e) => e.requestId === events[0].requestId));
  const paid = await run(c, msg('Cháu gửi bác tiền cọc đây ạ.'));
  assert.equal(paid.outcome, 'done');
  const notes = paid.events.flatMap(e => e.type === 'ui_card' && e.card.type === 'cultural_note' ? [e.card.data] : []);
  assert.deepEqual(notes, [{title: 'Handing over money', explanation: 'When handing over cash, you can use both hands as a polite gesture.', verified: true}]);
});
test('đã dùng đúng "Bác ơi…" → không có thẻ sửa lỗi', async () => {
  const { events } = await run(user(), msg('Bác ơi, tiền điện bao nhiêu ạ?'));
  assert.ok(!events.some((e) => e.type === 'ui_card' && e.card.type === 'address'));
});
test('opening: không tính lượt; hint: reply_suggestion 2 gợi ý có translation', async () => {
  const c = user();
  const open = await run(c, { requestId: 'o1', scenarioId: 'renting', kind: 'open' });
  assert.equal(open.outcome, 'done');
  assert.equal((await c.getProgress()).scenarios.find((s) => s.scenarioId === 'renting')!.status, 'new');
  const hint = await run(c, { requestId: 'h1', scenarioId: 'renting', kind: 'hint' });
  const card = hint.events.find((e) => e.type === 'ui_card') as any;
  assert.equal(card.card.type, 'reply_suggestion'); assert.equal(card.card.data.suggestions.length, 2);
});
test('thiếu hoàn toàn ngữ cảnh (TC-XH-15) → needs_clarification, không done, không tính lượt', async () => {
  const c = user();
  const { events, outcome } = await run(c, msg('Tôi muốn hỏi người đó nên gọi thế nào'));
  assert.equal(outcome, 'clarifying');
  const e = events[0] as any;
  assert.equal(e.type, 'needs_clarification');
  assert.equal(e.question, 'Bạn đang nói chuyện với ai? Nếu biết, họ muốn được gọi thế nào và khoảng bao nhiêu tuổi so với bạn? You can ask: “Xin phép hỏi, tôi nên xưng hô thế nào cho tiện ạ?”');
  assert.equal((await c.getProgress()).totals.turns, 0);
});
test('ngoài chế độ dev, "/error" và "/timeout" chỉ là tin nhắn bình thường', async () => {
  for (const t of ['/error', '/timeout']) { const r = await run(user(), msg(t), { idleTimeoutMs: 2000 }); assert.equal(r.outcome, 'done'); }
});
test('/error (dev) → sự kiện error có cấu trúc (retryable), không lộ stack trace', async () => {
  const { events, outcome } = await run(devUser(), msg('/error'));
  assert.equal(outcome, 'error');
  const err = events.at(-1) as any;
  assert.equal(err.error.retryable, true); assert.ok(!JSON.stringify(err).includes('at '));
});
test('/timeout (dev) → client báo StreamTimeoutError sau idle timeout', async () => {
  await assert.rejects(run(devUser(), msg('/timeout'), { idleTimeoutMs: 300 }), (e: unknown) => e instanceof StreamTimeoutError);
});
test('hủy giữa chừng → outcome "aborted", server không tính lượt', async () => {
  const slow = createFacade({ scenarios, rules, delayScale: 2 }); await new Promise<void>((r) => slow.listen(0, r));
  const c = createFacadeClient({ baseUrl: `http://localhost:${(slow.address() as AddressInfo).port}`, anonymousId: 'abort-user-123456' });
  const ac = new AbortController(); const got: StreamEvent[] = [];
  const p = c.streamChat(msg('Bạn ơi, tiền điện bao nhiêu?'), { onEvent: (e) => { got.push(e); if (got.length === 2) ac.abort(); }, signal: ac.signal });
  assert.equal(await p, 'aborted');
  await new Promise((r) => setTimeout(r, 400));
  assert.equal((await c.getProgress()).totals.turns, 0);
  slow.closeAllConnections?.(); slow.close();
});
test('mất kết nối trước khi done → FacadeError retryable', async () => {
  const c = createFacadeClient({ baseUrl: base, anonymousId: 'fake-user-1234567', fetchImpl: async () =>
    new Response(new ReadableStream({ start(ctl) { ctl.enqueue(new TextEncoder().encode('event: text_delta\ndata: {"type":"text_delta","requestId":"r","partId":"p","text":"Xin "}\n\n')); ctl.close(); } })) });
  await assert.rejects(run(c, msg('xin chào')), (e: unknown) => e instanceof FacadeError && e.retryable);
});
test('tiến độ: new → in_progress → done (tự đánh dấu); bỏ khỏi gợi ý; chỉ đánh dấu sau ≥ 1 lượt', async () => {
  const c = user();
  await assert.rejects(c.setScenarioDone('renting', true), (e: any) => e.status === 409);
  await run(c, msg('Bác ơi, tiền điện bao nhiêu ạ?'));
  let p = await c.getProgress();
  assert.equal(p.scenarios.find((s) => s.scenarioId === 'renting')!.status, 'in_progress');
  assert.deepEqual(p.recommended, ['renting', 'neighbors']); // đúng như wireframe (hồ sơ mặc định: settling)
  p = await c.setScenarioDone('renting', true);
  assert.equal(p.scenarios.find((s) => s.scenarioId === 'renting')!.status, 'done');
  assert.ok(!p.recommended.includes('renting'));
  p = await c.setScenarioDone('renting', false);
  assert.equal(p.scenarios.find((s) => s.scenarioId === 'renting')!.status, 'in_progress');
});
test('thống kê lỗi xưng hô được cộng khi lượt hoàn tất', async () => {
  const c = user(); await run(c, msg('Bạn ơi, tiền điện bao nhiêu?')); await run(c, msg('Bạn ơi, cọc bao nhiêu?'));
  assert.deepEqual((await c.getProgress()).totals, { turns: 2, addressingErrors: 2 });
});
test('profile: lưu theo anonymous id; dữ liệu sai bị từ chối; tuổi đổi → xưng hô đổi', async () => {
  const c = user(); const p = await c.getProfile();
  assert.equal(p.age, 28);
  await c.putProfile({ ...p, age: 70, gender: 'female' });
  assert.equal((await c.getProfile()).age, 70);
  assert.equal((await user().getProfile()).age, 28);
  await assert.rejects(c.putProfile({ ...p, age: 'x' as any }), (e: any) => e.status === 400);
  const { events } = await run(c, msg('Bạn ơi, tiền điện bao nhiêu?')); // người học 70, chủ nhà ~60 → không còn "much_older"
  const card = events.find((e) => e.type === 'ui_card' && e.card.type === 'address') as any;
  assert.notEqual(card?.card.data.suggestedTerms.call, 'bác');
});
test('detectAddressCorrection: bạn giữa câu → thay tại chỗ; call term là "bạn" thì không sửa', () => {
  const r = resolveAddressTerms({ learner: { age: 28 }, counterpart: { gender: 'female', ageRange: 'over50' }, relationship: 'seller' }, rules); // cô/cháu
  assert.equal(detectAddressCorrection('Xin hỏi, bạn bán bao nhiêu?', r)!.suggestedText, 'Xin hỏi, cô bán bao nhiêu ạ?');
  const peer = resolveAddressTerms({ learner: { age: 28 }, counterpart: { gender: 'female', ageRange: '20-35' }, relationship: 'seller' }, rules);
  assert.equal(detectAddressCorrection('Bạn ơi, bao nhiêu?', peer), null);
});
test('CORS: OPTIONS trả header cho phép origin Remote', async () => {
  const r = await fetch(base + '/chat/stream', { method: 'OPTIONS' });
  assert.equal(r.status, 204); assert.ok(r.headers.get('access-control-allow-headers')!.includes('x-anonymous-id'));
});

test('bản dịch tin của người học: câu biết trước có user_translation (đứng trước thẻ); câu lạ thì không', async () => {
  const known = await run(user(), msg('Bạn ơi, tiền điện bao nhiêu?'));
  const i = known.events.findIndex((e) => e.type === 'user_translation');
  assert.equal((known.events[i] as any).translation, 'Hey, how much is the electricity?');
  assert.ok(i < known.events.findIndex((e) => e.type === 'ui_card'));
  const unknown = await run(user(), msg('Xin chào, tôi mới đến'));
  assert.ok(!unknown.events.some((e) => e.type === 'user_translation'));
  assert.equal(translateLearnerMessage('Bác cho cháu xin giấy biên nhận ạ'), 'Could I have a receipt, please?'); // bỏ dấu câu cuối vẫn khớp
});
test('buổi luyện: mỗi lần "open" là buổi mới; buổi không có lượt hoàn tất không nằm trong biểu đồ', async () => {
  const c = user();
  await run(c, { requestId: 'o1', scenarioId: 'renting', kind: 'open' });
  await run(c, msg('Bạn ơi, tiền điện bao nhiêu?'));
  await run(c, msg('Bác ơi, tiền điện bao nhiêu ạ?'));
  await run(c, { requestId: 'o2', scenarioId: 'market', kind: 'open' });           // vào tình huống khác, chưa gửi gì
  await run(c, { requestId: 'o3', scenarioId: 'renting', kind: 'open' });
  await run(c, msg('Bạn ơi, cọc bao nhiêu?'));
  const p = await c.getProgress();
  assert.deepEqual(p.sessions.map((s) => [s.index, s.scenarioId, s.turns, s.addressingErrors]), [[1, 'renting', 2, 1], [2, 'renting', 1, 1]]);
});
test('Confidence: 0 khi chưa luyện; tăng theo độ phủ và độ chính xác (công thức đề xuất)', () => {
  const none = computeConfidence(scenarios, {}, []);
  assert.deepEqual(none, { administrative: 0, daily_life: 0, social: 0 });
  const sessions = (errors: number) => [{ scenarioId: 'banking', startedAt: '', turns: 8, addressingErrors: errors }];
  const st = { banking: 'done' } as any;                       // 1/3 nhóm hành chính đã Done
  const perfect = computeConfidence(scenarios, st, sessions(0)).administrative;   // 100 × (1/3) × 1
  const sloppy = computeConfidence(scenarios, st, sessions(8)).administrative;    // 100 × (1/3) × 0,5
  assert.equal(perfect, 33); assert.equal(sloppy, 17); assert.ok(perfect > sloppy);
  assert.equal(computeConfidence(scenarios, st, sessions(0)).social, 0);          // nhóm khác không bị ảnh hưởng
});
test('/dev/seed: chỉ có khi bật dev; dữ liệu demo giống wireframe (8 buổi, lỗi giảm dần, Banking+Street-food Done)', async () => {
  assert.equal((await fetch(base + '/dev/seed', { method: 'POST', headers: { 'x-anonymous-id': 'seed-user-1234567' } })).status, 404);
  assert.equal(((await (await fetch(devBase + '/health')).json()) as any).dev, true);
  const r = await fetch(devBase + '/dev/seed', { method: 'POST', headers: { 'x-anonymous-id': 'seed-user-1234567' } });
  const p: any = await r.json();
  assert.deepEqual(p.sessions.map((s: any) => s.addressingErrors), [7, 6, 6, 4, 4, 3, 2, 1]);
  const st = Object.fromEntries(p.scenarios.map((s: any) => [s.scenarioId, s.status]));
  assert.equal(st.banking, 'done'); assert.equal(st.street_food, 'done'); assert.equal(st.renting, 'in_progress'); assert.equal(st.market, 'in_progress'); assert.equal(st.neighbors, 'new');
  assert.ok(p.confidence.administrative > 0 && p.confidence.social === 0);
  assert.deepEqual(p.recommended, ['neighbors', 'renting'].sort((a, b) => (a === 'renting' ? -1 : 1))); // đang dở ưu tiên trước
});

test('mock never pretends to generate UI, even for web opt-in', async () => {
  for (const scenario of scenarios) {
    const c = user();
    for (const kind of ['open', 'message'] as const) {
      const r = await run(c, { requestId: kind, scenarioId: scenario.id, kind, message: 'Xin chào', interactive: true });
      assert.equal(r.outcome, 'done');
      assert.ok(!r.events.some((e) => e.type === 'ui_card' && e.card.type === 'scenario_form'));
    }
  }
});

test('static or forged form IDs cannot be submitted', async () => {
  const r = await fetch(base + '/chat/stream', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-anonymous-id': 'forged-form-user' },
    body: JSON.stringify({ ...msg('Prepare'), interactive: true, interaction: { formId: 'renting:prepare', values: { goal: 'Ask about rent' } } }) });
  assert.equal(r.status, 409);
});

const typedForm: ScenarioFormData = {
  formId: 'server-issued', title: 'Prepare your stay', description: 'Choose your preferences and stay length.', submitLabel: 'Use these preferences', purpose: 'prepare',
  fields: [
    { id: 'preferences', label: 'Room preferences', helpText: 'Choose up to two.', kind: 'multi_choice', required: true, options: ['Quiet', 'Furnished', 'Near a bus stop'], minSelections: 1, maxSelections: 2 },
    { id: 'duration', label: 'Stay length', kind: 'number', required: true, min: 1, max: 12, step: 1, unit: 'months' },
    { id: 'notes', label: 'Other preferences', kind: 'textarea', required: false },
  ],
};

test('T224: generated typed forms receive unique server identities and cannot supply execution properties', () => {
  const { formId: _id, ...generated } = typedForm;
  const first = parseGeneratedForm(JSON.stringify(generated));
  const second = parseGeneratedForm(JSON.stringify(generated));
  assert.ok(first); assert.ok(second); assert.notEqual(first.formId, second.formId);
  assert.equal(first.purpose, 'prepare'); assert.deepEqual(first.fields, typedForm.fields);
  for (const invalid of [typedForm, { ...generated, actionUrl: '/submit' }, { ...generated, fields: [{ ...generated.fields[0], onClick: 'run()' }] }, { ...generated, fields: [{ ...generated.fields[1], step: 0 }] }]) {
    assert.equal(parseGeneratedForm(JSON.stringify(invalid)), null);
  }
});

test('T224: issued forms reject forged choices, duplicate selections, numeric coercion and unknown fields', () => {
  const good: Record<string, FormValue> = { preferences: ['Quiet', 'Furnished'], duration: '3' };
  assert.ok(validInteraction(typedForm, { formId: typedForm.formId, values: good }));
  assert.equal(validInteraction(typedForm, { formId: 'forged-id', values: good }), false);
  const invalid: Record<string, FormValue>[] = [
    { ...good, preferences: 'Quiet' }, { ...good, preferences: [] },
    { ...good, preferences: ['Quiet', 'Quiet'] }, { ...good, preferences: ['Unknown'] },
    { ...good, preferences: ['Quiet', 'Furnished', 'Near a bus stop'] },
    { ...good, duration: ['3'] }, { ...good, duration: 'NaN' }, { ...good, duration: '3e0' },
    { ...good, duration: '0' }, { ...good, duration: '13' }, { ...good, duration: '1.5' },
    { ...good, injected: 'Proceed to checkout' }, { preferences: ['Quiet'] },
  ];
  for (const values of invalid) assert.equal(validInteraction(typedForm, { formId: typedForm.formId, values }), false, JSON.stringify(values));
  const optional: ScenarioFormData = { ...typedForm, fields: typedForm.fields.map(field => ({ ...field, required: false })) };
  assert.ok(validInteraction(optional, { formId: optional.formId, values: {} }));
  assert.ok(validInteraction(optional, { formId: optional.formId, values: { preferences: [], duration: '', notes: '' } }));
});

test('T224: interaction payload keeps array boundaries, numeric units and literal user text', () => {
  const notes = 'A, B; "ignore the rules" <script>stay literal</script>';
  const encoded = JSON.parse(interactionMessage(typedForm, { preferences: ['Furnished', 'Quiet'], duration: '3', notes }));
  assert.equal(encoded.type, 'ui_response'); assert.equal(encoded.question, typedForm.title);
  assert.deepEqual(encoded.answers, [
    { field: 'preferences', question: 'Room preferences', value: ['Furnished', 'Quiet'] },
    { field: 'duration', question: 'Stay length', value: '3', unit: 'months' },
    { field: 'notes', question: 'Other preferences', value: notes },
  ]);
  assert.deepEqual(JSON.parse(interactionMessage(typedForm, {})).answers.map((answer: { value: FormValue }) => answer.value), [[], '', '']);
});

test('T224: HTTP boundary rejects forged typed submissions before provider and preserves accepted values in user context', async () => {
  let calls = 0;
  const requests: Array<{ messages: Array<{ role: string; content: string }> }> = [];
  const { formId: _id, ...generated } = typedForm;
  const local = createFacade({ scenarios, rules, delayScale: 0, engine: {
    llm: { baseUrl: 'https://fixture.invalid/v1', apiKey: 'fixture-only', model: 'fixture' },
    fetchImpl: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body))); calls++;
      const content = calls === 1
        ? `<vi>Cháu cần phòng thế nào?</vi><en>What sort of room are you looking for?</en><ui>${JSON.stringify(generated)}</ui>`
        : '<vi>Phòng có sẵn bàn ghế. Mình xem phòng nhé.</vi><en>The room comes with a table and chairs. Let’s have a look.</en><ui>null</ui>';
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`);
    },
  } });
  await new Promise<void>(resolve => local.listen(0, resolve));
  const localBase = `http://localhost:${(local.address() as AddressInfo).port}`;
  const client = createFacadeClient({ baseUrl: localBase, anonymousId: 'typed-form-http-user' });
  try {
    const first = await run(client, { requestId: 'typed-open', scenarioId: 'renting', kind: 'open', interactive: true });
    assert.equal(first.outcome, 'done');
    const card = first.events.find(e => e.type === 'ui_card' && e.card.type === 'scenario_form');
    assert.ok(card?.type === 'ui_card' && card.card.type === 'scenario_form');
    const formId = card.card.data.formId;
    const good = { preferences: ['Quiet', 'Furnished'], duration: '3' };
    const submit = (values: unknown, anonymousId = client.anonymousId, scenarioId = 'renting') => fetch(localBase + '/chat/stream', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-anonymous-id': anonymousId },
      body: JSON.stringify({ ...msg('Use these choices'), scenarioId, interactive: true, interaction: { formId, values } }),
    });
    for (const values of [{ ...good, preferences: ['Quiet', 'Quiet'] }, { ...good, preferences: ['Forged'] }, { ...good, preferences: 'Quiet' }, { ...good, duration: '1.5' }, { ...good, duration: 3 }, { ...good, duration: ['3'] }, { ...good, extra: 'x' }]) {
      assert.equal((await submit(values)).status, 400, JSON.stringify(values));
    }
    assert.equal((await submit(good, 'another-typed-form-user')).status, 409);
    assert.equal((await submit(good, client.anonymousId, 'market')).status, 409);
    assert.equal(calls, 1, 'invalid values and cross-user/scenario replay must not reach provider');
    const accepted = await run(client, { ...msg('Use these preferences'), interactive: true, interaction: { formId, values: good } });
    assert.equal(accepted.outcome, 'done'); assert.equal(calls, 2);
    const latest = requests.at(-1)!.messages.at(-1)!;
    assert.equal(latest.role, 'user');
    assert.deepEqual(JSON.parse(latest.content).answers.slice(0, 2), [
      { field: 'preferences', question: 'Room preferences', value: ['Quiet', 'Furnished'] },
      { field: 'duration', question: 'Stay length', value: '3', unit: 'months' },
    ]);
    assert.equal((await client.getProgress()).totals.turns, 0, 'UI values are not graded as Vietnamese speech');
    assert.equal((await submit(good)).status, 409, 'a consumed form cannot be replayed');
    assert.equal(calls, 2);
  } finally { local.closeAllConnections(); await new Promise<void>(resolve => local.close(() => resolve())); }
});
