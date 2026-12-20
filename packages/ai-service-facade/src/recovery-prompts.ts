import type { ChatRequest } from '@app/shared-types';
import type { EngineContext } from './engine.ts';
import type { LlmMessage } from './llm.ts';

export function dialogueRecoveryMessages({ attempt, recovery, qualityReason, scenarioId, bankRecovery, messages }: {
  attempt: number; recovery: 'empty' | 'network' | 'quality'; qualityReason: string;
  scenarioId: string; bankRecovery: string; messages: LlmMessage[];
}): LlmMessage[] {
  return attempt && recovery !== 'network' ? [...messages, { role: 'user' as const, content: recovery === 'quality'
        ? `Previous issue: ${qualityReason}. ` +
          (scenarioId === 'market' ? 'Keep the exact requested weight: một ký = one kilogram, never one fruit; nửa ký = 500 grams. A bag request does not accept a bag fee: do not invent or add one. Preserve the prior unit price and recalculate only for an explicitly changed quantity. ' : '') +
          bankRecovery +
          "Do not ask a payment question or generate payment UI unless I explicitly asked how I can pay. Do not re-ask a recent " +
            "question or a detail I just supplied. Avoid administrative confirmations such as ghi nhận and corporate closings such as " +
            "Rất vui được phục vụ, hân hạnh, cảm ơn sự tin tưởng. If I am saying goodbye, end briefly in character without a question " +
            "or UI; use a complete farewell phrase, not a bare address term plus nhé (such as Cháu nhé); only refer to a next step " +
            "actually agreed in the conversation. Prefer answering my last point with a short statement; no closing question is " +
            "required. " + "Rewrite the reply to my last message. Your previous attempt failed dialogue quality: use only the Latin-based Vietnamese " +
            "alphabet, do not mix other writing systems, and do not repeat a generic anything-else question from recent replies. " +
            "Answer directly in one or two short sentences, preserving agreed facts and address terms. Do not change the previously " +
            "quoted price when the learner only asks for the total. If several items were ordered, compute quantity times each agreed " +
            "unit price and sum; never invent a surcharge. Return <vi>Vietnamese reply</vi><en>English translation</en> and optional " +
            "valid <ui>JSON</ui>; do not discuss the correction."
        : 'The previous generation contained no spoken reply. Answer the last learner message or submitted choices now. Begin with <vi>one short Vietnamese in-character reply</vi><en>its English translation</en>. Only then optionally append a valid <ui> block. Do not output UI alone.' }] : messages;
}

export function uiRepairMessages({ req, ctx, msg, vi, ui, uiIssue, paperwork, schemaRepair, bankRecovery, messages }: {
  req: ChatRequest; ctx: EngineContext; msg: string; vi: string; ui: string; uiIssue: string | null;
  paperwork: boolean; schemaRepair: boolean; bankRecovery: string; messages: LlmMessage[];
}): LlmMessage[] {
  const repairMessages: LlmMessage[] = paperwork ? [
          { role: 'system' as const, content: "Return one JSON practice card, or null if the learner changes topic or is ending the conversation. English labels. " +
            "Exactly one choice field with two distinct full Vietnamese questions ending in ?. Each option asks what paperwork to " +
            "prepare or where to confirm the paperwork for the same service, and explicitly names both giấy tờ or hồ sơ and that " +
            "service. For account opening, follow this JSON example, varying the wording naturally: {\"title\":\"Choose a practice " +
            "question\",\"description\":\"Pick a question to ask the teller.\",\"submitLabel\":\"Practise\",\"fields\":[{\"id\":\"question\",\"label\"" +
            ":\"Practice question\",\"kind\":\"choice\",\"required\":true,\"options\":[\"Tôi cần chuẩn bị giấy tờ gì để mở tài khoản ạ?\",\"Tôi có " +
            "thể xem hướng dẫn về hồ sơ mở tài khoản ở đâu ạ?\"]}]}. Keep the learner’s service. Omit extra keys, document lists, " +
            "fees, online opening, and markdown." },
          { role: 'user' as const, content: `Detected issue: ${uiIssue}. Every option must explicitly name giấy tờ or hồ sơ and the service the learner is asking about, such as mở tài khoản. Keep all options about paperwork for that service. ` + JSON.stringify({ learner: msg, spokenReply: vi }) },
        ] : schemaRepair ? [
          { role: 'system' as const, content: 'Repair one optional, non-executable language practice card. Return one raw JSON object or null. No prose, tags, markdown, explanations, or duplicate cards. ROLE: ' + ctx.scenario.character.roleLabel + '. Use English labels and directions. Keep Vietnamese phrases to practise. Preserve the learner’s chosen topic, agreed values and useful control kind. No real transactions, sensitive data or authoritative requirements.' },
          { role: 'user' as const, content: "Detected issue: ui_schema. ROOT KEYS ONLY: title, description, submitLabel, fields, purpose, summary. Prefer the first " +
            "four for repair. Never generate formId. Move useful root helpText into the relevant fields entry, or omit it. Use a " +
            "simple card with 1–5 fields {id,label,kind,required}; id is lowercase snake_case. Choice, select, multi_choice, compose " +
            "and sequence need 2–8 distinct string options. Number needs min, max, step and can have unit. Revise needs a string " +
            "draft and 1–3 distinct string suggestions; no options. Text and textarea need no extra keys. Omit presentation, " +
            "optionDetails and other optional decorations. Do not re-ask for an answered choice or payment. If no card fits, return " +
            "null. For topic choice, follow this shape using options from the conversation: {\"title\":\"Choose a " +
            "topic\",\"description\":\"Pick a question to practise.\",\"submitLabel\":\"Use " +
            "topic\",\"fields\":[{\"id\":\"topic\",\"label\":\"Topic\",\"kind\":\"choice\",\"required\":true,\"options\":[\"Opening " +
            "hours\",\"Location\"]}]}. " +
            (ctx.scenario.id === 'market' ? 'Keep the requested weight and omit any unaccepted bag fee. ' : '') + bankRecovery +
            JSON.stringify({ learner: msg, spokenReply: vi, proposedCard: ui.slice(0, 4000) }) },
        ] : [...messages,
          { role: 'assistant' as const, content: `<vi>${vi}</vi><ui>${ui}</ui>` },
          { role: 'user' as const, content: `Detected issue: ${uiIssue}. ` +
            (ctx.scenario.id === 'market' ? 'Keep the requested weight unchanged, never substitute a fruit count for kg. Do not add an unaccepted bag fee to summaries or totals. ' : '') +
            bankRecovery +
            "Your UI failed schema, language or conversation validation. Do not ask for payment unless the last learner message " +
            "explicitly asks how to pay. If the learner clearly says goodbye, return null. Never ask again for a choice just " +
            "submitted or a question asked recently; if no new input is needed return null. Return ONLY a corrected JSON object " +
            "matching the UI schema above, no tags or markdown. Keep the question and choices only if they are still needed; " +
            "otherwise return null. Translate ALL titles, descriptions, labels, badges and fact label/value text into English. " +
            "Preserve Vietnamese option names and exact option strings. " +
            (['market', 'street_food'].includes(ctx.scenario.id) ? 'For example, Noodles mềm becomes Soft noodles and Ăn trong bát becomes Served in a bowl. ' : '') +
            'For revise, keep draft as one string and suggestions as 1–3 distinct strings inside the field, without options. Compose and sequence use only options and the standard field keys. ' +
            "Preserve agreed prices and choices. Use 1-5 fields, choice/select options must be strings. ROOT KEYS ONLY: title, " +
            "description, submitLabel, fields, purpose, summary. Never generate formId. Move useful root helpText into the relevant " +
            "fields entry, or omit it; helpText is never a root property. optionDetails belongs inside a choice or multi_choice " +
            "field, never at the root. Omit optional metadata if uncertain. If no input is useful, return null. Do not repeat " +
            "dialogue." }];
  if (req.uiLocale === 'vi') {
    repairMessages.push({ role: 'user', content: 'UI locale vi overrides the examples and earlier language directions. Write visible card content in natural Vietnamese. Keep schema keys, enum values, agreed data and exact values already selected by the learner.' });
  }
  return repairMessages;
}
