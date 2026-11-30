import type { ScenarioFormData } from '@app/shared-types';
import type { HistoryItem } from './prompt.ts';

/** Explicit VND only; never infer a currency from bare numbers. */
export function dongAmounts(text: string): number[] {
  return [...text.normalize('NFC').matchAll(/(?<![\d.,])\b(\d{1,3}(?:[.,\s\u202f]\d{3})+|\d+)\s*(nghìn|ngàn|k(?!\p{L})|đồng|đ(?!\p{L})|₫|VND\b)/giu)]
    .map(m => Number(m[1].replace(/[.,\s\u202f]/g, '')) * (/^(nghìn|ngàn|k)$/iu.test(m[2]) ? 1000 : 1));
}

/** Narrow guard: a total-only question immediately following one unambiguous quote.
 * Multiple prices, quantity changes and item additions require reasoning, not a guessed ledger.
 */
export function changedQuote(reply: string, history: HistoryItem[], message: string): boolean {
  if (!/^(?:tổng(?: cộng)?(?: là)? bao nhiêu(?: vậy| nhỉ)?|bao nhiêu tiền(?: vậy)?|(?:what(?:'s| is) )?(?:the )?total(?: please)?)\s*[?.!]*$/iu.test(message.trim())) return false;
  const last = history.at(-1);
  if (last?.role !== 'assistant') return false;
  const amounts = dongAmounts(last.text.split('\nInteractive question:')[0]);
  if (amounts.length !== 1) return false;
  // A newly quoted extra is not the whole order. Only anchor an explicit total,
  // or a lone price with no evidence of another item/quantity in history.
  if (!/tổng|total/iu.test(last.text.split('\nInteractive question:')[0])) {
    if (history.slice(0, -1).some(h => h.role === 'assistant' && dongAmounts(h.text.split('\nInteractive question:')[0]).some(n => n !== amounts[0]))) return false;
    if (history.some(h => h.role === 'user' && /(?:hai|ba|bốn|năm|sáu|bảy|tám|chín|mười|[2-9]\d*)\s+(?:phần|tô|bát|ly|cốc|suất|servings?|bowls?|cups?)/iu.test(h.text))) return false;
  }
  // A unit rate or an extra alone is not an order total.
  if (/mỗi|\/|phụ thu|each|per\b|extra/iu.test(last.text.split('\nInteractive question:')[0])) return false;
  const next = dongAmounts(reply);
  const known = new Set(history.filter(h => h.role === 'assistant').flatMap(h => dongAmounts(h.text.split('\nInteractive question:')[0])));
  return next.length > 0 && (!next.includes(amounts[0]) || next.some(amount => !known.has(amount)));
}

/** Conservative language check, not a general language detector. Options are practice
 * content. Explanations must be English; exact option names may occur within them.
 */
export function uiNeedsEnglish(form: ScenarioFormData, history: HistoryItem[] = []): boolean {
  const previousNames: string[] = [];
  for (const h of history) {
    const marker = '\nInteractive question: ';
    const at = h.text.indexOf(marker);
    if (h.role !== 'assistant' || at < 0) continue;
    try {
      const prior = JSON.parse(h.text.slice(at + marker.length));
      for (const f of prior.fields ?? []) for (const name of f.options ?? []) if (typeof name === 'string') previousNames.push(name);
    } catch { /* Historical context is optional. */ }
  }
  const names = [...previousNames, ...form.fields.flatMap(f => f.options ?? [])].sort((a,b) => b.length - a.length);
  const texts = [form.title, form.description, form.submitLabel,
    ...(form.summary ?? []).flatMap(row => [row.label]),
    ...form.fields.flatMap(f => [f.label, f.helpText ?? '', f.kind === 'number' ? f.unit ?? '' : '', ...(f.optionDetails ?? []).flatMap(d =>
      [d.description, d.badge ?? '', ...(d.facts ?? []).flatMap(fact => [fact.label, fact.value])])])];
  return texts.some(text => {
    let rest = text.normalize('NFC').toLowerCase();
    for (const name of names) rest = rest.replaceAll(name.normalize('NFC').toLowerCase(), '');
    return /[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]/iu.test(rest);
  });
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
function learnerValues(text: string): string {
  try { const data = JSON.parse(text); if (data.type === 'ui_response') return data.answers.flatMap((a: {value:string | string[]; unit?:string}) => Array.isArray(a.value) ? a.value : [a.value + (a.unit ? ' ' + a.unit : '')]).join(' '); } catch { /* ordinary chat */ }
  return text;
}

/** Banking-only evidence check for explicit numeric VND in a fee context. This is
 * not verification of bank policy, free-text amounts, percentages or other terms. */
export function bankingFeeIssue(text: string, history: HistoryItem[], message: string): 'unsupported_banking_fee' | null {
  if (!/\b(?:phi|fees?|charges?)\b/.test(plain(text))) return null;
  const supplied = new Set([...history.filter(h => h.role === 'user').map(h => learnerValues(h.text)), learnerValues(message)].flatMap(dongAmounts));
  return dongAmounts(text).some(amount => !supplied.has(amount)) ? 'unsupported_banking_fee' : null;
}

/** Inspect all visible form text, retaining the labels that give a price meaning.
 * Separate options/rows avoid treating an unrelated withdrawal amount as a fee. */
export function bankingFormFeeIssue(form: ScenarioFormData, history: HistoryItem[], message: string): 'unsupported_banking_fee' | null {
  const texts = [
    [form.title, form.description, form.submitLabel].join(' '),
    ...(form.summary ?? []).map(row => [form.title, row.label, row.value].join(' ')),
    ...form.fields.flatMap(field => {
      const context = [form.title, field.label, field.helpText ?? '', field.unit ?? ''].join(' ');
      return [context, ...[...field.options ?? [], field.draft ?? '', ...field.suggestions ?? []].map(option => context + ' ' + option),
        ...(field.optionDetails ?? []).flatMap(detail => [
          [context, detail.option, detail.description, detail.badge ?? ''].join(' '),
          ...(detail.facts ?? []).map(fact => [context, detail.option, fact.label, fact.value].join(' ')),
        ])];
    }),
  ];
  return texts.some(text => bankingFeeIssue(text, history, message)) ? 'unsupported_banking_fee' : null;
}

/** Catch document intake labels without banning complete practice questions. */
export function bankingDocumentIssue(form: ScenarioFormData): 'banking_document_checklist' | null {
  const labels = [form.title, form.submitLabel, ...form.fields.flatMap(field => [field.label, field.helpText ?? ''])];
  const intake = /\b(?:documents you (?:have|can provide)|(?:select|list|upload|enter|provide) (?:the |your )?(?:documents|passport|id number)|giay to (?:ban dang co|ban co the cung cap))\b/;
  const required = /\b(?:required documents|documents needed to open|giay to bat buoc)\b/;
  const checklistLabel = [...labels, form.description].map(plain).some(label =>
    intake.test(label) || (required.test(label) && !/\b(?:ask|asking|questions?|practi[cs]e)\b/.test(label)));
  return checklistLabel ? 'banking_document_checklist' : null;
}

/** Detect an asserted paperwork list before releasing banking dialogue. */
export function bankingSpokenDocumentIssue(text: string): 'banking_document_checklist' | null {
  const speech = plain(text);
  const documentNames = speech.match(/\b(?:cmnd|cccd|can cuoc|chung minh nhan dan|ho chieu|so ho khau|giay to chung minh thu nhap|giay xac nhan cu tru)\b/g) ?? [];
  return documentNames.length >= 2 &&
    /\b(?:liet ke|thuong can|bat buoc|can (?:mang|chuan bi|nop|co)|bao gom|gom)\b/.test(speech)
    ? 'banking_document_checklist' : null;
}

const paperworkTopic = /\b(?:giay to|ho so|paperwork|documents?)\b/;
const vietnameseAccountOpening = /\bmo (?:mot )?tai khoan\b/;
const englishAccountOpening = /\b(?:open(?:ing)? (?:an? |the )?(?:bank )?account|account opening)\b/;

/** Scope the options check to a learner explicitly rehearsing paperwork questions. */
export function bankingPaperworkPractice(message: string): boolean {
  const text = plain(message);
  const opening = vietnameseAccountOpening.test(text) || englishAccountOpening.test(text);
  return /\b(?:luyen|tap hoi|chon [^.!?]*cau hoi|practi[cs]e|rehearse)\b/.test(text) &&
    (paperworkTopic.test(text) || (opening && /\b(?:chuan bi gi|what (?:to|should i) (?:prepare|bring))\b/.test(text)));
}

export function bankingPaperworkOptions(options: readonly string[], message: string): boolean {
  const request = plain(message);
  const opening = vietnameseAccountOpening.test(request) || englishAccountOpening.test(request);
  return new Set(options.map(option => plain(option).trim())).size >= 2 && options.every(option => {
    const text = plain(option);
    return option.trim().endsWith('?') && /\b(?:giay to|ho so)\b/.test(text) &&
      /\b(?:gi|nao|dau|ai|khong)\b/.test(text) &&
      /\b(?:can|chuan bi|mang|nop|hoi|xem|kiem tra|xac nhan|yeu cau|gom|bao gom|huong dan|cho biet|tim)\b/.test(text) &&
      !/\b(?:phi|le phi|online|truc tuyen)\b/.test(text) &&
      (!opening || (vietnameseAccountOpening.test(text) && !/\b(?:rut tien|chuyen tien|mo the|lam the)\b/.test(text)));
  });
}

export function massGrams(text: string): number[] {
  const words: Record<string,number> = {mot:1,hai:2,ba:3,bon:4,nam:5,nua:0.5,one:1,two:2,half:0.5};
  return [...plain(text).matchAll(/\b(\d+(?:[.,]\d+)?|mot|hai|ba|bon|nam|nua|one|two|half)\s*(kg|ki|ky|kilograms?|kilos?|grams?|g)\b/g)]
    .map(m => (words[m[1]] ?? Number(m[1].replace(',','.'))) * (/^(?:g|gram)/.test(m[2]) ? 1 : 1000));
}

/** Narrow practice-order checks, not a full cart or a general semantic evaluator. */
export function marketIssue(reply: string, history: HistoryItem[], message: string): 'changed_mass' | 'unaccepted_bag_fee' | null {
  const userTexts = [...history.filter(h=>h.role==='user').map(h=>learnerValues(h.text)),learnerValues(message)];
  const latestMass = [...userTexts].reverse().map(t=>[...new Set(massGrams(t))]).find(a=>a.length);
  const r = plain(reply);
  // Explicit changes to count-based ordering supersede older mass requests.
  const lastOrder = [...userTexts].reverse().find(t=>massGrams(t).length || /(?:doi|thay|instead|change).*(?:trai|qua|pieces?|fruits?)/.test(plain(t))) ?? '';
  const currentCountChange = /(?:doi|thay|instead|change).*(?:trai|qua|pieces?|fruits?)/.test(plain(lastOrder));
  if(latestMass?.length === 1 && !currentCountChange) {
    const stated = massGrams(reply);
    if(stated.length && !stated.includes(latestMass[0])) return 'changed_mass';
    if(!stated.length && /\b(?:mot|hai|ba|bon|nam|one|two|\d+)\s+(?:trai|qua|pieces?|fruits?)\b/.test(r)) return 'changed_mass';
  }
  const bag = /\b(?:tui|bags?)\b/;
  const consent = /(?:dong y|chap nhan|ok|okay|agree|accept).*(?:phi tui|tien tui|bag fee)|(?:phi tui|bag fee).*(?:dong y|chap nhan|okay|agree|accept)/;
  let accepted = false;
  for(const t of userTexts) { const value=plain(t); if(bag.test(value) && /không|khong|đừng|don't|do not|not accept/i.test(t.normalize('NFC'))) accepted=false; else if(consent.test(value)) accepted=true; }
  const askingFee = /(?:tui|bag).*(?:bao nhieu|mat phi|co phi|cost|how much)|(?:how much|cost).*(?:bag)/.test(plain(message));
  if(bag.test(plain(message)) && !accepted && !askingFee && !massGrams(message).length && !currentCountChange) {
    const lastQuote = [...history].reverse().find(h=>h.role==='assistant' && dongAmounts(h.text.split('\nInteractive question:')[0]).length);
    const amounts = lastQuote ? dongAmounts(lastQuote.text.split('\nInteractive question:')[0]) : [];
    if(amounts.length===1 && dongAmounts(reply).some(n=>n!==0 && n!==amounts[0])) return 'unaccepted_bag_fee';
  }
  for(const clause of reply.split(/[;!?\n]|(?<!\d)\.(?!\d)/u)) {
    const c=plain(clause); const money=dongAmounts(clause);
    if(!bag.test(c) || !money.some(n=>n>0)) continue;
    // A total merely mentioned after handing over a bag is not itself a fee quote.
    const freeWithTotal = /khong tinh phi|khong mat phi|mien phi|free|no charge/.test(c) && /tong|total/.test(c) && money.length===1;
    const fee = !freeWithTotal && (/phi|gia|tien tui|cost|charge|fee/.test(c) || money.length>1 || /(?:tui|bag)\s+(?:la\s+)?\d/.test(c) || !/tong|total/.test(c));
    if(fee && !accepted && !(askingFee && !/tong|total|cong them|add/.test(c))) return 'unaccepted_bag_fee';
  }
  return null;
}
