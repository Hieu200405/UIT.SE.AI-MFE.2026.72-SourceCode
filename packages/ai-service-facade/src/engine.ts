import type { ChatRequest, StreamEvent } from '@app/shared-types';
import { LlmError, streamCompletion } from './llm.ts';
import type { DailyBudget, LlmConfig, RateLimiter } from './llm.ts';
import { addressCardStep, analyzeMessage, culturalNoteStep, planTurn, scriptedReplySteps } from './mock-llm.ts';
import type { PlanStep, TurnContext } from './mock-llm.ts';
import { buildMessages } from './prompt.ts';
import type { HistoryItem } from './prompt.ts';
import { ReplyParser } from './reply-parser.ts';
import { MAX_UI_CHARS, parseGeneratedForm } from './interactive.ts';
import { dialogueIssue, uiConversationIssue } from './dialogue-quality.ts';
import { changedQuote, uiNeedsEnglish, marketIssue, bankingFeeIssue, bankingFormFeeIssue, bankingDocumentIssue, bankingSpokenDocumentIssue, bankingPaperworkPractice, bankingPaperworkOptions } from './response-quality.ts';

export interface EngineOptions {
  llm?: LlmConfig; limiter?: RateLimiter; budget?: DailyBudget;
  uiAudit?: boolean;
  fallback?: 'error' | 'mock';
  fetchImpl?: typeof fetch;
}
export interface EngineContext extends TurnContext { history: HistoryItem[]; notesShown: Set<string> }
const step = (event: StreamEvent, delayMs = 0): PlanStep => ({ event, delayMs });

/** LLM chooses optional UI from conversation. Rules/cultural content remain app-controlled. */
export async function* runTurn(req: ChatRequest, ctx: EngineContext, opts: EngineOptions, signal?: AbortSignal): AsyncGenerator<PlanStep> {
  const rid = req.requestId;
  const interactive = req.interactive === true;
  if (!opts.llm || req.kind === 'hint' || (req.kind === 'open' && !interactive)) { yield* planTurn(req, ctx); return; }
  const msg = req.kind === 'open'
    ? `Open this conversation in character as the ${ctx.scenario.character.roleLabel}. Greet the learner from your own role. Decide whether a helpful interaction is needed now.`
    : (req.message ?? '').trim();
  // Form selections are metadata, not a Vietnamese utterance to correct or a dev command.
  const a = analyzeMessage(req.interaction || req.kind === 'open' ? '' : msg, ctx);
  if (a.kind !== 'normal') { yield* planTurn(req, ctx); return; }
  if (a.fix) yield addressCardStep(rid, a.fix, 0);

  const messages = buildMessages({ scenario: ctx.scenario, profile: ctx.profile, result: a.result, history: ctx.history, userMessage: msg, interactive, uiLocale: req.uiLocale, opening: req.kind === 'open' });
  const orderIssue = (text: string) => ctx.scenario.id === 'market' ? marketIssue(text, ctx.history, msg) : null;
  const bankIssue = (text: string) => ctx.scenario.id === 'banking'
    ? bankingSpokenDocumentIssue(text) ?? bankingFeeIssue(text, ctx.history, msg) : null;
  const bankRecovery = ctx.scenario.id === 'banking' ? 'Keep the selected topic. For paperwork, offer a question to ask staff. Never name documents as necessary or list example or typical paperwork. Do not ask which documents the learner has. For fees, help phrase the fee question or say this exercise has no fee schedule. Use only numeric VND amounts the learner supplied for practice; selecting a fee topic and earlier assistant quotes supply no fee data. Do not replace an unsupported amount with a claim that the service is free. ' : '';
  const chars = messages.reduce((n, m) => n + m.content.length, 0);
  const outputLimit = opts.llm.maxTokens ?? (interactive ? 2400 : 220);
  let started = false;
  const acquire = () => {
    if (!(opts.limiter?.tryAcquire() ?? true)) throw new LlmError('rate_limit', true, 429, opts.limiter?.retryAfterMs());
  };
  try {
    acquire();
    if (!(opts.budget?.tryReserve(chars + outputLimit * 4) ?? true)) throw new LlmError('daily_budget', false, 429);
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
        if (p.section === 'vi') { started = true; vi += p.text; yield step({ type: 'text_delta', requestId: rid, partId: 'p1', text: p.text }); }
        else yield step({ type: 'text_delta', requestId: rid, partId: 'p1', text: '', translation: p.text });
      }
    };
    let qualityReason = '';
    let recovery: 'empty' | 'network' | 'quality' = 'empty';
    for (let attempt = 0; attempt < 2; attempt++) {
      const attemptMessages = attempt && recovery !== 'network' ? [...messages, { role: 'user' as const, content: recovery === 'quality'
        ? `Previous issue: ${qualityReason}. ` +
          (ctx.scenario.id === 'market' ? 'Keep the exact requested weight: một ký = one kilogram, never one fruit; nửa ký = 500 grams. A bag request does not accept a bag fee: do not invent or add one. Preserve the prior unit price and recalculate only for an explicitly changed quantity. ' : '') +
          bankRecovery +
          'Do not ask a payment question or generate payment UI unless I explicitly asked how I can pay. Do not re-ask a recent question or a detail I just supplied. Avoid administrative confirmations such as ghi nhận and corporate closings such as Rất vui được phục vụ, hân hạnh, cảm ơn sự tin tưởng. If I am saying goodbye, end briefly in character without a question or UI; use a complete farewell phrase, not a bare address term plus nhé (such as Cháu nhé); only refer to a next step actually agreed in the conversation. Prefer answering my last point with a short statement; no closing question is required. ' + 'Rewrite the reply to my last message. Your previous attempt failed dialogue quality: use only the Latin-based Vietnamese alphabet, do not mix other writing systems, and do not repeat a generic anything-else question from recent replies. Answer directly in one or two short sentences, preserving agreed facts and address terms. Do not change the previously quoted price when the learner only asks for the total. If several items were ordered, compute quantity times each agreed unit price and sum; never invent a surcharge. Return <vi>Vietnamese reply</vi><en>English translation</en> and optional valid <ui>JSON</ui>; do not discuss the correction.'
        : 'The previous generation contained no spoken reply. Answer the last learner message or submitted choices now. Begin with <vi>one short Vietnamese in-character reply</vi><en>its English translation</en>. Only then optionally append a valid <ui> block. Do not output UI alone.' }] : messages;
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
    if (interactive && parser.uiStarted > 0) {
      const paperworkPractice = ctx.scenario.id === 'banking' && !req.interaction && bankingPaperworkPractice(msg);
      const paperworkIssue = (candidate: NonNullable<ReturnType<typeof parseGeneratedForm>>) => {
        const checklist = bankingDocumentIssue(candidate);
        if (checklist || !paperworkPractice) return checklist;
        const [field] = candidate.fields;
        return candidate.fields.length === 1 && ['choice', 'select', 'multi_choice'].includes(field.kind) && field.options &&
          bankingPaperworkOptions(field.options, msg) ? null : 'banking_paperwork_options';
      };
      const complete = !uiTooLarge && parser.uiStarted === 1 && parser.uiCompleted === 1;
      let form = complete ? parseGeneratedForm(ui) : null;
      const formIssue = (candidate: NonNullable<ReturnType<typeof parseGeneratedForm>>) =>
        (ctx.scenario.id === 'banking' ? paperworkIssue(candidate) : null) ??
        (req.uiLocale !== 'vi' && uiNeedsEnglish(candidate, ctx.history) ? 'ui_language' :
          uiConversationIssue(candidate, ctx.history, msg) ??
          orderIssue([candidate.description, ...(candidate.summary ?? []).map(r => r.label + ': ' + r.value)].join('\n')) ??
          (ctx.scenario.id === 'banking' ? bankingFormFeeIssue(candidate, ctx.history, msg) : null));
      const uiIssue = form ? formIssue(form) : 'ui_schema';
      if (uiIssue) form = null;
      let intentionalNull = complete && ui.trim() === 'null';
      const firstPass = Boolean(form);
      const attempted = !intentionalNull;
      let repairFailure: string | undefined;
      if (!form && !intentionalNull && !uiTooLarge) {
        // One bounded schema repair through the same provider, subject to the same budgets.
        const paperwork = uiIssue === 'banking_document_checklist' || paperworkPractice;
        const schemaRepair = uiIssue === 'ui_schema';
        const repairLimit = paperwork ? Math.min(800, outputLimit) : schemaRepair ? Math.min(1200, outputLimit) : outputLimit;
        const repairMessages = paperwork ? [
          { role: 'system' as const, content: 'Return one JSON practice card, or null if the learner changes topic or is ending the conversation. English labels. Exactly one choice field with two distinct full Vietnamese questions ending in ?. Each option asks what paperwork to prepare or where to confirm the paperwork for the same service, and explicitly names both giấy tờ or hồ sơ and that service. For account opening, follow this JSON example, varying the wording naturally: {"title":"Choose a practice question","description":"Pick a question to ask the teller.","submitLabel":"Practise","fields":[{"id":"question","label":"Practice question","kind":"choice","required":true,"options":["Tôi cần chuẩn bị giấy tờ gì để mở tài khoản ạ?","Tôi có thể xem hướng dẫn về hồ sơ mở tài khoản ở đâu ạ?"]}]}. Keep the learner’s service. Omit extra keys, document lists, fees, online opening, and markdown.' },
          { role: 'user' as const, content: `Detected issue: ${uiIssue}. Every option must explicitly name giấy tờ or hồ sơ and the service the learner is asking about, such as mở tài khoản. Keep all options about paperwork for that service. ` + JSON.stringify({ learner: msg, spokenReply: vi }) },
        ] : schemaRepair ? [
          { role: 'system' as const, content: 'Repair one optional, non-executable language practice card. Return one raw JSON object or null. No prose, tags, markdown, explanations, or duplicate cards. ROLE: ' + ctx.scenario.character.roleLabel + '. Use English labels and directions. Keep Vietnamese phrases to practise. Preserve the learner’s chosen topic, agreed values and useful control kind. No real transactions, sensitive data or authoritative requirements.' },
          { role: 'user' as const, content: 'Detected issue: ui_schema. ROOT KEYS ONLY: title, description, submitLabel, fields, purpose, summary. Prefer the first four for repair. Never generate formId. Move useful root helpText into the relevant fields entry, or omit it. Use a simple card with 1–5 fields {id,label,kind,required}; id is lowercase snake_case. Choice, select, multi_choice, compose and sequence need 2–8 distinct string options. Number needs min, max, step and can have unit. Revise needs a string draft and 1–3 distinct string suggestions; no options. Text and textarea need no extra keys. Omit presentation, optionDetails and other optional decorations. Do not re-ask for an answered choice or payment. If no card fits, return null. For topic choice, follow this shape using options from the conversation: {"title":"Choose a topic","description":"Pick a question to practise.","submitLabel":"Use topic","fields":[{"id":"topic","label":"Topic","kind":"choice","required":true,"options":["Opening hours","Location"]}]}. ' +
            (ctx.scenario.id === 'market' ? 'Keep the requested weight and omit any unaccepted bag fee. ' : '') + bankRecovery +
            JSON.stringify({ learner: msg, spokenReply: vi, proposedCard: ui.slice(0, 4000) }) },
        ] : [...messages,
          { role: 'assistant' as const, content: `<vi>${vi}</vi><ui>${ui}</ui>` },
          { role: 'user' as const, content: `Detected issue: ${uiIssue}. ` +
            (ctx.scenario.id === 'market' ? 'Keep the requested weight unchanged, never substitute a fruit count for kg. Do not add an unaccepted bag fee to summaries or totals. ' : '') +
            bankRecovery +
            'Your UI failed schema, language or conversation validation. Do not ask for payment unless the last learner message explicitly asks how to pay. If the learner clearly says goodbye, return null. Never ask again for a choice just submitted or a question asked recently; if no new input is needed return null. Return ONLY a corrected JSON object matching the UI schema above, no tags or markdown. Keep the question and choices only if they are still needed; otherwise return null. Translate ALL titles, descriptions, labels, badges and fact label/value text into English. Preserve Vietnamese option names and exact option strings. ' +
            (['market', 'street_food'].includes(ctx.scenario.id) ? 'For example, Noodles mềm becomes Soft noodles and Ăn trong bát becomes Served in a bowl. ' : '') +
            'For revise, keep draft as one string and suggestions as 1–3 distinct strings inside the field, without options. Compose and sequence use only options and the standard field keys. ' +
            'Preserve agreed prices and choices. Use 1-5 fields, choice/select options must be strings. ROOT KEYS ONLY: title, description, submitLabel, fields, purpose, summary. Never generate formId. Move useful root helpText into the relevant fields entry, or omit it; helpText is never a root property. optionDetails belongs inside a choice or multi_choice field, never at the root. Omit optional metadata if uncertain. If no input is useful, return null. Do not repeat dialogue.' }];
        if (req.uiLocale === 'vi') {
          repairMessages.push({ role: 'user', content: 'UI locale vi overrides the examples and earlier language directions. Write visible card content in natural Vietnamese. Keep schema keys, enum values, agreed data and exact values already selected by the learner.' });
        }
        const repairChars = repairMessages.reduce((n, m) => n + m.content.length, 0);
        let repaired = '';
        try {
          acquire();
          if (!(opts.budget?.tryReserve(repairChars + repairLimit * 4) ?? true)) throw new LlmError('daily_budget', false, 429);
          console.info(`[facade] UI repair: ${uiIssue}`);
          for await (const delta of streamCompletion({ ...opts.llm, maxTokens: repairLimit, ...(paperwork || schemaRepair ? { temperature: 0.2 } : {}) }, repairMessages, signal, opts.fetchImpl)) {
            repaired += delta;
            if (repaired.length > MAX_UI_CHARS) throw new LlmError('invalid_ui', true);
          }
        } catch (error) {
          if (signal?.aborted) return;
          if (!(error instanceof LlmError)) throw error;
          if (error.code === 'http_429') opts.limiter?.blockFor(error.retryAfterMs ?? 60000);
          repairFailure = error.code;
          repaired = '';
          console.info(`[facade] UI repair failed: ${error.code}`);
        }
        if (signal?.aborted) return;
        form = parseGeneratedForm(repaired);
        const repairedIssue = form ? formIssue(form) : (repaired.trim() === 'null' ? null : 'ui_schema');
        if (repairedIssue && !repairFailure) {
          repairFailure = repairedIssue;
          console.info(`[facade] UI rejected: ${repairedIssue}`);
        }
        if (repairedIssue) form = null;
        intentionalNull = repaired.trim() === 'null';
      }
      if (attempted && opts.uiAudit) {
        console.info('[facade] UI audit ' + JSON.stringify({ requestId: rid, initial: firstPass ? 'valid' : uiIssue, final: form ? 'valid' : 'omitted', repairFailure }));
      }
      if (form) yield step({ type: 'ui_card', requestId: rid, card: { type: 'scenario_form', data: form } });
      else if (!intentionalNull) {
        yield step({ type: 'text_delta', requestId: rid, partId: 'ui-fallback', text: 'The interactive question could not be displayed. You can continue in the chat.' });
      }
    }
    yield step({ type: 'done', requestId: rid });
  } catch (err) {
    if (signal?.aborted) return;
    const e = err instanceof LlmError ? err : new LlmError('internal', true);
    if (e.code === 'http_429') opts.limiter?.blockFor(e.retryAfterMs ?? 60000);
    console.error(`[facade] LLM lỗi: ${e.code}`);
    if (!started && opts.fallback === 'mock') {
      if (interactive) yield step({ type: 'text_delta', requestId: rid, partId: 'fallback-mode', text: 'The AI service is unavailable. This is a sample scripted reply; interactive questions are unavailable for this turn.' });
      yield* scriptedReplySteps(req, ctx); return;
    }
    yield step({ type: 'error', requestId: rid, error: { message: e.publicMessage(), retryable: e.retryable } });
  }
}
