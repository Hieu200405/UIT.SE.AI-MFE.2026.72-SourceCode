import { uiRepairMessages } from './recovery-prompts.ts';
import type { ChatRequest, StreamEvent } from '@app/shared-types';
import type { EngineContext, EngineOptions } from './engine.ts';
import type { PlanStep } from './turn-context.ts';
import { LlmError, streamCompletion } from './llm.ts';
import type { LlmMessage } from './llm.ts';
import { MAX_UI_CHARS, parseGeneratedForm } from './interactive.ts';
import { uiConversationIssue } from './dialogue-quality.ts';
import { uiNeedsEnglish, bankingFormFeeIssue, bankingDocumentIssue, bankingPaperworkPractice, bankingPaperworkOptions } from './response-quality.ts';

const step = (event: StreamEvent, delayMs = 0): PlanStep => ({ event, delayMs });

export async function* generatedUi({ req, ctx, opts, signal, parser, ui, uiTooLarge, msg, vi, outputLimit, orderIssue, bankRecovery, acquire, messages }: {
  req: ChatRequest; ctx: EngineContext; opts: EngineOptions; signal?: AbortSignal;
  parser: { uiStarted: number; uiCompleted: number }; ui: string; uiTooLarge: boolean;
  msg: string; vi: string; outputLimit: number; orderIssue: (text: string) => string | null;
  bankRecovery: string; acquire: () => void; messages: LlmMessage[];
}): AsyncGenerator<PlanStep> {
  const rid = req.requestId;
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
    const repairMessages = uiRepairMessages({ req, ctx, msg, vi, ui, uiIssue, paperwork, schemaRepair, bankRecovery, messages });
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
