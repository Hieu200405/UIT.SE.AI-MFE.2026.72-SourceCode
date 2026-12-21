/**
 * @app/shared-types – contract v0.2 (DRAFT, nguồn sự thật duy nhất cho StreamEvent/UICardSpec)
 * Thay đổi so với API Contract v0.1: translation, originalText/suggestedText,
 * reply suggestion có translation, needs_clarification, error có retryable.
 */

export const CONTRACT_VERSION = '0.11.0';

export type FormValue = string | string[];
export interface ScenarioField {
  id: string; label: string; helpText?: string;
  kind: 'choice' | 'select' | 'text' | 'textarea' | 'multi_choice' | 'number' | 'compose' | 'sequence' | 'revise'; required: boolean;
  options?: string[]; minSelections?: number; maxSelections?: number;
  draft?: string; suggestions?: string[];
  min?: number; max?: number; step?: number; unit?: string;
  presentation?: 'cards' | 'compact' | 'comparison';
  optionDetails?: Array<{ option: string; description: string; badge?: string; icon?: 'bowl' | 'home' | 'basket' | 'bank' | 'speech' | 'document'; facts?: Array<{ label: string; value: string }> }>;
}
export interface ScenarioFormData {
  formId: string; title: string; description: string; submitLabel: string;
  purpose?: 'clarify' | 'compare' | 'prepare' | 'practice' | 'review';
  summary?: Array<{ label: string; value: string }>;
  fields: ScenarioField[];
}
export interface FormInteraction { formId: string; values: Record<string, FormValue> }

// ---------- Thẻ UI (registry đóng; scenario_form được web opt-in từ v0.6) ----------
export interface AddressCardData {
  originalText: string;            // "You said"
  suggestedText: string;           // "Suggested"
  suggestedTerms: { call: string | null; self: string | null };
  isCorrection: boolean;
  explanation: string;             // "Reason"
  assumptions?: string[];          // giả định đã dùng khi thiếu dữ kiện (clarify #2)
  regionalNote?: string;           // client luôn hiển thị disclaimer mặc định nếu thiếu
}
export interface CulturalNoteData {
  title: string;
  explanation: string;
  verified: boolean;               // false => UI gắn nhãn "Sample"
}
export interface ReplySuggestionData {
  suggestions: Array<{ text: string; translation: string }>; // 1–2 phần tử
}

export type UICardSpec =
  | { type: 'scenario_form'; data: ScenarioFormData }
  | { type: 'address'; data: AddressCardData }
  | { type: 'cultural_note'; data: CulturalNoteData }
  | { type: 'reply_suggestion'; data: ReplySuggestionData };

export const UI_REGISTRY_TYPES = ['address', 'cultural_note', 'reply_suggestion', 'scenario_form'] as const;

// ---------- SSE ----------
export interface TextDeltaEvent { type: 'text_delta'; requestId: string; partId: string; text: string; translation?: string }
export interface UICardEvent { type: 'ui_card'; requestId: string; card: UICardSpec }
export interface NeedsClarificationEvent {
  type: 'needs_clarification'; requestId: string;
  question: string; assumptions?: string[]; options?: string[];
}
/** Bản dịch EN cho tin nhắn của NGƯỜI HỌC (clarify #15). Facade có thể không gửi nếu không dịch được. */
export interface UserTranslationEvent { type: 'user_translation'; requestId: string; translation: string }
export interface DoneEvent { type: 'done'; requestId: string }
export interface ErrorEvent { type: 'error'; requestId: string; error: { message: string; retryable: boolean } }
export type StreamEvent = TextDeltaEvent | UICardEvent | UserTranslationEvent | NeedsClarificationEvent | DoneEvent | ErrorEvent;

// ---------- Agent message & trạng thái ----------
export type AgentPart =
  | { kind: 'text'; partId: string; text: string; translation?: string }
  | { kind: 'card'; card: UICardSpec };
export interface AgentMessage { requestId: string; parts: AgentPart[] }
export type TurnState = 'streaming' | 'completed' | 'cancelled' | 'failed' | 'clarifying';

// ---------- Event bus ----------
export interface ConversationTurnCompleted {
  type: 'conversationTurnCompleted';
  payload: { scenarioId: string; requestId: string; turnId?: string; completedAt?: string; addressingErrorCount?: number };
}
export interface ProfileUpdated {
  type: 'profileUpdated';
  payload: { profileVersion: number; changedFields: string[] };
}

// ---------- Validators (không phụ thuộc thư viện ngoài) ----------
const isStr = (v: unknown): v is string => typeof v === 'string';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const optionalStrings = (v: unknown): boolean => v === undefined || (Array.isArray(v) && v.every(isStr));
const boundedText = (v: unknown, max: number): v is string => isStr(v) && v.trim().length > 0 && v.length <= max;
const onlyKeys = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).every((k) => keys.includes(k));
const validFacts = (v: unknown): boolean => Array.isArray(v) && v.length >= 2 && v.length <= 4 &&
  v.every((r) => isObj(r) && onlyKeys(r, ['label', 'value']) && boundedText(r.label, 60) && boundedText(r.value, 120) && !/\{\{|\$\{/.test(r.value)) &&
  new Set(v.map((r) => r.label.trim().toLowerCase())).size === v.length;

/** Strict schema shared by the LLM boundary and renderer; no arbitrary props. */
export function validateScenarioForm(v: unknown): v is ScenarioFormData {
  if (!isObj(v) || !onlyKeys(v, ['formId', 'title', 'description', 'submitLabel', 'fields', 'summary', 'purpose']) ||
    !boundedText(v.formId, 100) || !boundedText(v.title, 120) || !boundedText(v.description, 500) || !boundedText(v.submitLabel, 60) ||
    !Array.isArray(v.fields) || v.fields.length < 1 || v.fields.length > 5) return false;
  if (v.purpose !== undefined && (!isStr(v.purpose) || !['clarify', 'compare', 'prepare', 'practice', 'review'].includes(v.purpose))) return false;
  if (v.summary !== undefined && (!Array.isArray(v.summary) || v.summary.length < 1 || v.summary.length > 5 || !v.summary.every((r) => isObj(r) && onlyKeys(r, ['label', 'value']) && boundedText(r.label, 80) && boundedText(r.value, 160) && !/\{\{|\$\{/.test(r.value)))) return false;
  return new Set(v.fields.map((f) => isObj(f) ? f.id : null)).size === v.fields.length && v.fields.every((f) => {
    if (!isObj(f) || !onlyKeys(f, ['id', 'label', 'kind', 'required', 'options', 'presentation', 'optionDetails', 'helpText', 'minSelections', 'maxSelections', 'min', 'max', 'step', 'unit', 'draft', 'suggestions']) ||
      !isStr(f.id) || !/^[a-z][a-z0-9_]{0,30}$/.test(f.id) || ['constructor', 'prototype', '__proto__'].includes(f.id) ||
      !boundedText(f.label, 160) || !isStr(f.kind) || typeof f.required !== 'boolean' || (f.helpText !== undefined && !boundedText(f.helpText, 240))) return false;
    if (f.kind !== 'revise' && (f.draft !== undefined || f.suggestions !== undefined)) return false;
    if (f.kind !== 'number' && ['min','max','step','unit'].some(key => f[key] !== undefined)) return false;
    if (f.kind !== 'multi_choice' && (f.minSelections !== undefined || f.maxSelections !== undefined)) return false;
    if (f.presentation !== undefined && (!['choice','multi_choice'].includes(f.kind) || !isStr(f.presentation) || !['cards', 'compact', 'comparison'].includes(f.presentation))) return false;
    if (f.optionDetails !== undefined && (!['choice','multi_choice'].includes(String(f.kind)) || !Array.isArray(f.optionDetails) || f.optionDetails.length > 8 || !Array.isArray(f.options) || new Set(f.optionDetails.map((d) => isObj(d) ? d.option : null)).size !== f.optionDetails.length || !f.optionDetails.every((d) => isObj(d) && onlyKeys(d, ['option', 'description', 'badge', 'icon', 'facts']) && (f.options as unknown[]).includes(d.option) && boundedText(d.description, 180) && (d.facts === undefined || validFacts(d.facts)) && (d.badge === undefined || boundedText(d.badge, 40)) && (d.icon === undefined || ['bowl', 'home', 'basket', 'bank', 'speech', 'document'].includes(String(d.icon)))))) return false;
    if (f.presentation === 'comparison') {
      if (f.kind !== 'choice') return false;
      if (!Array.isArray(f.optionDetails) || !Array.isArray(f.options) || f.optionDetails.length < 2 || f.optionDetails.length !== f.options.length) return false;
      const labels = (d: Record<string, unknown>) => Array.isArray(d.facts) ? JSON.stringify(d.facts.map((r) => r.label)) : null;
      const first = labels(f.optionDetails[0]);
      if (!first || !f.optionDetails.every((d) => labels(d) === first)) return false;
    }
    if (f.kind === 'number') return f.options === undefined &&
      typeof f.min === 'number' && Number.isFinite(f.min) && f.min >= 0 &&
      typeof f.max === 'number' && Number.isFinite(f.max) && f.max <= 1_000_000 && f.max > f.min &&
      typeof f.step === 'number' && Number.isFinite(f.step) && f.step >= 0.001 && f.step <= f.max - f.min &&
      (f.unit === undefined || boundedText(f.unit, 24));
    if (f.kind === 'multi_choice') {
      if (!Array.isArray(f.options)) return false;
      const min = f.minSelections === undefined ? 0 : f.minSelections;
      const max = f.maxSelections === undefined ? f.options.length : f.maxSelections;
      if (typeof min !== 'number' || !Number.isInteger(min) || min < 0 || typeof max !== 'number' || !Number.isInteger(max) || max < Math.max(1,min) || max > f.options.length) return false;
    }
    if (f.kind === 'revise') return f.options === undefined && boundedText(f.draft, 300) &&
      Array.isArray(f.suggestions) && f.suggestions.length >= 1 && f.suggestions.length <= 3 &&
      f.suggestions.every(s => boundedText(s, 300)) && new Set([f.draft, ...f.suggestions]).size === f.suggestions.length + 1;
    if (f.kind === 'text' || f.kind === 'textarea') return f.options === undefined;
    return (f.kind === 'select' || f.kind === 'choice' || scenarioFieldUsesArray(f.kind)) && Array.isArray(f.options) && f.options.length >= 2 && f.options.length <= 8 &&
      f.options.every((o) => boundedText(o, 120)) && new Set(f.options).size === f.options.length;
  });
}

export function scenarioFieldUsesArray(kind: string): boolean {
  return kind === 'multi_choice' || kind === 'compose' || kind === 'sequence';
}

/** Same value rules at the renderer and authoritative Facade boundary. */
export function validScenarioFieldValue(field: ScenarioField, value: unknown): value is FormValue {
  if (scenarioFieldUsesArray(field.kind)) {
    if (!Array.isArray(value) || value.some(v => typeof v !== 'string') || new Set(value).size !== value.length) return false;
    if (!value.length) return !field.required;
    if (!value.every(v => field.options!.includes(v))) return false;
    if (field.kind === 'sequence') return value.length === field.options!.length;
    if (field.kind === 'compose') return value.length >= 2;
    return value.length >= Math.max(field.required ? 1 : 0, field.minSelections ?? 0) &&
      value.length <= (field.maxSelections ?? field.options!.length);
  }
  if (typeof value !== 'string' || value.length > 300) return false;
  if (!value.trim()) return !field.required;
  if (field.kind === 'choice' || field.kind === 'select') return field.options!.includes(value);
  if (field.kind === 'number') {
    if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) return false;
    const n = Number(value), steps = (n - field.min!) / field.step!;
    return Number.isFinite(n) && n >= field.min! && n <= field.max! && Math.abs(steps - Math.round(steps)) < 1e-7;
  }
  return true;
}

export function validateUICard(v: unknown): v is UICardSpec {
  if (!isObj(v) || !isObj(v.data) || !isStr(v.type)) return false;
  const d = v.data;
  switch (v.type) {
    case 'scenario_form':
      return validateScenarioForm(d);
    case 'address':
      return isStr(d.originalText) && isStr(d.suggestedText) && isStr(d.explanation) &&
        typeof d.isCorrection === 'boolean' && isObj(d.suggestedTerms) &&
        (d.suggestedTerms.call === null || isStr(d.suggestedTerms.call)) &&
        (d.suggestedTerms.self === null || isStr(d.suggestedTerms.self)) &&
        (d.regionalNote === undefined || isStr(d.regionalNote)) && optionalStrings(d.assumptions);
    case 'cultural_note':
      return isStr(d.title) && isStr(d.explanation) && typeof d.verified === 'boolean';
    case 'reply_suggestion':
      return Array.isArray(d.suggestions) && d.suggestions.length >= 1 && d.suggestions.length <= 2 &&
        d.suggestions.every((s) => isObj(s) && isStr(s.text) && isStr(s.translation));
    default:
      return false; // type lạ => UI hạ cấp về văn bản
  }
}

export function parseStreamEvent(v: unknown): StreamEvent | null {
  if (!isObj(v) || !isStr(v.type) || !isStr(v.requestId)) return null;
  switch (v.type) {
    case 'text_delta':
      return isStr(v.partId) && isStr(v.text) && (v.translation === undefined || isStr(v.translation)) ? (v as unknown as TextDeltaEvent) : null;
    case 'ui_card':
      return validateUICard(v.card) ? (v as unknown as UICardEvent) : null;
    case 'user_translation':
      return isStr(v.translation) && v.translation.length > 0 ? (v as unknown as UserTranslationEvent) : null;
    case 'needs_clarification':
      return isStr(v.question) && optionalStrings(v.assumptions) && optionalStrings(v.options) ? (v as unknown as NeedsClarificationEvent) : null;
    case 'done':
      return v as unknown as DoneEvent;
    case 'error':
      return isObj(v.error) && isStr(v.error.message) && typeof v.error.retryable === 'boolean' ? (v as unknown as ErrorEvent) : null;
    default:
      return null;
  }
}

// ---------- Tình huống & tiến độ (v0.2.2) ----------
export type ScenarioGroup = 'administrative' | 'daily_life' | 'social';
export type ResidencePurpose = 'long_term_travel' | 'settling' | 'learning_culture';
export type ScenarioStatus = 'new' | 'in_progress' | 'done';

export interface ScenarioCharacter {
  roleLabel: string;               // "Landlord"
  relationship: string;            // khóa dùng cho rules-xung-ho
  gender: 'male' | 'female' | 'unknown';
  ageApprox: number;               // hiển thị "~60"
  ageRange: 'under20' | '20-35' | '35-50' | 'over50';
}
export interface Scenario {
  id: string; title: string; group: ScenarioGroup; summary: string; icon: string;
  character: ScenarioCharacter;
  objectives: string[];            // "Done" = đạt hết mục tiêu (clarify #6)
  recommendedFor: ResidencePurpose[];
  status: 'draft' | 'reviewed';
}
export interface ScenarioProgress { scenarioId: string; status: ScenarioStatus }

// ---------- Người học tự đánh dấu "Done" (v0.3.0, clarify #12) ----------
// Facade op logic: setScenarioDone(scenarioId, done:boolean). Không có đánh giá tự động mục tiêu.
export interface ScenarioStatusChanged {
  type: 'scenarioStatusChanged';
  payload: { scenarioId: string; status: ScenarioStatus };
}

// ---------- Event bus: union + validator (v0.3.1) ----------
export type BusEvent = ConversationTurnCompleted | ProfileUpdated | ScenarioStatusChanged;
export type BusEventType = BusEvent['type'];

export function parseBusEvent(v: unknown): BusEvent | null {
  if (!isObj(v) || !isStr(v.type) || !isObj(v.payload)) return null;
  const p = v.payload;
  switch (v.type) {
    case 'conversationTurnCompleted':
      return isStr(p.scenarioId) && isStr(p.requestId) ? (v as unknown as BusEvent) : null;
    case 'profileUpdated':
      return typeof p.profileVersion === 'number' && Array.isArray(p.changedFields) && p.changedFields.every(isStr) ? (v as unknown as BusEvent) : null;
    case 'scenarioStatusChanged':
      return isStr(p.scenarioId) && (p.status === 'new' || p.status === 'in_progress' || p.status === 'done') ? (v as unknown as BusEvent) : null;
    default:
      return null;
  }
}


// ---------- Profile, Progress, Chat request, props Remote (v0.4.0) ----------
export type ProfileGender = 'unknown' | 'male' | 'female';
export type Region = 'north' | 'central' | 'south';
export interface Profile { purpose: ResidencePurpose; age: number | null; gender: ProfileGender; region: Region }
/** Giá trị mẫu của wireframe (My Profile). */
export const DEFAULT_PROFILE: Profile = { purpose: 'settling', age: 28, gender: 'unknown', region: 'south' };

export function validateProfile(v: unknown): v is Profile {
  if (!isObj(v)) return false;
  return (v.purpose === 'long_term_travel' || v.purpose === 'settling' || v.purpose === 'learning_culture') &&
    (v.age === null || (typeof v.age === 'number' && Number.isInteger(v.age) && v.age >= 5 && v.age <= 120)) &&
    (v.gender === 'unknown' || v.gender === 'male' || v.gender === 'female') &&
    (v.region === 'north' || v.region === 'central' || v.region === 'south');
}

/** Một buổi luyện = một lần vào tình huống (Chat gửi `open`), chỉ tính các buổi có ≥ 1 lượt hoàn tất. */
export interface SessionSummary { index: number; scenarioId: string; startedAt: string; turns: number; addressingErrors: number }
export interface ProgressSnapshot {
  scenarios: ScenarioProgress[];
  recommended: string[];                       // tối đa 2 id, đã bỏ tình huống Done
  totals: { turns: number; addressingErrors: number };
  sessions: SessionSummary[];                  // theo thứ tự thời gian; biểu đồ 2.2
  confidence: Record<ScenarioGroup, number>;   // 0–100 theo nhóm; 2.3 (công thức đề xuất, chưa kiểm chứng)
}

export type ChatKind = 'open' | 'message' | 'hint';
export interface ChatRequest { requestId: string; scenarioId: string; kind: ChatKind; message?: string; interactive?: boolean; replySuggestions?: boolean; uiLocale?: 'vi'; interaction?: FormInteraction }
export function validateChatRequest(v: unknown): v is ChatRequest {
  return isObj(v) && isStr(v.requestId) && v.requestId.length > 0 && isStr(v.scenarioId) &&
    (v.interactive === undefined || typeof v.interactive === 'boolean') &&
    (v.replySuggestions === undefined || typeof v.replySuggestions === 'boolean') &&
    (v.uiLocale === undefined || v.uiLocale === 'vi') &&
    (v.interaction === undefined || (v.kind === 'message' && isObj(v.interaction) && isStr(v.interaction.formId) &&
      isObj(v.interaction.values) && !Array.isArray(v.interaction.values) && Object.keys(v.interaction.values).length <= 5 &&
      Object.values(v.interaction.values).every((x) => (isStr(x) && x.length <= 300) || (Array.isArray(x) && x.length <= 8 && x.every(v=>boundedText(v,120)) && new Set(x).size===x.length)))) &&
    (v.kind === 'open' || v.kind === 'message' || v.kind === 'hint') &&
    (v.message === undefined || (isStr(v.message) && v.message.length <= 500)) &&
    (v.kind !== 'message' || (isStr(v.message) && v.message.trim().length > 0));
}

/** Host truyền cho mọi Remote (Architecture §2: API nhỏ, có kiểu). */
export interface RemoteFlags { hint: boolean; micButton: boolean }
export interface RemoteProps { facadeUrl: string; flags: RemoteFlags; streamIdleTimeoutMs?: number; accountId?: string | null }
export interface WebAccount { id: string; username: string | null; googleLinked: boolean }
export interface AccountPracticeEntry { scenarioId: string; time: string; input: string; reply: string; translation?: string; question?: string }

// ---------- SSE (dùng chung Facade và client) ----------
export function formatSseEvent(e: StreamEvent): string {
  return `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`;
}
/** Parser tăng dần: nhận chunk bất kỳ (kể cả cắt giữa event), trả về các object JSON đã đủ. */
export class SseParser {
  private buf = '';
  push(chunk: string): unknown[] {
    this.buf += chunk.replace(/\r\n/g, '\n');
    const out: unknown[] = [];
    let i: number;
    while ((i = this.buf.indexOf('\n\n')) >= 0) {
      const block = this.buf.slice(0, i); this.buf = this.buf.slice(i + 2);
      const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
      if (!data) continue;
      try { out.push(JSON.parse(data)); } catch { /* bỏ qua event hỏng */ }
    }
    return out;
  }
}
export interface LessonQuestion {
  prompt: string;
  context: string;
  choices: string[];
}

export interface LessonSummary {
  id: string;
  title: string;
  status: 'locked' | 'ready' | 'done';
  xp: number;
}

export interface Lesson extends LessonSummary {
  questions: LessonQuestion[];
  nextQuestion: number;
}

export interface LessonAnswer {
  correct: boolean;
  explanation: string;
  lessons: LessonSummary[];
}
export type FeedbackStatus = 'new' | 'in_review' | 'resolved';
export interface FeedbackItem {
  id: string;
  kind?: 'chat_report';
  title: string;
  message: string;
  createdAt: string;
  status: FeedbackStatus;
}
export interface FeedbackAudit {
  itemId: string;
  status: FeedbackStatus;
  changedAt: string;
  actorId: string;
}
export interface FeedbackQueue {
  items: FeedbackItem[];
  audit: FeedbackAudit[];
}
export interface StudyFriend {
  id: string;
  username: string | null;
  relationship: 'friend' | 'incoming' | 'outgoing';
}
export interface FriendMessage {
  id: string;
  text: string;
  sentAt: string;
  mine: boolean;
}
export interface FriendCall {
  id: string;
  outgoing: boolean;
  offer: string;
  answer: string | null;
}
export type LearningGoal = 5 | 10 | 15;
export interface LearningPassport {
  goalMinutes: LearningGoal | null;
  activity: { todaySeconds: number; goalMet: boolean; streak: number };
  stamps: { lessonId: string; title: string; completedAt: string | null; xp: number }[];
}

export type PracticeToolId = 'assembly' | 'tones' | 'dialect' | 'culture' | 'review';
export type ReviewCardId = 'elder-greeting' | 'aunt-greeting' | 'peer-greeting';
export interface PracticeAttempt { id: string; toolId: PracticeToolId; correct: boolean; attemptedAt: string; reviewCardId?: ReviewCardId }
export interface ReviewCardProgress { cardId: ReviewCardId; dueAt: string | null; intervalDays: number; repetitions: number; due: boolean }
export interface PracticeStats { total: number; correct: number; recent: PracticeAttempt[]; reviewCards: ReviewCardProgress[] }
