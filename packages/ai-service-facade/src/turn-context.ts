import type { AddressCardData, ChatRequest, Profile, Scenario, StreamEvent } from '@app/shared-types';
import { resolveAddressTerms } from '../../rules-xung-ho/src/index.ts';
import type { AddressRule, AddressingResult } from '../../rules-xung-ho/src/index.ts';
import { pickCulturalNote } from './scripts.ts';
import type { HistoryItem } from './prompt.ts';

/** Một sự kiện và độ trễ trước khi phát. */
export type PlanStep = { event: StreamEvent; delayMs: number };
export interface TurnContext {
  scenario: Scenario; profile: Profile; turnIndex: number; rules: AddressRule[];
  history?: HistoryItem[];
  notesShown?: Set<string>;
}

const CLARIFY_RE = /nên gọi (người đó )?thế nào|how (should|do) i (address|call)/i;


export function addressContext(ctx: TurnContext, withCounterpart: boolean) {
  const c = ctx.scenario.character;
  return {
    learner: { age: ctx.profile.age ?? undefined, gender: ctx.profile.gender },
    counterpart: withCounterpart ? { gender: c.gender, ageRange: c.ageRange } : {},
    relationship: withCounterpart ? c.relationship : null,
    setting: null,
  };
}

/**
 * Phát hiện lỗi xưng hô đơn giản: người học gọi "bạn" trong khi quy tắc yêu cầu từ khác.
 * Quyết định xưng hô luôn do rule engine; hàm này chỉ dựng câu gợi ý.
 */
export function detectAddressCorrection(message: string, r: AddressingResult): AddressCardData | null {
  if (r.mode === 'clarify' || !r.callTerm || r.callTerm === 'bạn' || !/\bbạn\b/i.test(message)) return null;
  const call = r.callTerm;
  let suggested = message.replace(/\bbạn\b/i, (_match, offset: number) => (offset === 0 ? call.charAt(0).toUpperCase() + call.slice(1) : call));
  const polite = r.selfTerm === 'cháu' || r.selfTerm === 'em';
  if (polite && !/ạ\s*[?.!]*$/.test(suggested)) suggested = suggested.replace(/\s*([?.!]*)$/, ' ạ$1');
  return {
    originalText: message, suggestedText: suggested,
    suggestedTerms: { call: r.callTerm, self: r.selfTerm },
    isCorrection: true, explanation: r.reason, assumptions: r.assumptions.length ? r.assumptions : undefined,
  };
}

/** Phân tích tin nhắn của người học – dùng trước khi gọi LLM (rule-first, TRƯỚC khi gọi LLM). */
export type Analysis =
  | { kind: 'clarify'; result: AddressingResult }
  | { kind: 'normal'; result: AddressingResult; fix: AddressCardData | null };

export function analyzeMessage(msg: string, ctx: TurnContext): Analysis {
  if (CLARIFY_RE.test(msg)) return { kind: 'clarify', result: resolveAddressTerms(addressContext(ctx, false), ctx.rules) };
  const result = resolveAddressTerms(addressContext(ctx, true), ctx.rules);
  return { kind: 'normal', result, fix: detectAddressCorrection(msg, result) };
}

export const addressCardStep = (rid: string, fix: AddressCardData, delayMs = 80): PlanStep =>
  ({ delayMs, event: { type: 'ui_card', requestId: rid, card: { type: 'address', data: fix } } });

export function culturalNoteStep(req: ChatRequest, ctx: TurnContext): PlanStep | null {
  if (req.kind !== 'message' || req.interaction || !req.message || !ctx.notesShown) return null;
  const last = ctx.history?.at(-1);
  const previousReply = last?.role === 'assistant' ? last.text.split('\nInteractive question:')[0] : '';
  const note = pickCulturalNote(ctx.scenario.id, { learner: req.message, previousReply }, ctx.notesShown);
  if (!note) return null;
  ctx.notesShown.add(note.id);
  return { delayMs: 60, event: { type: 'ui_card', requestId: req.requestId,
    card: { type: 'cultural_note', data: { ...note.note, verified: note.source.verified } } } };
}
