import { dialogueRecoveryMessages } from './recovery-prompts.ts';
import type { ChatRequest, StreamEvent } from '@app/shared-types';
import { LlmError, streamCompletion } from './llm.ts';
import type { DailyBudget, LlmConfig, RateLimiter } from './llm.ts';
import { addressCardStep, analyzeMessage, culturalNoteStep } from './turn-context.ts';
import type { PlanStep, TurnContext } from './turn-context.ts';
import { buildMessages } from './prompt.ts';
import type { HistoryItem } from './prompt.ts';
import { ReplyParser } from './reply-parser.ts';
import { generatedUi } from './generated-ui.ts';
import { fallbackSuggestions } from './reply-suggestions.ts';
import { MAX_UI_CHARS, guaranteedForm } from './interactive.ts';
import { dialogueIssue } from './dialogue-quality.ts';
import { changedQuote, marketIssue, bankingFeeIssue, bankingSpokenDocumentIssue } from './response-quality.ts';

export interface EngineOptions {
  llm: LlmConfig; limiter?: RateLimiter; budget?: DailyBudget;
  uiAudit?: boolean;
  fetchImpl?: typeof fetch;
}
export interface EngineContext extends TurnContext { history: HistoryItem[]; notesShown: Set<string> }
const step = (event: StreamEvent, delayMs = 0): PlanStep => ({ event, delayMs });

/** LLM chooses optional UI from conversation. Rules/cultural content remain app-controlled. */
export async function* runTurn(req: ChatRequest, ctx: EngineContext, opts: EngineOptions, signal?: AbortSignal): AsyncGenerator<PlanStep> {
  const rid = req.requestId;
  const interactive = req.interactive === true;
  const msg = req.kind === 'open'
    ? `Open this conversation in character as the ${ctx.scenario.character.roleLabel}. Greet the learner from your own role. Decide whether a helpful interaction is needed now.`
    : req.kind === 'hint' ? 'Suggest short Vietnamese replies the learner can use next.'
    : (req.message ?? '').trim();
  // Form selections are metadata, not a Vietnamese utterance to correct or a dev command.
  const a = analyzeMessage(req.interaction || req.kind !== 'message' ? '' : msg, ctx);
  if (a.kind === 'clarify') {
    const example = a.result.openingExample ? ` You can ask: “${a.result.openingExample}”` : '';
    yield step({ type: 'needs_clarification', requestId: rid, question: (a.result.clarifyQuestion ?? '') + example,
      assumptions: a.result.assumptions, options: ['Younger than me', 'Similar age', 'Older than me', 'Much older'] });
    return;
  }
  if (a.fix) yield addressCardStep(rid, a.fix, 0);

  const messages = req.kind === 'hint' ? [
    { role: 'system' as const, content: 'Return only JSON with a suggestions array of 1–2 short Vietnamese learner replies, each with text and English translation. Use the conversation and role provided. Do not invent address rules.' },
    { role: 'user' as const, content: JSON.stringify({ role: ctx.scenario.character.roleLabel, address: a.result, history: ctx.history.slice(-6) }) },
  ] : buildMessages({ scenario: ctx.scenario, profile: ctx.profile, result: a.result, history: ctx.history, userMessage: msg, interactive, uiLocale: req.uiLocale, opening: req.kind === 'open' });
  const orderIssue = (text: string) => ctx.scenario.id === 'market' ? marketIssue(text, ctx.history, msg) : null;
  const bankIssue = (text: string) => ctx.scenario.id === 'banking'
    ? bankingSpokenDocumentIssue(text) ?? bankingFeeIssue(text, ctx.history, msg) : null;
  const bankRecovery = ctx.scenario.id === 'banking' ? 'Keep the selected topic. For paperwork, offer a question to ask staff. Never name documents as necessary or list example or typical paperwork. Do not ask which documents the learner has. For fees, help phrase the fee question or say this exercise has no fee schedule. Use only numeric VND amounts the learner supplied for practice; selecting a fee topic and earlier assistant quotes supply no fee data. Do not replace an unsupported amount with a claim that the service is free. ' : '';
  const chars = messages.reduce((n, m) => n + m.content.length, 0);
  const outputLimit = opts.llm.maxTokens ?? (req.kind === 'hint' ? 400 : interactive ? 2400 : 220);
  const acquire = () => {
    if (!(opts.limiter?.tryAcquire() ?? true)) throw new LlmError('rate_limit', true, 429, opts.limiter?.retryAfterMs());
  };
  try {
    acquire();
    if (!(opts.budget?.tryReserve(chars + outputLimit * 4) ?? true)) throw new LlmError('daily_budget', false, 429);
    if (req.kind === 'hint') {
      let raw = '';
      for await (const delta of streamCompletion({ ...opts.llm, maxTokens: outputLimit }, messages, signal, opts.fetchImpl)) {
        raw += delta;
        if (raw.length > 4000) throw new LlmError('invalid_ui', true);
      }
      let suggestions: unknown;
      try { suggestions = JSON.parse(raw).suggestions; } catch { throw new LlmError('invalid_ui', true); }
      if (!Array.isArray(suggestions) || suggestions.length < 1 || suggestions.length > 2 ||
          !suggestions.every(s => s && typeof s.text === 'string' && s.text.trim().length > 0 && s.text.length <= 500 &&
            typeof s.translation === 'string' && s.translation.trim().length > 0 && s.translation.length <= 500)) {
        throw new LlmError('invalid_ui', true);
      }
      yield step({ type: 'ui_card', requestId: rid, card: { type: 'reply_suggestion',
        data: { suggestions: suggestions.map(({ text, translation }) => ({ text, translation })) } } });
      yield step({ type: 'done', requestId: rid });
      return;
    }
    let parser = new ReplyParser(); let userEn = ''; let vi = ''; let ui = ''; let uiTooLarge = false; let lastUiPulse = Date.now();
    const flushUserEn = function* (): Generator<PlanStep> {
      if (userEn.trim() && req.kind === 'message' && !req.interaction) yield step({ type: 'user_translation', requestId: rid, translation: userEn.trim() });
      userEn = '';
    };
    const handle = function* (pieces: ReturnType<ReplyParser['push']>): Generator<PlanStep> {
      for (const p of pieces) {
        if (p.section === 'ui') {
          if (ui.length + p.text.length > MAX_UI_CHARS) uiTooLarge = true;
          if (!uiTooLarge) ui += p.text;
          if (Date.now() - lastUiPulse >= 1000) {
            lastUiPulse = Date.now();
            yield step({ type: 'text_delta', requestId: rid, partId: 'p1', text: '' });
          }
          continue; // Never leak partial JSON into dialogue/translation.
        }
        if (p.section === 'user_en') { userEn += p.text; continue; }
        yield* flushUserEn();
        if (p.section === 'vi') { vi += p.text; yield step({ type: 'text_delta', requestId: rid, partId: 'p1', text: p.text }); }
        else yield step({ type: 'text_delta', requestId: rid, partId: 'p1', text: '', translation: p.text });
      }
    };
    let qualityReason = '';
    let recovery: 'empty' | 'network' | 'quality' = 'empty';
    for (let attempt = 0; attempt < 2; attempt++) {
      const attemptMessages = dialogueRecoveryMessages({ attempt, recovery, qualityReason, scenarioId: ctx.scenario.id, bankRecovery, messages });
      if (attempt) {
        acquire();
        if (!(opts.budget?.tryReserve(attemptMessages.reduce((sum, m) => sum + m.content.length, 0) + outputLimit * 4) ?? true)) throw new LlmError('daily_budget', false, 429);
        parser = new ReplyParser(); userEn = ''; vi = ''; ui = ''; uiTooLarge = false;
      }
      let pending: PlanStep[] = []; let released = false;
      const emit = function* (pieces: ReturnType<ReplyParser['push']>, complete = false): Generator<PlanStep> {
        for (const event of handle(pieces)) pending.push(event);
        if (vi.length > 4000) throw new LlmError('dialogue_quality', true);
        if (vi.trim() && (released || parser.viCompleted > 0 || complete)) {
          qualityReason = dialogueIssue(vi, ctx.history, msg) ?? orderIssue(vi) ?? bankIssue(vi) ?? (changedQuote(vi, ctx.history, msg) ? 'changed_quote' : '');
          if (qualityReason) throw new LlmError('dialogue_quality', true);
          released = true; yield* pending; pending = [];
        }
      };
      try {
        for await (const delta of streamCompletion({ ...opts.llm, maxTokens: outputLimit }, attemptMessages, signal, opts.fetchImpl)) yield* emit(parser.push(delta));
        yield* emit(parser.end(), true);
      } catch (err) {
        if (attempt === 0 && !released && !signal?.aborted && err instanceof LlmError && err.code === 'dialogue_quality') {
          recovery = 'quality'; console.info('[facade] LLM recovery: dialogue_quality'); continue;
        }
        if (attempt === 0 && !vi.trim() && !signal?.aborted && err instanceof LlmError &&
            (err.code === 'network' || (interactive && err.code === 'interrupted'))) {
          recovery = 'network';
          console.info(`[facade] LLM recovery: ${err.code}_before_dialogue`);
          await new Promise<void>((resolve) => {
            const finish = () => { clearTimeout(timer); signal?.removeEventListener('abort', finish); resolve(); };
            const timer = setTimeout(finish, 750);
            signal?.addEventListener('abort', finish, { once: true });
            if (signal?.aborted) finish();
          });
          if (signal?.aborted) return;
          continue;
        }
        if (!signal?.aborted && !released && vi.trim() && !dialogueIssue(vi, ctx.history, msg) && !changedQuote(vi, ctx.history, msg) && !orderIssue(vi) && !bankIssue(vi)) yield* emit([], true);
        throw err;
      }
      if (signal?.aborted) return;
      if (vi.trim()) { yield* flushUserEn(); break; }
    }
    if (signal?.aborted) return;
    if (!vi.trim()) throw new LlmError('empty', true);
    const note = culturalNoteStep(req, ctx);
    if (note) yield note;
    let hasForm = false;
    if (interactive && parser.uiStarted > 0) {
      for await (const item of generatedUi({ req, ctx, opts, signal, parser, ui, uiTooLarge, msg, vi, outputLimit, orderIssue, bankRecovery, acquire, messages })) {
        if (item.event.type === 'ui_card' && item.event.card.type === 'scenario_form') hasForm = true;
        yield item;
      }
      if (signal?.aborted) return;
    }
    let suggestionsShown = false;
    if (interactive && req.replySuggestions && !hasForm) {
      // Suggestions are the guaranteed interactive surface: retry once on provider/parse failure.
      const ask = () => fallbackSuggestions({ ctx, opts, signal, msg, vi, acquire, addressing: a.result });
      const suggestions = (await ask()) ?? (signal?.aborted ? null : await ask());
      if (signal?.aborted) return;
      if (suggestions) { suggestionsShown = true; yield step({ type: 'ui_card', requestId: rid, card: { type: 'reply_suggestion', data: { suggestions } } }); }
    }
    // Last resort: every interactive turn gets a registry-validated form, never raw model output.
    if (interactive && !hasForm && !suggestionsShown) {
      yield step({ type: 'ui_card', requestId: rid, card: { type: 'scenario_form', data: guaranteedForm(req.uiLocale) } });
    }
    yield step({ type: 'done', requestId: rid });
  } catch (err) {
    if (signal?.aborted) return;
    const e = err instanceof LlmError ? err : new LlmError('internal', true);
    if (e.code === 'http_429') opts.limiter?.blockFor(e.retryAfterMs ?? 60000);
    console.error(`[facade] LLM lỗi: ${e.code}`);
    yield step({ type: 'error', requestId: rid, error: { message: e.publicMessage(), retryable: e.retryable } });
  }
}
