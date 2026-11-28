import type { ScenarioFormData } from '@app/shared-types';
import type { HistoryItem } from './prompt.ts';

export type DialogueIssue = 'mixed_script' | 'repeated_closer' | 'too_long' | 'unsolicited_payment' | 'repeated_question' | 'answered_question' | 'administrative_tone' | 'formulaic_closing' | 'closing_reopens' | 'incomplete_closing';
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
const repeatRequest = (s: string) => /^(?:(?:please|can you|could you)\s+)?(?:repeat|say that again)\b|^(?:bạn\s+)?(?:nhắc|nói|hỏi)\s+lại/iu.test(s.trim());
// Preserve Vietnamese accents: "thấy" (feel/see) is not "thay" (change).
const topicShift = (s: string) => /(?:^|\s)(?:đổi|thay)(?=\s|[.!?,]|$)/iu.test(s.normalize('NFC')) || /\b(?:change|instead)\b|^(?:con\s+.{2,80}\s+thi\b|what about\b|now about\b|another topic\b)/.test(fold(s.trim()));
// Showing choices again is useful when explicitly requested; unsolicited repeats stay blocked.
const requestsChoices = (s: string) => /^(?:(?:please|can you|could you)\s+)?(?:help me (?:choose|decide)\b|show (?:me )?(?:these |the )?(?:practice )?(?:choices|options)\b)|^(?:hay )?giup (?:minh|toi|em|chau) chon\b/.test(fold(s.trim()));
const normalize = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const closers = new Set(['bạn còn muốn gì nữa không', 'bạn còn muốn gì thêm không', 'bạn muốn gì thêm không', 'bạn còn cần gì nữa không', 'còn gì nữa không', 'bạn còn cần gì thêm không']);
const hasCloser = (text: string) => (text.match(/[^.!?\n]+\?/gu) ?? []).some((q) => closers.has(normalize(q)));

/** Narrow quality gate, not a grammar/culture evaluator. No rewriting or guessed facts. */
export function dialogueIssue(text: string, history: HistoryItem[], userMessage: string): DialogueIssue | null {
  if (text.length > 4000) return 'too_long';
  if ([...text].some((char) => /\p{L}/u.test(char) && !/\p{Script=Latin}/u.test(char))) return 'mixed_script';
  if (repeatRequest(userMessage)) return null;
  if (/rat (?:vui|han hanh).*phuc vu|(?:vinh hanh|han hanh) duoc|cam on.*(?:su tin tuong|da tin tuong|da lua chon)|chuc.*trai nghiem tuyet voi|luon san sang (?:ho tro|phuc vu)/.test(fold(text))) return 'formulaic_closing';
  if (isFarewell(userMessage) && /^(?:bac|chu|co|anh|chi|em|chau|ban|ong|ba) nhe(?:[,!.]|$)/.test(fold(text).trim())) return 'incomplete_closing';
  if (isFarewell(userMessage) && /[?？]/u.test(text)) return 'closing_reopens';
  if (paymentQuestion(text) && !asksPaymentMethod(userMessage)) return 'unsolicited_payment';
  if (/\b(?:minh|toi) (?:da )?(?:ghi nhan|cap nhat yeu cau)\b/.test(fold(text))) return 'administrative_tone';
  const recent = history.filter((h) => h.role === 'assistant').slice(-3);
  if (hasCloser(text) && recent.some((h) => hasCloser(h.text.split('\nInteractive question:')[0]))) return 'repeated_closer';
  const questions = text.match(/[^.!?\n]+\?/gu) ?? [];
  for (const question of questions) {
    if (!topicShift(userMessage) && recent.some(h => (h.text.split('\nInteractive question:')[0].match(/[^.!?\n]+\?/gu) ?? []).some(q => normalize(q) === normalize(question)))) return 'repeated_question';
    if (answeredTopic(question, userMessage)) return 'answered_question';
  }
  return null;
}

export function isFarewell(message: string): boolean {
  return /(?:tam biet|hen gap lai(?: nhe)?|lan sau (?:minh|toi|chau|em) (?:se )?(?:quay lai|ghe lai)|(?:minh|toi|chau|em) (?:ve|di) truoc(?: nhe)?|goodbye|bye|see you(?: later| tomorrow)?)[.!\s]*$/iu.test(fold(message));
}

/** Payment methods are distinct from banking services that mention cash/cards. */
function bankingServiceContext(text: string): boolean {
  const t = fold(text);
  const service = /cash withdrawal|withdraw(?:al)?|rut tien|open(?:ing)? (?:an? )?account|mo tai khoan|card services|lam the|dich vu ngan hang/.test(t);
  const method = /payment method|pay by|how.{0,20}pay|phuong thuc|tra (?:tien )?bang|thanh toan (?:bang|the nao|cach nao)/.test(t);
  return service && !method;
}

export function asksPaymentMethod(message: string): boolean {
  // Keep accents here: dùng (use) is not đừng (do not).
  const original = message.normalize('NFC').toLowerCase();
  if (/(?:đừng|không)\s+(?:hỏi|nhắc)|\b(?:don't|do not|stop)\s+(?:ask|asking|mention|mentioning)\b/.test(original)) return false;
  const m = fold(message);
  if (bankingServiceContext(message)) return false;
  return /(?:tra|thanh toan).*(?:cach nao|the nao|bang gi|duoc khong)|(?:co|nhan|dung)\b.*\b(?:the|tien mat|chuyen khoan)\b.*(?:khong|duoc)|(?:how|can i|could i).*(?:pay|cash|card)|payment (?:methods?|options?)/.test(m);
}

export function paymentQuestion(text: string): boolean {
  return (text.match(/[^.!?\n]+(?:\?|$)/gu) ?? []).some(clause => {
    if (bankingServiceContext(clause)) return false;
    const t = fold(clause);
    return /(?:tra (?:tien|bang)|thanh toan|\bpay(?:ment)?\b)[^.!?\n]*\?|(?:tien mat\s*(?:hay|hoac)\s*(?:bang )?the|cash\s+or\s+(?:credit )?card)/.test(t);
  });
}

function paymentField(title: string, label: string, options: string[]): boolean {
  const question = title + ' ' + label;
  if (bankingServiceContext(question + ' ' + options.join(' '))) return false;
  if (/\bpayment\b|\bpay\b|thanh toan|phuong thuc tra/.test(fold(question))) return true;
  // Exact method names, not services such as Cash withdrawal or Card application.
  const methods = options.filter(o => /^(?:cash|(?:credit |debit )?card|bank transfer|tien mat|the|chuyen khoan)$/.test(fold(o.trim())));
  return methods.length >= 2;
}

function answeredTopic(question: string, message: string): boolean {
  const q = fold(question); let answer = message;
  // Only values, never the question/options embedded in submitted UI metadata.
  try { const data = JSON.parse(message); if (data.type === 'ui_response') answer = data.answers.flatMap((a: { value: string | string[]; unit?: string }) => Array.isArray(a.value) ? a.value : [a.value + (a.unit ? ' ' + a.unit : '')]).join(' '); } catch { /* ordinary chat */ }
  const a = fold(answer);
  if (/bao nhieu (?:phan|to|bat|ly|coc|suat|ky|ki|kg)|how many|quantity|weight|number of (?:servings|bowls)/.test(q)) return /(?:mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|one|two|three|\d+)\s+(?:phan|to|bat|ly|coc|suat|ky|ki|kg|grams?|g|servings?|bowls?|cups?)/.test(a);
  if (/bao lau|so ngay|duration|how long/.test(q)) return /(?:mot|hai|ba|one|two|three|\d+)\s+(?:ngay|tuan|thang|gio|days?|weeks?|months?|hours?)/.test(a);
  if (/cay.*khong|do cay|spic(?:e|y|iness)/.test(q)) return /khong cay|it cay|cay vua|rat cay|not spicy|non.spicy|mild|medium|very spicy/.test(a);
  if (/an (?:o|tai) day.*mang|dine.in|eat here|takeaway|takeout|dining/.test(q)) return /an (?:o|tai) day|mang ve|eat here|dine.in|takeaway|takeout/.test(a);
  return false;
}

/** Validate the question, not summaries of settled choices. */
export function uiConversationIssue(form: ScenarioFormData, history: HistoryItem[], message: string): DialogueIssue | null {
  if (repeatRequest(message)) return null;
  if (isFarewell(message)) return 'closing_reopens';
  for (const field of form.fields) {
    const payment = paymentField(form.title, field.label, field.options ?? []);
    if (payment && !asksPaymentMethod(message)) return 'unsolicited_payment';
    if (answeredTopic(field.label, message)) return 'answered_question';
    // Reopening choices is intentional when the learner asks to change/compare them.
    if (topicShift(message) || requestsChoices(message) || /\bcompare\b|so sanh/.test(fold(message))) continue;
    for (const h of history.filter(h => h.role === 'assistant').slice(-3)) {
      const marker = '\nInteractive question: '; const at = h.text.indexOf(marker);
      if (at < 0) continue;
      try {
        const prior = JSON.parse(h.text.slice(at + marker.length));
        if (prior.fields?.some((f: { label: string; options?: string[] }) => normalize(f.label) === normalize(field.label) && JSON.stringify(f.options ?? []) === JSON.stringify(field.options ?? []))) return 'repeated_question';
      } catch { /* optional history */ }
    }
  }
  return null;
}
