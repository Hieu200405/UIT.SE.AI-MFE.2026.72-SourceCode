import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { formatSseEvent, validateChatRequest, validateProfile } from '@app/shared-types';
import type { PracticeToolId, Scenario, ScenarioFormData, StreamEvent } from '@app/shared-types';
import type { AddressRule } from '../../rules-xung-ho/src/index.ts';
import { runTurn } from './engine.ts';
import { interactionMessage, validInteraction } from './interactive.ts';
import type { EngineOptions } from './engine.ts';
import { Store, buildSnapshot, pushHistory, recordTurn, seedDemo, startSession } from './store.ts';
import { Accounts } from './accounts.ts';
import { Social } from './social.ts';
import { findLesson, lessonSummaries } from './lessons.ts';
import { isLocalDay, learningActivitySnapshot } from './learning-activity.ts';
import type { AccountsOptions } from './accounts.ts';
import type { SqliteStore } from './sqlite-store.ts';

const json = (res: http.ServerResponse, cors: Record<string, string>, code: number, body: unknown) => {
  res.writeHead(code, { 'Content-Type': 'application/json', ...cors }); res.end(JSON.stringify(body));
};
const REVIEW_CARD_IDS: ReviewCardId[] = ['elder-greeting', 'aunt-greeting', 'peer-greeting'];
const REVIEW_INTERVALS = [1, 3, 7, 14];
const readJson = (req: http.IncomingMessage): Promise<unknown> => new Promise((resolve, reject) => {
  const chunks: Buffer[] = [];
  let bytes = 0;
  req.on('data', (chunk: Buffer) => {
    bytes += chunk.length;
    if (bytes > 10_000) {
      reject(new Error('too large'));
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', () => {
    try { resolve(bytes ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
    catch { reject(new Error('bad json')); }
  });
  req.on('error', reject);
});

export interface FacadeOptions {
  scenarios: Scenario[]; rules: AddressRule[]; delayScale?: number; dev?: boolean;
  store?: Store;                 // mặc định: bộ nhớ; production: SqliteStore
  engine?: EngineOptions;        // có `llm` → chế độ LLM thật
  corsOrigin?: string;           // mặc định '*' (dev); production: origin của Host
  accounts?: AccountsOptions;
  guestStore?: SqliteStore;
  adminIds?: readonly string[];
}

/** Facade: điểm truy cập duy nhất tới LLM + rule engine + store (Constitution #4). Không lộ stack trace, khóa hay chi tiết nhà cung cấp. */
export function createFacade(opts: FacadeOptions): http.Server {
  const store = opts.store ?? new Store();
  const accounts = opts.accounts ? new Accounts(opts.accounts) : null;
  const social = opts.accounts ? new Social(opts.accounts.database) : null;
  const scale = opts.delayScale ?? 1;
  const mode = opts.engine?.llm ? 'llm' : 'mock';
  const activeTurns = new Map<string, AbortController>();
  const guestCors = {
    'Access-Control-Allow-Origin': opts.corsOrigin ?? '*',
    'Access-Control-Allow-Headers': 'content-type, x-anonymous-id, x-account-context',
    'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
    Vary: 'Origin',
  };
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms * scale));
  const server = http.createServer(async (req, res) => {
    const CORS = accounts && req.headers.origin === accounts.webOrigin
      ? { ...guestCors, 'Access-Control-Allow-Origin': accounts.webOrigin, 'Access-Control-Allow-Credentials': 'true' }
      : guestCors;
    const reply = (_res: http.ServerResponse, code: number, body: unknown) => json(res, CORS, code, body);
    try {
      if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
      const url = new URL(req.url ?? '/', 'http://x');
      const guestId = String(req.headers['x-anonymous-id'] ?? '');
      const validGuest = /^[\w-]{8,64}$/.test(guestId);
      if (url.pathname === '/health') return reply(res, 200, { ok: true, dev: !!opts.dev, mode, ...(accounts ? { accounts: true } : {}) });
      const account = accounts?.session(req);
      const accountContext = req.headers['x-account-context'];
      if (accountContext !== undefined && accountContext !== (account?.id ?? 'guest')) {
        res.setHeader('Cache-Control', 'no-store');
        return reply(res, 409, { error: 'account_changed' });
      }
      if (accounts && url.pathname.startsWith('/auth/')) {
        return await accounts.route(req, res, url, (code, body) => reply(res, code, body), () => readJson(req),
          accountId => validGuest && !!opts.guestStore?.importGuest(guestId, 'account:' + accountId),
          (accountId, cursor) => {
            const archive = store.get('account:' + accountId).archive ?? [];
            const end = Math.min(archive.length, cursor);
            const start = Math.max(0, end - 30);
            return { entries: archive.slice(start, end).reverse(), next: start || null };
          });
      }
      if (accounts?.hasSessionCookie(req)) {
        res.setHeader('Cache-Control', 'private, no-store');
        if (!account) return reply(res, 401, { error: 'invalid_session' });
        if (req.method !== 'GET' && req.headers.origin !== accounts.webOrigin) return reply(res, 403, { error: 'invalid_origin' });
      }
      if (!account && !validGuest) return reply(res, 400, { error: 'missing_or_invalid_anonymous_id' });
      const id = account ? 'account:' + account.id : guestId;
      const user = store.get(id);

      if (url.pathname.startsWith('/social/')) {
        res.setHeader('Cache-Control', 'private, no-store');
        if (!account || !social) return reply(res, 401, { error: 'sign_in_required' });
        if (req.method === 'GET' && url.pathname === '/social/friends') return reply(res, 200, social.links(account.id));
        if (req.method === 'GET' && url.pathname === '/social/find') {
          const name = url.searchParams.get('username')?.trim() ?? '';
          if (!/^[A-Za-z0-9_]{3,32}$/.test(name)) return reply(res, 400, { error: 'invalid_username' });
          return reply(res, 200, { username: social.find(account.id, name)?.username ?? null });
        }
        const callPath = url.pathname.match(/^\/social\/calls\/([a-f0-9-]{36})$/);
        if (callPath) {
          const linkId = callPath[1];
          if (req.method === 'GET') {
            const call = social.call(account.id, linkId);
            return call === undefined ? reply(res, 404, { error: 'not_found' }) : reply(res, 200, { call });
          }
          if (req.method !== 'POST') return reply(res, 405, { error: 'unsupported_method' });
          let body: unknown;
          try { body = await readJson(req); } catch { return reply(res, 400, { error: 'invalid_call' }); }
          if (!body || typeof body !== 'object' || !('action' in body)) return reply(res, 400, { error: 'invalid_call' });
          if (body.action === 'dial' && 'sdp' in body && typeof body.sdp === 'string' &&
            body.sdp.startsWith('v=0') && body.sdp.length <= 8_000) {
            const call = social.dial(account.id, linkId, body.sdp);
            if (call === undefined) return reply(res, 404, { error: 'not_found' });
            return call === null ? reply(res, 409, { error: 'call_in_progress' }) : reply(res, 200, { call });
          }
          const callId = 'callId' in body ? body.callId : null;
          if (typeof callId !== 'string' || !/^[a-f0-9-]{36}$/.test(callId)) return reply(res, 400, { error: 'invalid_call' });
          if (body.action === 'answer' && 'sdp' in body && typeof body.sdp === 'string' &&
            body.sdp.startsWith('v=0') && body.sdp.length <= 8_000) {
            return social.answer(account.id, linkId, callId, body.sdp)
              ? reply(res, 200, { ok: true }) : reply(res, 409, { error: 'call_unavailable' });
          }
          if (body.action === 'end') return social.end(account.id, linkId, callId)
            ? reply(res, 200, { ok: true }) : reply(res, 404, { error: 'not_found' });
          return reply(res, 400, { error: 'invalid_call' });
        }
        const thread = url.pathname.match(/^\/social\/threads\/([a-f0-9-]{36})$/);
        if (req.method === 'GET' && thread) {
          const messages = social.messages(account.id, thread[1]);
          return messages ? reply(res, 200, messages) : reply(res, 404, { error: 'not_found' });
        }
        const accept = url.pathname.match(/^\/social\/friends\/([a-f0-9-]{36})\/accept$/);
        if (req.method === 'POST' && accept) {
          return social.accept(account.id, accept[1]) ? reply(res, 200, { ok: true }) : reply(res, 404, { error: 'not_found' });
        }
        if (req.method === 'POST' && (thread || url.pathname === '/social/invite')) {
          let body: unknown;
          try { body = await readJson(req); } catch { return reply(res, 400, { error: 'invalid_body' }); }
          if (!body || typeof body !== 'object') return reply(res, 400, { error: 'invalid_body' });
          if (!thread) {
            const username = 'username' in body && typeof body.username === 'string' ? body.username.trim() : '';
            if (!/^[A-Za-z0-9_]{3,32}$/.test(username)) return reply(res, 400, { error: 'invalid_username' });
            return social.invite(account.id, username) ? reply(res, 200, { ok: true }) : reply(res, 404, { error: 'not_found' });
          }
          const message = 'text' in body && typeof body.text === 'string' ? body.text.trim() : '';
          const nonce = 'nonce' in body ? body.nonce : null;
          if (!message || message.length > 1500 || typeof nonce !== 'string' || !/^[a-f0-9-]{36}$/.test(nonce)) {
            return reply(res, 400, { error: 'invalid_message' });
          }
          const messageId = account.id + ':' + thread[1] + ':' + nonce;
          return social.send(account.id, thread[1], messageId, message)
            ? reply(res, 200, { ok: true }) : reply(res, 404, { error: 'not_found' });
        }
        return reply(res, 404, { error: 'not_found' });
      }

      const feedbackPath = url.pathname.match(/^\/admin\/feedback(?:\/([a-f0-9-]+))?$/);
      if (url.pathname === '/feedback' || url.pathname === '/feedback/chat-report' || feedbackPath) {
        res.setHeader('Cache-Control', 'private, no-store');
        if (!account) return reply(res, 401, { error: 'sign_in_required' });
        if (feedbackPath && !opts.adminIds?.includes(account.id)) return reply(res, 403, { error: 'admin_required' });
        const key = 'ops:feedback';
        const record = store.get(key);
        const current = record.feedback ?? { items: [], audit: [] };
        const publicItems = (ownerId?: string) => current.items
          .filter(item => !ownerId || item.ownerId === ownerId)
          .map(({ ownerId: _ownerId, sourceId: _sourceId, ...item }) => item).reverse();
        const save = (items: typeof current.items, audit = current.audit) => {
          const previous = record.feedback;
          record.feedback = { items, audit };
          try { store.save(key); } catch (error) { record.feedback = previous; throw error; }
        };
        if (url.pathname === '/feedback' && req.method === 'GET') {
          return reply(res, 200, publicItems(account.id));
        }
        if (feedbackPath && !feedbackPath[1] && req.method === 'GET') {
          return reply(res, 200, { items: publicItems(), audit: current.audit.slice(-100).reverse() });
        }
        if (!((!feedbackPath && req.method === 'POST') || (feedbackPath?.[1] && req.method === 'PUT'))) {
          return reply(res, 405, { error: 'unsupported_method' });
        }
        let body: unknown;
        try { body = await readJson(req); } catch { return reply(res, 400, { error: 'invalid_body' }); }
        if (!body || typeof body !== 'object') return reply(res, 400, { error: 'invalid_body' });
        // Re-read after awaiting the request, since another request may have committed meanwhile.
        const latest = record.feedback ?? { items: [], audit: [] };
        if (url.pathname === '/feedback/chat-report') {
          if (!social || !('threadId' in body) || typeof body.threadId !== 'string' || !('messageId' in body) ||
            typeof body.messageId !== 'string' || !('reason' in body) || typeof body.reason !== 'string') {
            return reply(res, 400, { error: 'invalid_report' });
          }
          const reason = body.reason.trim();
          if (!reason || reason.length > 500) return reply(res, 400, { error: 'invalid_report' });
          const source = social.reportableMessage(account.id, body.threadId, body.messageId);
          if (!source) return reply(res, 404, { error: 'message_not_found' });
          if (!latest.items.some(item => item.ownerId === account.id && item.sourceId === body.messageId)) {
            const report = {
              id: randomUUID(), kind: 'chat_report' as const, title: 'Báo cáo tin nhắn',
              message: `Lý do: ${reason}\n\nTin nhắn: ${source}`,
              createdAt: new Date().toISOString(), status: 'new' as const,
              ownerId: account.id, sourceId: body.messageId,
            };
            save([...latest.items, report], latest.audit);
          }
          return reply(res, 200, { ok: true });
        }
        if (url.pathname === '/feedback') {
          if (!('title' in body) || !('message' in body) || typeof body.title !== 'string' || typeof body.message !== 'string') {
            return reply(res, 400, { error: 'invalid_feedback' });
          }
          const title = body.title.trim();
          const message = body.message.trim();
          if (!title || title.length > 120 || !message || message.length > 2000) {
            return reply(res, 400, { error: 'invalid_feedback' });
          }
          const ticket = { id: randomUUID(), title, message, createdAt: new Date().toISOString(), status: 'new' as const };
          save([...latest.items, { ...ticket, ownerId: account.id }], latest.audit);
          return reply(res, 201, ticket);
        }
        if (!('status' in body) || (body.status !== 'new' && body.status !== 'in_review' && body.status !== 'resolved')) {
          return reply(res, 400, { error: 'invalid_status' });
        }
        const item = latest.items.find(candidate => candidate.id === feedbackPath?.[1]);
        if (!item) return reply(res, 404, { error: 'feedback_not_found' });
        const status = body.status;
        if (status !== item.status) {
          const event = { itemId: item.id, status, changedAt: new Date().toISOString(), actorId: account.id };
          save(latest.items.map(candidate => candidate.id === item.id ? { ...candidate, status } : candidate), [...latest.audit, event]);
        }
        return reply(res, 200, { ok: true });
      }

      if (url.pathname === '/learning/activity') {
        res.setHeader('Cache-Control', 'private, no-store');
        if (req.method !== 'POST') return reply(res, 405, { error: 'unsupported_method' });
        let body: unknown;
        try { body = await readJson(req); } catch { return reply(res, 400, { error: 'invalid_activity' }); }
        if (!body || typeof body !== 'object' || !('sessionId' in body) ||
          typeof body.sessionId !== 'string' || !/^[\w-]{8,64}$/.test(body.sessionId) ||
          !('date' in body) || !isLocalDay(body.date) ||
          !('totalSeconds' in body) || typeof body.totalSeconds !== 'number' ||
          !Number.isInteger(body.totalSeconds) || body.totalSeconds < 0 || body.totalSeconds > 28_800) {
          return reply(res, 400, { error: 'invalid_activity' });
        }
        const sessions = user.learningActivitySessions ??= {};
        const previous = sessions[body.sessionId];
        if (previous && previous.date !== body.date) return reply(res, 409, { error: 'activity_session_date_changed' });
        const previousSeconds = previous?.totalSeconds ?? 0;
        if (body.totalSeconds > previousSeconds) {
          const delta = body.totalSeconds - previousSeconds;
          if (delta > 120) return reply(res, 400, { error: 'activity_delta_too_large' });
          const before = previous;
          sessions[body.sessionId] = { date: body.date, totalSeconds: body.totalSeconds, goalMinutes: user.goalMinutes ?? null };
          try { store.save(id); }
          catch (error) {
            if (before) sessions[body.sessionId] = before;
            else delete sessions[body.sessionId];
            throw error;
          }
        }
        const dailySeconds = Object.values(sessions).filter(session => session.date === body.date)
          .reduce((sum, session) => sum + session.totalSeconds, 0);
        return reply(res, 200, { accepted: true, sessionSeconds: Math.max(previousSeconds, body.totalSeconds), todaySeconds: dailySeconds });
      }
      if (url.pathname === '/learning/practice') {
        res.setHeader('Cache-Control', 'private, no-store');
        const attempts = user.practiceAttempts ??= [];
        if (req.method === 'GET') {
          const now = new Date();
          return reply(res, 200, {
            total: attempts.length,
            correct: attempts.filter(item => item.correct).length,
            recent: attempts.slice(-20).reverse(),
            reviewCards: REVIEW_CARD_IDS.map(cardId => {
              const state = user.reviewCards?.[cardId];
              return { cardId, dueAt: state?.dueAt ?? null, intervalDays: state?.intervalDays ?? 0,
                repetitions: state?.repetitions ?? 0, due: !state?.dueAt || new Date(state.dueAt).getTime() <= now.getTime() };
            }),
          });
        }
        if (req.method !== 'POST') return reply(res, 405, { error: 'unsupported_method' });
        let body: unknown;
        try { body = await readJson(req); } catch { return reply(res, 400, { error: 'invalid_practice_attempt' }); }
        const tools: PracticeToolId[] = ['assembly', 'tones', 'dialect', 'culture', 'review'];
        if (!body || typeof body !== 'object' || !('toolId' in body) || !tools.includes(body.toolId as PracticeToolId) ||
          !('correct' in body) || typeof body.correct !== 'boolean') return reply(res, 400, { error: 'invalid_practice_attempt' });
        const toolId = body.toolId as PracticeToolId;
        const cardId = 'reviewCardId' in body && body.reviewCardId !== undefined ? body.reviewCardId : undefined;
        if ((toolId === 'review' && (typeof cardId !== 'string' || !REVIEW_CARD_IDS.includes(cardId as ReviewCardId))) ||
          (toolId !== 'review' && cardId !== undefined)) return reply(res, 400, { error: 'invalid_practice_attempt' });
        const before = attempts.slice();
        const beforeReviewCards = user.reviewCards ? structuredClone(user.reviewCards) : undefined;
        const attemptedAt = new Date().toISOString();
        const attempt = { id: randomUUID(), toolId, correct: body.correct, attemptedAt,
          ...(cardId ? { reviewCardId: cardId as ReviewCardId } : {}) };
        attempts.push(attempt);
        if (toolId === 'review' && cardId) {
          const id = cardId as ReviewCardId;
          const previous = user.reviewCards?.[id];
          const repetitions = body.correct ? (previous?.repetitions ?? 0) + 1 : 0;
          const intervalDays = body.correct ? REVIEW_INTERVALS[Math.min(repetitions - 1, REVIEW_INTERVALS.length - 1)] : 0;
          const dueAt = body.correct ? new Date(Date.parse(attemptedAt) + intervalDays * 86_400_000).toISOString() : attemptedAt;
          (user.reviewCards ??= {})[id] = { dueAt, intervalDays, repetitions };
        }
        if (attempts.length > 1000) attempts.splice(0, attempts.length - 1000);
        try { store.save(id); } catch (error) {
          user.practiceAttempts = before;
          if (beforeReviewCards) user.reviewCards = beforeReviewCards;
          else delete user.reviewCards;
          throw error;
        }
        return reply(res, 201, { attempt, total: attempts.length, correct: attempts.filter(item => item.correct).length });
      }
      if (url.pathname === '/learning/passport') {
        res.setHeader('Cache-Control', 'private, no-store');
        const requestedDay = url.searchParams.get('date');
        if (requestedDay !== null && !isLocalDay(requestedDay)) return reply(res, 400, { error: 'invalid_date' });
        const day = requestedDay ?? new Date().toISOString().slice(0, 10);
        if (req.method === 'PUT') {
          let body: unknown;
          try { body = await readJson(req); } catch { return reply(res, 400, { error: 'invalid_goal' }); }
          if (!body || typeof body !== 'object' || !('goalMinutes' in body) ||
            (body.goalMinutes !== 5 && body.goalMinutes !== 10 && body.goalMinutes !== 15)) {
            return reply(res, 400, { error: 'invalid_goal' });
          }
          const previous = user.goalMinutes;
          user.goalMinutes = body.goalMinutes;
          try { store.save(id); } catch (error) { user.goalMinutes = previous; throw error; }
        } else if (req.method !== 'GET') {
          return reply(res, 405, { error: 'unsupported_method' });
        }
        const stamps = lessonSummaries(user.lessonAnswers ?? {}).filter(lesson => lesson.status === 'done')
          .map(lesson => ({
            lessonId: lesson.id, title: lesson.title, xp: lesson.xp,
            completedAt: user.lessonCompletedAt?.[lesson.id] ?? null,
          }));
        return reply(res, 200, {
          goalMinutes: user.goalMinutes ?? null,
          activity: learningActivitySnapshot(user.learningActivitySessions, user.goalMinutes ?? null, day),
          stamps,
        });
      }
      if (req.method === 'GET' && url.pathname === '/lessons') {
        res.setHeader('Cache-Control', 'private, no-store');
        return reply(res, 200, lessonSummaries(user.lessonAnswers ?? {}));
      }
      const lessonPath = url.pathname.match(/^\/lessons\/([\w-]+)$/);
      if (lessonPath && (req.method === 'GET' || req.method === 'POST')) {
        res.setHeader('Cache-Control', 'private, no-store');
        const lesson = findLesson(lessonPath[1]);
        if (!lesson) return reply(res, 404, { error: 'unknown_lesson' });
        if (req.method === 'GET') {
          const summary = lessonSummaries(user.lessonAnswers ?? {}).find(item => item.id === lesson.id);
          if (!summary || summary.status === 'locked') return reply(res, 409, { error: 'lesson_locked' });
          const questions = lesson.exercises.map(({ prompt, context, choices }) => ({ prompt, context, choices }));
          const nextQuestion = summary.status === 'done' ? 0 : user.lessonAnswers?.[lesson.id] ?? 0;
          return reply(res, 200, { ...summary, questions, nextQuestion });
        }
        let body: unknown;
        try { body = await readJson(req); }
        catch { return reply(res, 400, { error: 'invalid_answer' }); }
        const summary = lessonSummaries(user.lessonAnswers ?? {}).find(item => item.id === lesson.id);
        if (!summary || summary.status === 'locked') return reply(res, 409, { error: 'lesson_locked' });
        if (!body || typeof body !== 'object' || !('question' in body) || !('answer' in body) ||
          typeof body.question !== 'number' || !Number.isInteger(body.question) ||
          typeof body.answer !== 'number' || !Number.isInteger(body.answer)) {
          return reply(res, 400, { error: 'invalid_answer' });
        }
        const exercise = lesson.exercises[body.question];
        if (!exercise || body.answer < 0 || body.answer >= exercise.choices.length) {
          return reply(res, 400, { error: 'invalid_answer' });
        }
        const next = user.lessonAnswers?.[lesson.id] ?? 0;
        if (body.question > next) return reply(res, 409, { error: 'question_locked' });
        const correct = exercise.answer === body.answer;
        if (correct && body.question === next) {
          (user.lessonAnswers ??= {})[lesson.id] = next + 1;
          const finished = next + 1 === lesson.exercises.length;
          if (finished) (user.lessonCompletedAt ??= {})[lesson.id] = new Date().toISOString();
          try { store.save(id); }
          catch (error) {
            user.lessonAnswers[lesson.id] = next;
            if (finished && user.lessonCompletedAt) delete user.lessonCompletedAt[lesson.id];
            throw error;
          }
        }
        return reply(res, 200, {
          correct, explanation: correct ? exercise.explanation : exercise.hint,
          lessons: lessonSummaries(user.lessonAnswers ?? {}),
        });
      }

      if (req.method === 'GET' && url.pathname === '/scenarios') return reply(res, 200, { scenarios: opts.scenarios });
      if (url.pathname === '/profile') {
        if (req.method === 'GET') return reply(res, 200, { profile: user.profile });
        if (req.method === 'PUT') {
          const body = (await readJson(req)) as { profile?: unknown };
          if (!validateProfile(body.profile)) return reply(res, 400, { error: 'invalid_profile' });
          user.profile = body.profile; store.save(id); return reply(res, 200, { profile: user.profile });
        }
      }
      if (req.method === 'POST' && url.pathname === '/dev/seed') { // CHỈ môi trường phát triển; phải bỏ khỏi bản chạy thật
        if (!opts.dev) return reply(res, 404, { error: 'not_found' });
        seedDemo(user); store.save(id); return reply(res, 200, buildSnapshot(opts.scenarios, user));
      }
      if (req.method === 'GET' && url.pathname === '/progress') return reply(res, 200, buildSnapshot(opts.scenarios, user));
      const m = url.pathname.match(/^\/progress\/scenarios\/([\w-]+)\/done$/);
      if (m && req.method === 'PUT') {
        if (!opts.scenarios.some((s) => s.id === m[1])) return reply(res, 404, { error: 'unknown_scenario' });
        const body = (await readJson(req)) as { done?: unknown };
        if (typeof body.done !== 'boolean') return reply(res, 400, { error: 'invalid_body' });
        if (body.done && (user.turns[m[1]] ?? 0) < 1) return reply(res, 409, { error: 'not_started' }); // chỉ đánh dấu sau ≥ 1 lượt
        if (body.done) user.markedDone.add(m[1]); else user.markedDone.delete(m[1]);
        store.save(id); return reply(res, 200, buildSnapshot(opts.scenarios, user));
      }

      if (req.method === 'POST' && url.pathname === '/chat/stream') {
        const body = await readJson(req);
        if (!validateChatRequest(body)) return reply(res, 400, { error: 'invalid_request' });
        const scenario = opts.scenarios.find((s) => s.id === body.scenarioId);
        if (!scenario) return reply(res, 404, { error: 'unknown_scenario' });
        const form = user.activeForms[scenario.id];
        if (body.interaction) {
          if (!body.interactive || !form || form.formId !== body.interaction.formId) return reply(res, 409, { error: 'expired_interaction' });
          if (!validInteraction(form, body.interaction)) return reply(res, 400, { error: 'invalid_interaction' });
        }
        const input = body.interaction ? interactionMessage(form, body.interaction.values) : body.message ?? '';
        const turnKey = `${id}:${scenario.id}`;
        activeTurns.get(turnKey)?.abort();
        const ac = new AbortController();
        activeTurns.set(turnKey, ac);
        if (body.kind === 'open') { startSession(user, scenario.id); store.save(id); }

        res.on('close', () => ac.abort());                        // client đóng/hủy → hủy cả lời gọi LLM
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', ...CORS });
        // SSE comments reset transport idle timeout while the provider thinks; never fake UI/text.
        const heartbeat = setInterval(() => { if (!ac.signal.aborted && !res.writableEnded) res.write(': keep-alive\n\n'); }, 4000);
        const clearHeartbeat = () => clearInterval(heartbeat);
        ac.signal.addEventListener('abort', clearHeartbeat, { once: true });
        const shown = new Set(user.notesShown[scenario.id] ?? []);
        const ctx = { scenario, profile: user.profile, turnIndex: user.turns[scenario.id] ?? 0, rules: opts.rules, devTriggers: !!opts.dev,
          history: user.history[scenario.id] ?? [], notesShown: shown };
        let corrections = 0; let replyText = ''; let translation = ''; let generatedForm: ScenarioFormData | undefined;
        try {
          for await (const step of runTurn({ ...body, message: input }, ctx, opts.engine ?? {}, ac.signal)) {
            if ('stall' in step) {
              if (!ac.signal.aborted) await new Promise<void>((resolve) => ac.signal.addEventListener('abort', () => resolve(), { once: true }));
              res.end(); return;
            }
            await sleep(step.delayMs);
            if (ac.signal.aborted) { res.end(); return; }             // client hủy: dừng, KHÔNG tính lượt
            const e: StreamEvent = step.event;
            if (e.type === 'ui_card' && e.card.type === 'address' && e.card.data.isCorrection) corrections++;
            if (e.type === 'text_delta' && e.partId === 'p1') { replyText += e.text; translation += e.translation ?? ''; }
            if (e.type === 'ui_card' && e.card.type === 'scenario_form') generatedForm = e.card.data;
            if (e.type === 'done' && body.kind !== 'hint') {
              if (body.kind === 'message' && !body.interaction) recordTurn(user, scenario.id, corrections);
              if (generatedForm) user.activeForms[scenario.id] = generatedForm;
              else delete user.activeForms[scenario.id];
              const uiContext = generatedForm ? { title: generatedForm.title, ...(generatedForm.purpose ? { purpose: generatedForm.purpose } : {}), description: generatedForm.description, submitLabel: generatedForm.submitLabel, ...(generatedForm.summary ? { summary: generatedForm.summary } : {}), fields: generatedForm.fields } : null;
              const assistantText = replyText.trim() + (uiContext ? `\nInteractive question: ${JSON.stringify(uiContext)}` : '');
              if (body.kind === 'message' || body.interactive) pushHistory(user, scenario.id, [...(body.kind === 'message' ? [{ role: 'user' as const, text: input }] : []), { role: 'assistant', text: assistantText }]);
              if (accounts && (body.kind === 'message' || replyText.trim())) {
                (user.archive ??= []).push({ scenarioId: scenario.id, time: new Date().toISOString(), input,
                  reply: replyText.trim(), ...(translation.trim() ? { translation: translation.trim() } : {}),
                  ...(generatedForm ? { question: JSON.stringify(uiContext) } : {}) });
              }
              user.notesShown[scenario.id] = [...shown]; store.save(id);
            }
            res.write(formatSseEvent(e));
          }
          return void res.end();
        } finally {
          clearHeartbeat(); ac.signal.removeEventListener('abort', clearHeartbeat);
          if (activeTurns.get(turnKey) === ac) activeTurns.delete(turnKey);
        }
      }
      reply(res, 404, { error: 'not_found' });
    } catch (err) {
      if (!res.headersSent) reply(res, 500, { error: 'internal_error' }); else res.end(); // không lộ chi tiết lỗi
      console.error('[facade]', err instanceof Error ? err.message : err);
    }
  });
  server.on('close', () => { social?.close(); accounts?.close(); store.close(); });
  return server;
}
