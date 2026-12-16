import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type http from 'node:http';
import type { FormValue, Scenario, ScenarioFormData, StreamEvent } from '@app/shared-types';
import { createFacadeClient, StreamTimeoutError, FacadeError } from '@app/facade-client';
import { createFacade } from '../src/server.ts';
import { SqliteStore } from '../src/sqlite-store.ts';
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

test('T241: hoạt động học theo ngày, mục tiêu và lượt luyện được lưu riêng theo người học', async () => {
  const learner = user();
  const otherLearner = user();
  const date = '2026-12-15';
  const before = await learner.getPassport(date);
  assert.equal(before.activity.todaySeconds, 0);
  await learner.setGoal(5, date);
  for (let seconds = 15; seconds <= 300; seconds += 15) {
    await learner.recordLearningActivity('study-session-241', date, seconds);
  }
  const passport = await learner.getPassport(date);
  assert.equal(passport.activity.todaySeconds, 300);
  assert.equal(passport.activity.goalMet, true);
  assert.equal(passport.activity.streak, 1);
  assert.equal((await otherLearner.getPassport(date)).activity.todaySeconds, 0);

  await learner.recordPracticeAttempt('tones', false);
  await learner.recordPracticeAttempt('assembly', true);
  const stats = await learner.getPracticeStats();
  assert.equal(stats.total, 2);
  assert.equal(stats.correct, 1);
  assert.equal(stats.recent.length, 2);
  assert.equal(stats.reviewCards.filter(card => card.due).length, 3, 'new cards are due immediately');
  assert.equal((await otherLearner.getPracticeStats()).total, 0);

  await learner.recordPracticeAttempt('review', false, 'elder-greeting');
  let review = (await learner.getPracticeStats()).reviewCards.find(card => card.cardId === 'elder-greeting')!;
  assert.equal(review.due, true);
  assert.equal(review.intervalDays, 0);
  for (const days of [1, 3, 7, 14, 14]) {
    await learner.recordPracticeAttempt('review', true, 'elder-greeting');
    review = (await learner.getPracticeStats()).reviewCards.find(card => card.cardId === 'elder-greeting')!;
    assert.equal(review.intervalDays, days);
    assert.equal(review.due, false);
  }
  assert.equal((await otherLearner.getPracticeStats()).reviewCards.find(card => card.cardId === 'elder-greeting')?.due, true,
    'review schedule is isolated by learner');
  const invalidReview = await fetch(base + '/learning/practice', { method: 'POST', headers: {
    'Content-Type': 'application/json', 'x-anonymous-id': 'test-user-invalid-abcdef',
  }, body: JSON.stringify({ toolId: 'review', correct: true, reviewCardId: 'unlisted-card' }) });
  assert.equal(invalidReview.status, 400);

  const lessons = await learner.getLessons();
  assert.deepEqual(lessons.map(item => item.status), ['ready', 'locked', 'locked', 'locked', 'locked', 'locked']);
  assert.equal(lessons[2].title, 'Hỏi giá ở chợ');
  await learner.getLesson('greeting-elder');
  await learner.answerLesson('greeting-elder', 0, 1);
  await learner.answerLesson('greeting-elder', 1, 0);
  await learner.answerLesson('greeting-peer', 0, 0);
  await learner.answerLesson('greeting-peer', 1, 1);
  assert.equal((await learner.getLessons())[2].status, 'ready', 'Chợ quê opens when Làng sớm is complete');
  const stamps = (await learner.getPassport(date)).stamps;
  assert.equal(stamps.length, 2);
  assert.equal(stamps.reduce((total, stamp) => total + stamp.xp, 0), 40);
  await learner.answerLesson('greeting-elder', 0, 1);
  assert.equal((await learner.getPassport(date)).stamps.reduce((total, stamp) => total + stamp.xp, 0), 40, 'replaying an answer cannot duplicate XP');
});

test('T243: lịch ôn thẻ tồn tại sau khi khởi động lại SQLite', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'facade-review-'));
  const database = join(dir, 'review.db');
  const learnerId = 'review-owner-123456';
  let running: http.Server | undefined;
  let store: SqliteStore | undefined;
  let endpoint = '';
  const stop = async () => {
    if (running) {
      const current = running; running = undefined;
      current.closeAllConnections();
      await new Promise<void>((resolve, reject) => current.close(error => error ? reject(error) : resolve()));
    }
    store = undefined; // createFacade closes its store with the HTTP server
  };
  const start = async () => {
    store = new SqliteStore(database);
    running = createFacade({ scenarios, rules, delayScale: 0, store, guestStore: store });
    await new Promise<void>(resolve => running!.listen(0, resolve));
    endpoint = 'http://localhost:' + (running.address() as AddressInfo).port;
  };
  t.after(async () => { await stop(); rmSync(dir, { recursive: true, force: true }); });
  await start();
  await createFacadeClient({ baseUrl: endpoint, anonymousId: learnerId }).recordPracticeAttempt('review', true, 'elder-greeting');
  await stop();
  await start();
  const stats = await createFacadeClient({ baseUrl: endpoint, anonymousId: learnerId }).getPracticeStats();
  const card = stats.reviewCards.find(item => item.cardId === 'elder-greeting')!;
  assert.equal(card.intervalDays, 1);
  assert.equal(card.repetitions, 1);
  assert.equal(card.due, false);
  assert.equal(stats.recent[0].reviewCardId, 'elder-greeting');
});

test('T237: account identity, guest import, isolation, persistence and Google link', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'facade-accounts-'));
  const database = join(dir, 'accounts.db');
  const webOrigin = 'http://localhost:3000';
  const google = { clientId: 'test-client', clientSecret: 'fixture-only', redirectUri: 'http://localhost:4000/auth/google/callback' };
  let running: http.Server | undefined;
  let endpoint = '';
  const adminIds: string[] = [];
  const close = async () => {
    if (!running) return;
    const current = running; running = undefined;
    current.closeAllConnections();
    await new Promise<void>((resolve, reject) => current.close(error => error ? reject(error) : resolve()));
  };
  t.after(async () => { await close(); rmSync(dir, { recursive: true, force: true }); });
  const start = async () => {
    const store = new SqliteStore(database);
    running = createFacade({ scenarios, rules, delayScale: 0, store, guestStore: store, adminIds, accounts: { database, webOrigin, google } });
    await new Promise<void>(resolve => running!.listen(0, resolve));
    endpoint = 'http://localhost:' + (running.address() as AddressInfo).port;
  };
  const realFetch = globalThis.fetch;
  const request = (path: string, body?: unknown, cookies = '', anon = 'guest-account-1234', origin = webOrigin, method = body === undefined ? 'GET' : 'POST') =>
    realFetch(endpoint + path, {
      method, redirect: 'manual',
      headers: { origin, cookie: cookies, 'x-anonymous-id': anon, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const credentials = { username: 'Learner_1', password: 'example password 237!' };
  const cookieFrom = (response: Response, name = 'vn_session') =>
    response.headers.getSetCookie().find(value => value.startsWith(name + '='))!.split(';')[0];
  await start();
  const guestTurn = await request('/chat/stream', msg('Bác ơi, tiền điện bao nhiêu ạ?'));
  assert.equal(guestTurn.status, 200);
  await guestTurn.text();
  const register = await request('/auth/register', credentials);
  assert.equal(register.status, 200);
  assert.match(register.headers.get('set-cookie')!, /HttpOnly; SameSite=Lax/);
  const signedIn = cookieFrom(register);
  const { account } = await register.json();
  assert.equal(account.username, 'learner_1');
  const staleTab = await realFetch(endpoint + '/progress', {
    headers: { origin: webOrigin, cookie: signedIn, 'x-anonymous-id': 'guest-account-1234', 'x-account-context': 'guest' },
  });
  assert.equal(staleTab.status, 409);
  assert.equal((await request('/learning/practice', { toolId: 'review', correct: true, reviewCardId: 'peer-greeting' })).status, 201);
  assert.equal((await request('/auth/register', { ...credentials, username: 'LEARNER_1' })).status, 409);
  assert.equal((await request('/auth/login', { ...credentials, password: 'wrong' })).status, 401);
  assert.equal((await request('/auth/import-guest', {}, signedIn, undefined, 'https://other.invalid')).status, 403);
  assert.equal((await request('/auth/import-guest', {}, signedIn)).status, 200);
  assert.equal((await request('/auth/import-guest', {}, signedIn)).status, 409);
  const importedReviews = await (await request('/learning/practice', undefined, signedIn, 'different-device-456')).json();
  assert.equal(importedReviews.reviewCards.find((card: { cardId: string }) => card.cardId === 'peer-greeting').intervalDays, 1);
  assert.equal((await request('/progress', undefined, signedIn, 'different-device-456')).headers.get('cache-control'), 'private, no-store');
  const progress = await (await request('/progress', undefined, signedIn, 'different-device-456')).json();
  assert.ok(progress.totals.turns > 0);
  assert.equal((await (await request('/progress', undefined, '', 'stranger-98765')).json()).totals.turns, 0);
  assert.equal((await request('/profile', undefined, '', 'account:' + account.id)).status, 400);
  assert.equal((await request('/auth/history')).status, 401);
  const history = await (await request('/auth/history', undefined, signedIn)).json();
  assert.match(history.entries[0].input, /tiền điện/);

  assert.equal((await request('/feedback')).status, 401);
  assert.equal((await request('/admin/feedback', undefined, signedIn)).status, 403);
  const feedback = await request('/feedback', { title: 'Bài Chào hỏi', message: 'Thêm ví dụ.' }, signedIn);
  assert.equal(feedback.status, 201);
  const ticket = await feedback.json();
  const other = await request('/auth/register', { ...credentials, username: 'Learner_2' });
  const otherCookie = cookieFrom(other);
  assert.deepEqual(await (await request('/feedback', undefined, otherCookie)).json(), []);
  assert.equal((await request('/social/friends')).status, 401);
  assert.equal((await (await request('/social/find?username=learner_2', undefined, signedIn)).json()).username, 'learner_2');
  assert.equal((await request('/social/invite', { username: 'learner_2' }, signedIn)).status, 200);
  assert.equal((await request('/social/invite', { username: 'learner_2' }, signedIn)).status, 200);
  const otherLinks = await (await request('/social/friends', undefined, otherCookie)).json();
  assert.equal(otherLinks.length, 1);
  assert.equal(otherLinks[0].relationship, 'incoming');
  const linkId = otherLinks[0].id;
  const acceptPath = '/social/friends/' + linkId + '/accept';
  const threadPath = '/social/threads/' + linkId;
  assert.equal((await request(acceptPath, {}, signedIn)).status, 404);
  assert.equal((await request(threadPath, undefined, signedIn)).status, 404);
  assert.equal((await request(acceptPath, {}, otherCookie)).status, 200);
  const note = { text: 'Chào bạn!', nonce: 'f0e1d2c3-a456-479a-8123-a1b2c3d4e5f6' };
  assert.equal((await request(threadPath, note, signedIn)).status, 200);
  assert.equal((await request(threadPath, note, signedIn)).status, 200);
  const messages = await (await request(threadPath, undefined, otherCookie)).json();
  assert.equal(messages.length, 1);
  assert.equal(messages[0].text, note.text);
  assert.equal(messages[0].mine, false);
  const callPath = '/social/calls/' + linkId;
  const offer = { action: 'dial', sdp: 'v=0\r\nfixture' };
  assert.equal((await request(callPath, offer)).status, 401);
  const dialing = await request(callPath, offer, signedIn);
  assert.equal(dialing.status, 200);
  const { call } = await dialing.json();
  assert.equal((await request(callPath, offer, otherCookie)).status, 409);
  const answer = { action: 'answer', callId: call.id, sdp: 'v=0\r\nfixture-answer' };
  assert.equal((await request(callPath, answer, signedIn)).status, 409);
  assert.equal((await request(callPath, answer, otherCookie)).status, 200);
  assert.equal((await (await request(callPath, undefined, signedIn)).json()).call.answer, answer.sdp);
  assert.equal((await request(callPath, { action: 'end', callId: call.id }, otherCookie)).status, 200);
  assert.equal((await (await request(callPath, undefined, signedIn)).json()).call, null);
  adminIds.push(account.id);
  const change = { status: 'resolved' };
  const ticketPath = '/admin/feedback/' + ticket.id;
  assert.equal((await request(ticketPath, change, otherCookie, undefined, webOrigin, 'PUT')).status, 403);
  assert.equal((await request(ticketPath, change, signedIn, undefined, 'https://other.invalid', 'PUT')).status, 403);
  assert.equal((await request(ticketPath, change, signedIn, undefined, webOrigin, 'PUT')).status, 200);
  assert.equal((await request(ticketPath, change, signedIn, undefined, webOrigin, 'PUT')).status, 200);
  const queue = await (await request('/admin/feedback', undefined, signedIn)).json();
  assert.equal(queue.items[0].status, 'resolved');
  assert.equal(queue.audit.length, 1);

  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const startLink = await request('/auth/google/start', { link: true }, signedIn);
  assert.equal(startLink.status, 200);
  const { url } = await startLink.json();
  let params = new URL(url).searchParams;
  const flowCookie = cookieFrom(startLink, 'vn_google_flow');
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      const form = init?.body as URLSearchParams;
      assert.equal(createHash('sha256').update(form.get('code_verifier')!).digest('base64url'), params.get('code_challenge'));
      const jwt = encode({ alg: 'RS256', kid: 'fixture' }) + '.' + encode({
        iss: 'https://accounts.google.com', aud: google.clientId, sub: 'google-subject-237',
        exp: Math.floor(Date.now() / 1000) + 60, nonce: params.get('nonce'),
      });
      return Response.json({ id_token: jwt + '.' + sign('RSA-SHA256', Buffer.from(jwt), privateKey).toString('base64url') });
    }
    assert.equal(url, 'https://www.googleapis.com/oauth2/v3/certs');
    return Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'fixture' }] });
  });
  const callback = '/auth/google/callback?code=fixture&state=' + params.get('state');
  assert.equal((await request(callback, undefined, signedIn + '; ' + flowCookie)).headers.get('location'), webOrigin + '/account?google=ok');
  assert.equal((await request(callback, undefined, signedIn + '; ' + flowCookie)).headers.get('location'), webOrigin + '/account?google=failed');
  assert.equal((await (await request('/auth/session', undefined, signedIn)).json()).account.googleLinked, true);
  assert.equal((await request('/auth/logout', {}, signedIn)).status, 200);
  assert.equal((await request('/profile', undefined, signedIn)).status, 401);
  await close();
  await start();
  const login = await request('/auth/login', credentials);
  assert.equal(login.status, 200);
  assert.deepEqual(await login.json(), { account: { ...account, googleLinked: true } });
  assert.equal((await (await request('/admin/feedback', undefined, cookieFrom(login))).json()).items[0].status, 'resolved');
  assert.deepEqual(await (await request('/progress', undefined, cookieFrom(login))).json(), progress);
  const startGoogle = await request('/auth/google/start', {});
  params = new URL((await startGoogle.json()).url).searchParams;
  const googleLogin = await request('/auth/google/callback?code=fixture&state=' + params.get('state'),
    undefined, cookieFrom(startGoogle, 'vn_google_flow'));
  assert.equal(googleLogin.headers.get('location'), webOrigin + '/account?google=ok');
  const googleSession = cookieFrom(googleLogin);
  assert.deepEqual((await (await request('/auth/session', undefined, googleSession)).json()).account, { ...account, googleLinked: true });
  assert.deepEqual(await (await request('/progress', undefined, googleSession, 'google-device-98765')).json(), progress);
  assert.deepEqual(await (await request('/auth/history', undefined, googleSession)).json(), history);
});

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
