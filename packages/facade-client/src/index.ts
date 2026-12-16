import { SseParser, parseStreamEvent } from '@app/shared-types';
import type { AccountPracticeEntry, ChatRequest, FeedbackItem, FeedbackQueue, FeedbackStatus, FriendCall, FriendMessage, StudyFriend, LearningGoal, LearningPassport, Lesson, LessonAnswer, LessonSummary, PracticeStats, PracticeToolId, Profile, ProgressSnapshot, ReviewCardId, Scenario, StreamEvent, WebAccount } from '@app/shared-types';
import { Utf8StreamDecoder } from './utf8.ts';
export { Utf8StreamDecoder } from './utf8.ts';

/** Client duy nhất để Remote nói chuyện với AI Service Facade (Constitution #4). */
export class FacadeError extends Error {
  status?: number; retryable: boolean;
  constructor(message: string, opts: { status?: number; retryable?: boolean } = {}) { super(message); this.status = opts.status; this.retryable = opts.retryable ?? true; }
}
export class StreamTimeoutError extends FacadeError {
  constructor(ms: number) { super(`No data from the server for ${ms} ms`, { retryable: true }); }
}
export type StreamOutcome = 'done' | 'error' | 'clarifying' | 'aborted';
export interface StreamOptions { onEvent: (e: StreamEvent) => void; signal?: AbortSignal; idleTimeoutMs?: number }

type KV = Pick<Storage, 'getItem' | 'setItem'>;
const memory = new Map<string, string>();
const fallbackStore: KV = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => void memory.set(k, v) };
const localDay = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

/** Định danh ẩn danh (Charter: không đăng nhập). Lưu localStorage, có try/catch vì có thể bị chặn. */
export function getAnonymousId(storage?: KV): string {
  let s: KV = fallbackStore;
  try { s = storage ?? (globalThis as { localStorage?: Storage }).localStorage ?? fallbackStore; } catch { /* bị chặn */ }
  try { const cur = s.getItem('anonymousId'); if (cur && /^[\w-]{8,64}$/.test(cur)) return cur; } catch { /* bỏ qua */ }
  const id = globalThis.crypto?.randomUUID?.() ?? `anon-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  try { s.setItem('anonymousId', id); } catch { /* không lưu được: id chỉ sống trong phiên */ }
  return id;
}

export interface AsyncKV { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> }
/** Bản bất đồng bộ cho React Native (AsyncStorage). Không có crypto.randomUUID → dùng ngẫu nhiên + thời gian (ID không phải bí mật). */
export async function getAnonymousIdAsync(storage: AsyncKV): Promise<string> {
  try { const cur = await storage.getItem('anonymousId'); if (cur && /^[\w-]{8,64}$/.test(cur)) return cur; } catch { /* bỏ qua */ }
  const rnd = () => Math.random().toString(36).slice(2, 10);
  const id = globalThis.crypto?.randomUUID?.() ?? `anon-${rnd()}${rnd()}-${Date.now().toString(36)}`;
  try { await storage.setItem('anonymousId', id); } catch { /* không lưu được: ID chỉ sống trong phiên */ }
  return id;
}

export function createFacadeClient(cfg: { baseUrl: string; anonymousId?: string; fetchImpl?: typeof fetch; accountCookies?: boolean; accountId?: string | null }) {
  const f = cfg.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const anonymousId = cfg.anonymousId ?? getAnonymousId();
  const headers = (extra: Record<string, string> = {}) => ({
    'x-anonymous-id': anonymousId,
    ...(cfg.accountId !== undefined ? { 'x-account-context': cfg.accountId ?? 'guest' } : {}),
    ...extra,
  });
  const credentials: RequestCredentials | undefined = cfg.accountCookies ? 'include' : undefined;

  async function call<T>(path: string, init?: RequestInit): Promise<T> {
    let res: Response;
    try { res = await f(cfg.baseUrl + path, { ...init, credentials, headers: headers(init?.body ? { 'content-type': 'application/json' } : {}) }); }
    catch { throw new FacadeError('Cannot reach the server', { retryable: true }); }
    if (!res.ok) throw new FacadeError(`Server returned ${res.status}`, { status: res.status, retryable: res.status >= 500 });
    return res.json() as Promise<T>;
  }

  return {
    anonymousId,
    social: {
      call: (id: string) => call<{ call: FriendCall | null }>('/social/calls/' + encodeURIComponent(id)),
      dial: (id: string, sdp: string) => call<{ call: FriendCall }>('/social/calls/' + encodeURIComponent(id), {
        method: 'POST', body: JSON.stringify({ action: 'dial', sdp }),
      }),
      answer: (id: string, callId: string, sdp: string) => call<{ ok: true }>('/social/calls/' + encodeURIComponent(id), {
        method: 'POST', body: JSON.stringify({ action: 'answer', callId, sdp }),
      }),
      endCall: (id: string, callId: string) => call<{ ok: true }>('/social/calls/' + encodeURIComponent(id), {
        method: 'POST', body: JSON.stringify({ action: 'end', callId }),
      }),
      list: () => call<StudyFriend[]>('/social/friends'),
      find: (username: string) => call<{ username: string | null }>('/social/find?username=' + encodeURIComponent(username)),
      invite: (username: string) => call<{ ok: true }>('/social/invite', { method: 'POST', body: JSON.stringify({ username }) }),
      accept: (id: string) => call<{ ok: true }>('/social/friends/' + encodeURIComponent(id) + '/accept', { method: 'POST', body: '{}' }),
      messages: (id: string) => call<FriendMessage[]>('/social/threads/' + encodeURIComponent(id)),
      send: (id: string, text: string, nonce: string) => call<{ ok: true }>('/social/threads/' + encodeURIComponent(id), {
        method: 'POST', body: JSON.stringify({ text, nonce }),
      }),
    },
    feedback: {
      list: () => call<FeedbackItem[]>('/feedback'),
      submit: (title: string, message: string) => call<FeedbackItem>('/feedback', {
        method: 'POST', body: JSON.stringify({ title, message }),
      }),
      report: (threadId: string, messageId: string, reason: string) => call<{ ok: true }>('/feedback/chat-report', {
        method: 'POST', body: JSON.stringify({ threadId, messageId, reason }),
      }),
      queue: () => call<FeedbackQueue>('/admin/feedback'),
      update: (id: string, status: FeedbackStatus) => call<{ ok: true }>('/admin/feedback/' + encodeURIComponent(id), {
        method: 'PUT', body: JSON.stringify({ status }),
      }),
    },
    getPassport: (date = localDay()) => call<LearningPassport>('/learning/passport?date=' + encodeURIComponent(date)),
    setGoal: (goalMinutes: LearningGoal, date = localDay()) => call<LearningPassport>('/learning/passport?date=' + encodeURIComponent(date), {
      method: 'PUT', body: JSON.stringify({ goalMinutes }),
    }),
    recordLearningActivity: (sessionId: string, date: string, totalSeconds: number) => call<{ accepted: true; sessionSeconds: number; todaySeconds: number }>('/learning/activity', {
      method: 'POST', body: JSON.stringify({ sessionId, date, totalSeconds }),
    }),
    getPracticeStats: () => call<PracticeStats>('/learning/practice'),
    recordPracticeAttempt: (toolId: PracticeToolId, correct: boolean, reviewCardId?: ReviewCardId) => call<{ attempt: { id: string }; total: number; correct: number }>('/learning/practice', {
      method: 'POST', body: JSON.stringify({ toolId, correct, ...(reviewCardId ? { reviewCardId } : {}) }),
    }),
    getLessons: () => call<LessonSummary[]>('/lessons'),
    getLesson: (id: string) => call<Lesson>('/lessons/' + encodeURIComponent(id)),
    answerLesson: (id: string, question: number, answer: number) => call<LessonAnswer>('/lessons/' + encodeURIComponent(id), {
      method: 'POST', body: JSON.stringify({ question, answer }),
    }),
    getScenarios: () => call<{ scenarios: Scenario[] }>('/scenarios').then((r) => r.scenarios),
    getProfile: () => call<{ profile: Profile }>('/profile').then((r) => r.profile),
    putProfile: (profile: Profile) => call<{ profile: Profile }>('/profile', { method: 'PUT', body: JSON.stringify({ profile }) }).then((r) => r.profile),
    getHealth: () => call<{ ok: boolean; dev: boolean; accounts?: boolean; mode?: 'mock' | 'llm' }>('/health'),
    accounts: {
      session: () => call<{ account: WebAccount | null; googleEnabled: boolean }>('/auth/session'),
      password: (action: 'register' | 'login' | 'add-password', username: string, password: string) =>
        call<{ account: WebAccount }>('/auth/' + action, { method: 'POST', body: JSON.stringify({ username, password }) }),
      google: (link: boolean) => call<{ url: string }>('/auth/google/start', { method: 'POST', body: JSON.stringify({ link }) }),
      logout: () => call<{ ok: true }>('/auth/logout', { method: 'POST', body: '{}' }),
      importGuest: () => call<{ ok: true }>('/auth/import-guest', { method: 'POST', body: '{}' }),
      history: (before?: number) => call<{ entries: AccountPracticeEntry[]; next: number | null }>('/auth/history' + (before === undefined ? '' : '?before=' + before)),
    },
    /** Chỉ môi trường phát triển (Facade bật FACADE_DEV=1). Phải bỏ khỏi bản chạy thật. */
    dev: { seed: () => call<ProgressSnapshot>('/dev/seed', { method: 'POST', body: '{}' }) },
    getProgress: () => call<ProgressSnapshot>('/progress'),
    setScenarioDone: (id: string, done: boolean) => call<ProgressSnapshot>(`/progress/scenarios/${encodeURIComponent(id)}/done`, { method: 'PUT', body: JSON.stringify({ done }) }),

    /**
     * Mở luồng SSE. Hủy bằng `signal` (resolve 'aborted'). Không có dữ liệu quá `idleTimeoutMs` → StreamTimeoutError.
     * Luồng đóng mà chưa có done/error/needs_clarification → FacadeError (mất kết nối).
     * Event sai schema bị bỏ qua (Constitution #11) – không làm sập luồng.
     */
    async streamChat(req: ChatRequest, opts: StreamOptions): Promise<StreamOutcome> {
      const idleMs = opts.idleTimeoutMs ?? 15_000;
      const ac = new AbortController();
      let timedOut = false; let timer: ReturnType<typeof setTimeout> | undefined;
      const arm = () => { clearTimeout(timer); timer = setTimeout(() => { timedOut = true; ac.abort(); }, idleMs); };
      const onAbort = () => ac.abort();
      if (opts.signal?.aborted) return 'aborted';
      opts.signal?.addEventListener('abort', onAbort);
      arm();
      let outcome: StreamOutcome | null = null;
      try {
        const res = await f(cfg.baseUrl + '/chat/stream', { method: 'POST', credentials, headers: headers({ 'content-type': 'application/json' }), body: JSON.stringify(req), signal: ac.signal });
        if (!res.ok || !res.body) throw new FacadeError(`Server returned ${res.status}`, { status: res.status, retryable: res.status >= 500 });
        const reader = res.body.getReader(); const dec = new Utf8StreamDecoder(); const parser = new SseParser();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          arm();
          for (const raw of parser.push(dec.decode(value))) {
            const e = parseStreamEvent(raw);
            if (!e) { console.warn('[facade-client] bỏ qua event sai schema', raw); continue; }
            opts.onEvent(e);
            if (e.type === 'done') outcome = 'done'; else if (e.type === 'error') outcome = 'error'; else if (e.type === 'needs_clarification') outcome = 'clarifying';
          }
          if (outcome) { void reader.cancel().catch(() => {}); break; }
        }
        if (!outcome) throw new FacadeError('Connection lost before the reply finished', { retryable: true });
        return outcome;
      } catch (err) {
        if (timedOut) throw new StreamTimeoutError(idleMs);
        if (opts.signal?.aborted) return 'aborted';
        if (err instanceof FacadeError) throw err;
        throw new FacadeError('Connection lost before the reply finished', { retryable: true });
      } finally {
        clearTimeout(timer); opts.signal?.removeEventListener('abort', onAbort);
      }
    },
  };
}
export type FacadeClient = ReturnType<typeof createFacadeClient>;
