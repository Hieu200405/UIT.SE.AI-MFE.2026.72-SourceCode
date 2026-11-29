import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStreamEvent, validateUICard } from '../src/index.ts';

test('T226: practice fields enforce kinds, ordered answers, and bounded drafts', () => {
  const base = {id: 'practice', label: 'Practice', required: true};
  const options = ['Cho tôi', 'một bát phở', 'ạ'];
  const compose = {...base, kind: 'compose' as const, options};
  const sequence = {...base, kind: 'sequence' as const, options};
  const revise = {...base, kind: 'revise' as const, draft: 'Tôi muốn ăn phở.', suggestions: ['Cho tôi một bát phở ạ.']};
  for (const field of [compose, sequence, revise]) assert.ok(validateScenarioForm({...structuredForm, fields: [field]}));
  for (const field of [{...revise, options}, {...revise, suggestions: [revise.draft]}, {...revise, draft: 'x'.repeat(301)}, {...compose, draft: 'Not allowed'}, {...sequence, options: ['Same', 'Same']}]) {
    assert.equal(validateScenarioForm({...structuredForm, fields: [field]}), false);
  }
  assert.ok(validScenarioFieldValue(compose, [options[1], options[0]]));
  assert.equal(validScenarioFieldValue(compose, [options[0]]), false);
  assert.equal(validScenarioFieldValue(compose, [options[0], options[0]]), false);
  assert.ok(validScenarioFieldValue(sequence, [...options].reverse()));
  assert.equal(validScenarioFieldValue(sequence, [options[0], options[1]]), false);
  assert.equal(validScenarioFieldValue(sequence, [options[0], options[1], 'Forged']), false);
  assert.ok(validScenarioFieldValue(revise, 'Cho mình một bát phở nhé.'));
  assert.equal(validScenarioFieldValue(revise, options), false);
});

test('text_delta có translation hợp lệ', () => {
  const e = parseStreamEvent({ type: 'text_delta', requestId: 'r1', partId: 'p1', text: 'Chào cháu', translation: 'Hello' });
  assert.equal(e?.type, 'text_delta');
});
test('text_delta thiếu partId bị từ chối', () => {
  assert.equal(parseStreamEvent({ type: 'text_delta', requestId: 'r1', text: 'x' }), null);
});
test('thẻ address đủ originalText/suggestedText', () => {
  assert.ok(validateUICard({ type: 'address', data: {
    originalText: 'Bạn ơi, tiền điện bao nhiêu?', suggestedText: 'Bác ơi, tiền điện bao nhiêu ạ?',
    suggestedTerms: { call: 'bác', self: 'cháu' }, isCorrection: true, explanation: 'Chủ nhà lớn tuổi hơn nhiều.' } }));
});
test('thẻ address thiếu suggestedText bị từ chối', () => {
  assert.equal(validateUICard({ type: 'address', data: { originalText: 'a', suggestedTerms: {}, isCorrection: true, explanation: 'x' } }), false);
});
test('reply_suggestion cần translation và tối đa 2 gợi ý', () => {
  const s = (n: number) => ({ type: 'reply_suggestion', data: { suggestions: Array.from({ length: n }, () => ({ text: 'Dạ', translation: 'Yes' })) } });
  assert.ok(validateUICard(s(2)));
  assert.equal(validateUICard(s(3)), false);
  assert.equal(validateUICard({ type: 'reply_suggestion', data: { suggestions: [{ text: 'Dạ' }] } }), false);
});
test('cultural_note chưa verified vẫn hợp lệ (UI gắn Sample)', () => {
  assert.ok(validateUICard({ type: 'cultural_note', data: { title: 't', explanation: 'e', verified: false } }));
});
test('type lạ bị từ chối để UI hạ cấp văn bản', () => {
  assert.equal(validateUICard({ type: 'delete_all', data: {} }), false);
  assert.equal(parseStreamEvent({ type: 'ui_card', requestId: 'r', card: { type: 'x', data: {} } }), null);
});
test('needs_clarification và error', () => {
  assert.ok(parseStreamEvent({ type: 'needs_clarification', requestId: 'r', question: 'Người đó khoảng tuổi nào?' }));
  assert.ok(parseStreamEvent({ type: 'error', requestId: 'r', error: { message: 'timeout', retryable: true } }));
  assert.equal(parseStreamEvent({ type: 'error', requestId: 'r', error: { message: 'x' } }), null);
});

test('address card: assumptions phải là mảng chuỗi', () => {
  const base = { originalText: 'a', suggestedText: 'b', suggestedTerms: { call: 'em', self: null }, isCorrection: false, explanation: 'x' };
  assert.ok(validateUICard({ type: 'address', data: { ...base, assumptions: ['Chưa biết giới tính người học'] } }));
  assert.equal(validateUICard({ type: 'address', data: { ...base, assumptions: [1] } }), false);
});

test('address: từ chối nested field sai kiểu, giữ cách xưng hô trung tính null', () => {
  const data = { originalText: 'a', suggestedText: 'b', suggestedTerms: { call: null, self: null }, isCorrection: false, explanation: 'x' };
  assert.ok(validateUICard({ type: 'address', data }));
  for (const suggestedTerms of [{}, { call: {}, self: null }, { call: 'bác', self: 7 }]) {
    assert.equal(parseStreamEvent({ type: 'ui_card', requestId: 'r', card: { type: 'address', data: { ...data, suggestedTerms } } }), null);
  }
  assert.equal(validateUICard({ type: 'address', data: { ...data, regionalNote: {} } }), false);
});

test('clarify: không để options/assumptions sai kiểu lọt vào UI map()', () => {
  const base = { type: 'needs_clarification', requestId: 'r', question: 'How old?' };
  for (const field of ['options', 'assumptions']) {
    for (const value of [null, 'older', {}, [1], [{ text: 'older' }]]) {
      assert.equal(parseStreamEvent({ ...base, [field]: value }), null, `${field}: ${JSON.stringify(value)}`);
    }
    assert.ok(parseStreamEvent({ ...base, [field]: [] }));
    assert.ok(parseStreamEvent({ ...base, [field]: ['Older than me'] }));
  }
});

import { SseParser, formatSseEvent, validateProfile, validateChatRequest, validateScenarioForm, validScenarioFieldValue, DEFAULT_PROFILE } from '../src/index.ts';
import type { ScenarioField, StreamEvent } from '../src/index.ts';

test('SSE: format → parse khứ hồi, chịu được chunk bị cắt giữa chừng', () => {
  const evs: StreamEvent[] = [
    { type: 'text_delta', requestId: 'r1', partId: 'p1', text: 'Chào cháu', translation: 'Hello' },
    { type: 'done', requestId: 'r1' },
  ];
  const wire = evs.map(formatSseEvent).join('');
  const p = new SseParser(); const got: unknown[] = [];
  for (let i = 0; i < wire.length; i += 7) got.push(...p.push(wire.slice(i, i + 7))); // 7 ký tự/chunk
  assert.deepEqual(got, evs);
});
test('SSE: event hỏng bị bỏ qua, event sau vẫn nhận', () => {
  const p = new SseParser();
  const got = p.push('event: x\ndata: {hỏng\n\n' + formatSseEvent({ type: 'done', requestId: 'r' }));
  assert.equal(got.length, 1);
});
test('Profile: mặc định hợp lệ; tuổi/giá trị sai bị từ chối', () => {
  assert.ok(validateProfile(DEFAULT_PROFILE));
  assert.ok(validateProfile({ ...DEFAULT_PROFILE, age: null }));
  assert.equal(validateProfile({ ...DEFAULT_PROFILE, age: '28' }), false);
  assert.equal(validateProfile({ ...DEFAULT_PROFILE, age: 3 }), false);
  assert.equal(validateProfile({ ...DEFAULT_PROFILE, region: 'east' }), false);
});
test('ChatRequest: message bắt buộc khi kind=message; open/hint không cần', () => {
  assert.ok(validateChatRequest({ requestId: 'r', scenarioId: 'renting', kind: 'open' }));
  assert.ok(validateChatRequest({ requestId: 'r', scenarioId: 'renting', kind: 'message', message: 'Xin chào' }));
  assert.equal(validateChatRequest({ requestId: 'r', scenarioId: 'renting', kind: 'message' }), false);
  assert.equal(validateChatRequest({ requestId: 'r', scenarioId: 'renting', kind: 'message', message: '   ' }), false);
});

test('user_translation: cần requestId và translation không rỗng', () => {
  assert.ok(parseStreamEvent({ type: 'user_translation', requestId: 'r', translation: 'Hello' }));
  assert.equal(parseStreamEvent({ type: 'user_translation', requestId: 'r', translation: '' }), null);
  assert.equal(parseStreamEvent({ type: 'user_translation', requestId: 'r' }), null);
});

test('interactive form contract validates fields and bounded structured input', () => {
  const data = { formId: 'renting:prepare', title: 'Prepare', description: 'Choose', submitLabel: 'Continue', fields: [{ id: 'goal', label: 'Goal', kind: 'select', required: true, options: ['Rent', 'Utilities'] }] };
  assert.equal(validateUICard({ type: 'scenario_form', data }), true);
  assert.equal(validateUICard({ type: 'scenario_form', data: { ...data, fields: [{ ...data.fields[0], options: [42] }] } }), false);
  assert.equal(validateUICard({ type: 'scenario_form', data: { ...data, fields: [data.fields[0], data.fields[0]] } }), false);
  assert.equal(validateUICard({ type: 'scenario_form', data: { ...data, fields: [{ ...data.fields[0], kind: 'html' }] } }), false);
});

test('generated form schema limits UI and rejects executable or ambiguous metadata', () => {
  const data = { formId: 'issued-id', title: 'Choose', description: 'Pick one', submitLabel: 'Continue', fields: [{ id: 'dish', label: 'Dish', kind: 'choice', required: true, options: ['Phở', 'Bún'] }] };
  assert.ok(validateUICard({ type: 'scenario_form', data }));
  for (const invalid of [
    { ...data, title: 'x'.repeat(121) }, { ...data, actionUrl: '/do-something' },
    { ...data, fields: [{ ...data.fields[0], options: ['Phở', 'Phở'] }] },
    { ...data, fields: [{ ...data.fields[0], id: 'constructor' }] },
    { ...data, fields: [{ ...data.fields[0], onChange: 'run()' }] },
    { ...data, fields: [{ ...data.fields[0], kind: 'text' }] },
  ]) assert.equal(validateUICard({ type: 'scenario_form', data: invalid }), false);
});

test('rich UI metadata is bounded, optional and cannot inject assets or arbitrary props', () => {
  const data = { formId: 'rich', title: 'Compare', description: 'Choose a practice option', submitLabel: 'Choose', summary: [{ label: 'Dish', value: 'Phở' }], fields: [{ id: 'dish', label: 'Dish', kind: 'choice', required: true, options: ['Phở', 'Bún'], presentation: 'cards', optionDetails: [{ option: 'Phở', description: 'Noodles in broth', icon: 'bowl', badge: 'Warm' }] }] };
  assert.ok(validateUICard({ type: 'scenario_form', data }));
  for (const fields of [
    [{ ...data.fields[0], presentation: 'html' }],
    [{ ...data.fields[0], optionDetails: [{ option: 'Unknown', description: 'bad' }] }],
    [{ ...data.fields[0], optionDetails: [{ option: 'Phở', description: 'bad', imageUrl: 'https://x' }] }],
    [{ ...data.fields[0], optionDetails: [{ option: 'Phở', description: 'bad', icon: '<svg>' }] }],
    [{ ...data.fields[0], optionDetails: [{ option: 'Phở', description: 'x'.repeat(181) }] }],
  ]) assert.equal(validateUICard({ type: 'scenario_form', data: { ...data, fields } }), false);
  assert.equal(validateUICard({ type: 'scenario_form', data: { ...data, summary: [{ label: 'x', value: {} }] } }), false);
});

test('comparison UI validates consistent bounded criteria and rejects partial comparisons', () => {
  const details = ['Phở', 'Bún'].map(option => ({ option, description: 'Practice example', facts: [{ label: 'Serving', value: 'A bowl' }, { label: 'Texture', value: 'Soft noodles' }] }));
  const field = { id: 'dish', label: 'Dish', kind: 'choice', required: true, options: ['Phở', 'Bún'], presentation: 'comparison', optionDetails: details };
  const data = { formId: 'comparison', title: 'Compare', description: 'Pick one', submitLabel: 'Choose', fields: [field] };
  assert.ok(validateUICard({ type: 'scenario_form', data }));
  for (const optionDetails of [[], details.slice(0,1), details.map(d => ({...d, facts: []})), [details[0], {...details[1], facts: [...details[1].facts].reverse()}], details.map(d => ({...d, facts: [d.facts[0], d.facts[0]]})), details.map(d => ({...d, facts: [{label:'Serving',value:{bad:true}}, d.facts[1]]})), details.map(d => ({...d, facts: [{label:'Serving',value:'x'.repeat(121)}, d.facts[1]]})), details.map(d => ({...d, facts: [{label:'Serving',value:'${placeholder}'}, d.facts[1]]}))]) {
    assert.equal(validateUICard({type:'scenario_form',data:{...data,fields:[{...field,optionDetails}]}}),false);
  }
  assert.equal(validateUICard({ type:'scenario_form',data:{...data,fields:[{...field,options:[],optionDetails:[]}]}}),false);
});

const checklistField: ScenarioField = { id: 'preferences', label: 'Preferences', helpText: 'Choose up to two.', kind: 'multi_choice', required: true, options: ['Quiet', 'Near a bus stop', 'Furnished'], minSelections: 1, maxSelections: 2, presentation: 'cards' };
const quantityField: ScenarioField = { id: 'quantity', label: 'Quantity', helpText: 'Use half-kilogram steps.', kind: 'number', required: true, min: 0.5, max: 5, step: 0.5, unit: 'kg' };
const structuredForm = { formId: 'issued-structured', title: 'Prepare your request', description: 'Choose what matters to you.', submitLabel: 'Use these choices', purpose: 'prepare', fields: [checklistField, quantityField] };

test('T224: purpose and help text are optional bounded metadata, never arbitrary UI configuration', () => {
  for (const purpose of [undefined, 'clarify', 'compare', 'prepare', 'practice', 'review']) {
    assert.ok(validateScenarioForm({ ...structuredForm, purpose }));
  }
  for (const invalid of [
    { ...structuredForm, purpose: 'payment' },
    { ...structuredForm, purpose: ['prepare'] },
    { ...structuredForm, purpose: null },
    { ...structuredForm, purpose: { html: '<script>' } },
    { ...structuredForm, fields: [{ ...checklistField, helpText: '' }] },
    { ...structuredForm, fields: [{ ...checklistField, helpText: 'x'.repeat(241) }] },
    { ...structuredForm, fields: [{ ...checklistField, helpText: { text: 'Choose' } }] },
    { ...structuredForm, fields: [{ ...checklistField, onChange: 'run()' }] },
  ]) assert.equal(validateScenarioForm(invalid), false, JSON.stringify(invalid));
});

test('T224: checklist constraints and numeric bounds reject mismatched or unsafe schema fields', () => {
  assert.ok(validateScenarioForm({ ...structuredForm, fields: [{ ...checklistField, minSelections: undefined, maxSelections: undefined }] }));
  const invalidFields = [
    { ...checklistField, minSelections: null }, { ...checklistField, maxSelections: null },
    { ...checklistField, minSelections: -1 }, { ...checklistField, minSelections: 1.5 },
    { ...checklistField, minSelections: 3 }, { ...checklistField, maxSelections: 4 },
    { ...checklistField, maxSelections: 0 }, { ...checklistField, maxSelections: Infinity },
    { ...checklistField, presentation: 'comparison' }, { ...checklistField, unit: 'kg' },
    { ...checklistField, options: ['Quiet', 'Quiet'] },
    { ...quantityField, min: -1 }, { ...quantityField, min: NaN },
    { ...quantityField, max: Infinity }, { ...quantityField, max: 1_000_001 },
    { ...quantityField, max: 0.5 }, { ...quantityField, step: 0 },
    { ...quantityField, step: 0.0001 }, { ...quantityField, step: 10 },
    { ...quantityField, unit: 'x'.repeat(25) }, { ...quantityField, options: ['1', '2'] },
    { ...quantityField, minSelections: 1 }, { ...quantityField, presentation: 'cards' },
  ];
  for (const field of invalidFields) assert.equal(validateScenarioForm({ ...structuredForm, fields: [field] }), false, JSON.stringify(field));
  for (const key of ['min', 'max', 'step']) {
    const field: Record<string, unknown> = { ...quantityField }; delete field[key];
    assert.equal(validateScenarioForm({ ...structuredForm, fields: [field] }), false, key);
  }
});

test('T224: checklist values preserve exact typed selections and enforce distinct membership and bounds', () => {
  assert.ok(validScenarioFieldValue(checklistField, ['Near a bus stop', 'Quiet']));
  for (const value of ['', 'Quiet', [], ['Quiet', 'Quiet'], ['Unknown'], [' quiet'], ['Quiet', 'Near a bus stop', 'Furnished'], [1], [['Quiet']]]) {
    assert.equal(validScenarioFieldValue(checklistField, value), false, JSON.stringify(value));
  }
  const optional = { ...checklistField, required: false, minSelections: 2 };
  assert.ok(validScenarioFieldValue(optional, []), 'an optional empty field is a deliberate omission');
  assert.equal(validScenarioFieldValue(optional, ['Quiet']), false);
  assert.ok(validScenarioFieldValue(optional, ['Quiet', 'Furnished']));
});

test('T224: number values are bounded decimal strings aligned to min and step', () => {
  for (const value of ['0.5', '1', '1.5', '5']) assert.ok(validScenarioFieldValue(quantityField, value), value);
  for (const value of ['', 'NaN', 'Infinity', '-1', '+1', '1e0', '01', '.5', '1.', ' 1', '1 ', '1 kg', '0', '5.5', '1.25', 1, ['1']]) {
    assert.equal(validScenarioFieldValue(quantityField, value), false, JSON.stringify(value));
  }
  assert.ok(validScenarioFieldValue({ ...quantityField, min: 0, step: 0.1 }, '0.3'), 'decimal steps tolerate floating-point rounding');
  assert.ok(validScenarioFieldValue({ ...quantityField, required: false }, ''));
  assert.equal(validScenarioFieldValue({ ...quantityField, required: false }, 'NaN'), false);
});

test('T224: request boundary accepts bounded typed arrays but refuses nested, duplicate or oversized payloads', () => {
  const request = { requestId: 'typed-values', scenarioId: 'market', kind: 'message', message: 'Use my choices', interactive: true };
  const withValues = (values: unknown) => ({ ...request, interaction: { formId: 'issued-structured', values } });
  assert.ok(validateChatRequest(withValues({ preferences: ['Quiet', 'Furnished'], quantity: '1.5' })));
  assert.ok(validateChatRequest(withValues({ preferences: [], quantity: '' })));
  for (const values of [[], { preferences: ['Quiet', 'Quiet'] }, { preferences: [1] }, { preferences: [['Quiet']] }, { preferences: [' '] }, { preferences: ['x'.repeat(121)] }, { preferences: Array.from({ length: 9 }, (_, i) => String(i)) }, { quantity: 1 }, { quantity: 'x'.repeat(301) }, { a: '', b: '', c: '', d: '', e: '', f: '' }]) {
    assert.equal(validateChatRequest(withValues(values)), false, JSON.stringify(values));
  }
  assert.equal(validateChatRequest({ ...withValues({ preferences: ['Quiet'] }), kind: 'open' }), false);
});
