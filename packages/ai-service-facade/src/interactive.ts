import { scenarioFieldUsesArray, validateScenarioForm, validScenarioFieldValue } from '@app/shared-types';
import type { FormInteraction, FormValue, ScenarioFormData } from '@app/shared-types';

export const MAX_UI_CHARS = 12_000;

/** LLM chooses content; Facade supplies identity. No scenario templates here. */
export function parseGeneratedForm(json: string): ScenarioFormData | null {
  if (json.length > MAX_UI_CHARS) return null;
  try {
    const value: unknown = JSON.parse(json);
    if (!value || typeof value !== 'object' || Array.isArray(value) || 'formId' in value) return null;
    const candidate = { ...value, formId: globalThis.crypto.randomUUID() };
    return validateScenarioForm(candidate) ? candidate : null;
  } catch { return null; }
}

/** App-authored, scenario-neutral form used only when the model and suggestion paths yield no UI. No address terms or cultural claims. */
export function guaranteedForm(locale?: 'vi'): ScenarioFormData {
  const vi = locale === 'vi';
  const form = {
    formId: globalThis.crypto.randomUUID(),
    title: vi ? 'Bạn muốn làm gì tiếp theo?' : 'What would you like to do next?',
    description: vi ? 'Chọn một hướng để tiếp tục cuộc trò chuyện.' : 'Pick a direction to continue the conversation.',
    submitLabel: vi ? 'Tiếp tục' : 'Continue',
    purpose: 'practice',
    fields: [{ id: 'next_step', label: vi ? 'Bước tiếp theo' : 'Next step', kind: 'choice', required: true,
      options: vi
        ? ['Trả lời và tiếp tục', 'Nhờ nói chậm hơn', 'Nhờ giải thích câu vừa rồi', 'Xin gợi ý câu trả lời']
        : ['Reply and continue', 'Ask to speak slower', 'Ask to explain the last line', 'Ask for a reply suggestion'] }],
  };
  return form as ScenarioFormData;
}

export function validInteraction(form: ScenarioFormData, value: FormInteraction): boolean {
  return form.formId === value.formId && Object.keys(value.values).every((key) => form.fields.some((f) => f.id === key)) &&
    form.fields.every(f => validScenarioFieldValue(f, value.values[f.id] ?? (scenarioFieldUsesArray(f.kind) ? [] : '')));
}

/** Include the question and labels, not only opaque IDs; input stays in role user. */
export function interactionMessage(form: ScenarioFormData, values: Record<string, FormValue>): string {
  return JSON.stringify({ type: 'ui_response', question: form.title, context: form.description,
    answers: form.fields.map((f) => ({ field: f.id, question: f.label, value: values[f.id] ?? (scenarioFieldUsesArray(f.kind) ? [] : ''), ...(f.kind === 'number' && f.unit ? { unit: f.unit } : {}),
      ...(['compose', 'sequence', 'revise'].includes(f.kind) ? { kind: f.kind } : {}) })) });
}
