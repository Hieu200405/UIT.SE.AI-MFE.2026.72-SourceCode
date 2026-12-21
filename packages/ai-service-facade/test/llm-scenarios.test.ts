import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newUser, Store } from '../src/store.ts';
import { dialogueIssue } from '../src/dialogue-quality.ts';
import { buildMessages } from '../src/prompt.ts';
import { resolveAddressTerms } from '../../rules-xung-ho/src/index.ts';
import { scenarios, rules, fake, reset, start, run, msg, viText, formFrom } from './llm-fixture.ts';

test('T225: each of the eight scenarios gets its own role and optional UI capabilities, not food templates', () => {
  const profile=newUser().profile;
  const result=resolveAddressTerms({learner:{age:28},counterpart:{gender:'male',ageRange:'over50'},relationship:'landlord'},rules);
  const roleGuidance=new Set<string>();
  for(const scenario of scenarios){
    const system=buildMessages({scenario,profile,result,history:[],userMessage:'Help me choose what to practise',interactive:true})[0].content;
    assert.ok(system.includes('CURRENT ROLE GUIDANCE:'));
    roleGuidance.add(system.split('\n').find(line=>line.startsWith('CURRENT ROLE GUIDANCE:'))!);
    assert.ok(system.includes('CURRENT UI OPPORTUNITIES (possibilities, not a sequence or required fields)'));
    assert.ok(system.includes('Do not follow a fixed form sequence'));
    assert.ok(system.includes('multi_choice')); assert.ok(system.includes('min, max and step are REQUIRED'));
    assert.ok(system.includes('million VND')); assert.ok(system.includes('Compose the spoken line directly in Vietnamese'));
    assert.ok(system.endsWith('Every noun phrase and question must be complete. Do not narrate this check.'));
    assert.ok(system.includes('Keep self="bác" and learner="cháu" throughout'));
    assert.ok(!system.includes('contractions/ellipsis'));
    if(scenario.id!=='market') assert.ok(!system.includes('In market practice, keep the requested quantity'));
    if(!['market','street_food'].includes(scenario.id)) assert.ok(!system.includes('One serving, not spicy, and eat here are complete answers'));
    const textOnly=buildMessages({scenario,profile,result,history:[],userMessage:'Continue',interactive:false})[0].content;
    assert.ok(!textOnly.includes('CURRENT UI OPPORTUNITIES'));
  }
  assert.equal(roleGuidance.size,8);
});

test('T225: payment intent distinguishes dùng from đừng and banking services from checkout', async()=>{
  const {asksPaymentMethod,paymentQuestion,uiConversationIssue}=await import('../src/dialogue-quality.ts');
  assert.equal(asksPaymentMethod('Dùng thẻ được không?'),true);
  assert.equal(asksPaymentMethod('Đừng hỏi thanh toán nữa.'),false);
  assert.equal(asksPaymentMethod('I do not know how I can pay'),true);
  assert.equal(asksPaymentMethod('Do not ask me how to pay'),false);
  assert.equal(paymentQuestion('Bạn muốn rút tiền mặt hay mở tài khoản?'),false);
  assert.equal(paymentQuestion('Cash withdrawal or card services?'),false);
  assert.equal(paymentQuestion('Bạn muốn thanh toán bằng tiền mặt hay thẻ?'),true);
  const service={formId:'service',title:'Choose a banking service',description:'Choose a practice topic.',submitLabel:'Choose',fields:[{id:'service',label:'Service',kind:'choice' as const,required:true,options:['Cash withdrawal','Open an account']}]};
  assert.equal(uiConversationIssue(service,[],'Help me choose a banking service.'),null);
  const checkout={...service,title:'Choose payment',fields:[{...service.fields[0],label:'Method',options:['Cash','Card']}]};
  assert.equal(uiConversationIssue(checkout,[],'Tổng bao nhiêu vậy?'),'unsolicited_payment');
  assert.equal(uiConversationIssue(checkout,[],'Dùng thẻ được không?'),null);
});

test('T225: explicit topic changes can reuse a question without bypassing known answers or payment rules',()=>{
  const history=[{role:'assistant' as const,text:'Đau được bao lâu rồi?'}];
  assert.equal(dialogueIssue('Đau được bao lâu rồi?',history,'Còn đầu gối thì cũng đau.'),null);
  assert.equal(dialogueIssue('Đau được bao lâu rồi?',history,'Còn đầu gối thì đau ba ngày rồi.'),'answered_question');
  assert.equal(dialogueIssue('Đau được bao lâu rồi?',history,'Mình vẫn thấy đau.'),'repeated_question');
  assert.equal(dialogueIssue('Bạn trả tiền mặt hay thẻ?',history,'Còn đầu gối thì cũng đau.'),'unsolicited_payment');
  assert.equal(dialogueIssue('Bạn muốn bao nhiêu ký?',[],JSON.stringify({type:'ui_response',answers:[{value:'1',unit:'kg'}]})),'answered_question');
  assert.equal(dialogueIssue('Bạn muốn ăn cay không?',[],JSON.stringify({type:'ui_response',answers:[{value:['Not spicy','Eat here']}]})),'answered_question');
});

test('T225: model-selected multi-choice and numeric duration reach the next turn as typed answers, then text-only',async()=>{
  reset();fake.chunkSize=2048;
  const {client}=await start();
  fake.reply='<vi>Cháu muốn luyện mô tả những gì?</vi><en>Which details would you like to practise describing?</en><ui>'+JSON.stringify({purpose:'prepare',title:'Describe a fictional symptom',description:'Choose practice details, not real medical records.',submitLabel:'Use these details',fields:[{id:'details',label:'Details to describe',helpText:'Choose more than one if needed.',kind:'multi_choice',required:true,minSelections:1,maxSelections:3,options:['Headache','Fatigue','Sore throat'],presentation:'compact'},{id:'duration',label:'Duration',kind:'number',required:true,min:0,max:14,step:1,unit:'days'}]})+'</ui>';
  const first=await run(client,{...msg('Help me practise a fictional visit'),scenarioId:'doctor',interactive:true});
  assert.equal(first.outcome,'done');const form=formFrom(first.events);
  assert.equal(form.purpose,'prepare');assert.equal(form.fields[0].kind,'multi_choice');assert.equal(form.fields[1].unit,'days');
  fake.reply='<vi>Đau đầu và mệt trong hai ngày nhé.</vi><en>Headache and tiredness for two days.</en><ui>null</ui>';
  const next=await run(client,{...msg('Use selected details'),scenarioId:'doctor',interactive:true,interaction:{formId:form.formId,values:{details:['Headache','Fatigue'],duration:'2'}}});
  assert.equal(next.outcome,'done');assert.ok(!next.events.some(e=>e.type==='ui_card' && e.card.type === 'scenario_form' && (e.card.data as { fields: { id: string }[] }).fields[0]?.id !== 'next_step'));
  const answers=JSON.parse(fake.requests.at(-1)!.body.messages.at(-1).content).answers;
  assert.deepEqual(answers[0].value,['Headache','Fatigue']);assert.equal(answers[1].value,'2');assert.equal(answers[1].unit,'days');
});

test('T225: recovery and UI repair keep all eight roles without injecting unrelated market instructions', async () => {
  const original = 'Help me phrase my question.';
  const fixed = { purpose: 'practice', title: 'Try your question', description: 'Write a short practice reply.', submitLabel: 'Continue',
    fields: [{ id: 'words', label: 'Your words', kind: 'textarea', required: true }] };
  for (const scenario of scenarios) {
    const requests: Array<{ role: string; content: string }[]> = [];
    const { client } = await start({ engine: { fetchImpl: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)).messages);
      // One quality retry, then one language repair, through the production engine.
      const content = requests.length === 1 ? '<vi>給</vi><en>Invalid script</en>'
        : requests.length === 2 ? '<vi>Thử nói câu đó nhé.</vi><en>Try saying that.</en><ui>' + JSON.stringify({ ...fixed, description: 'Viết câu muốn luyện.' }) + '</ui>'
          : JSON.stringify(fixed);
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`);
    } } });
    const result = await run(client, { ...msg(original), scenarioId: scenario.id, interactive: true });
    assert.equal(result.outcome, 'done', scenario.id);
    assert.equal(requests.length, 3, scenario.id);
    assert.equal(viText(result.events), 'Thử nói câu đó nhé.', scenario.id);
    assert.equal(formFrom(result.events).description, fixed.description, scenario.id);
    const recovery = requests[1].at(-1)!.content;
    const repair = requests[2].at(-1)!.content;
    assert.match(recovery, /Previous issue: mixed_script/, scenario.id);
    assert.match(repair, /Detected issue: ui_language/, scenario.id);
    assert.match(repair, /Translate ALL titles, descriptions, labels, badges and fact label\/value text into English/, scenario.id);
    for (const request of requests.slice(1)) {
      assert.equal(request[0].content, requests[0][0].content, scenario.id);
      assert.ok(request.some(message => message.role === 'user' && message.content === original), scenario.id);
      assert.ok(request[0].content.includes(`ROLE: ${scenario.character.roleLabel}`), scenario.id);
    }
    if (scenario.id === 'market') {
      assert.match(recovery, /one kilogram, never one fruit/, scenario.id);
      assert.match(recovery, /bag fee/, scenario.id);
      assert.match(repair, /fruit count for kg/, scenario.id);
      assert.match(repair, /unaccepted bag fee/, scenario.id);
    } else {
      assert.doesNotMatch(recovery + repair, /kilogram|\bkg\b|\bfruit\b|\bbag\b|một ký|nửa ký/iu, scenario.id);
    }
    if (!['market', 'street_food'].includes(scenario.id)) {
      assert.doesNotMatch(repair, /noodles|\bbowl\b|Ăn trong bát/iu, scenario.id);
    }
  }
});

test('T225: misplaced root helpText is rejected and repaired once into its field without relaxing the schema', async () => {
  const { parseGeneratedForm } = await import('../src/interactive.ts');
  const base = { title: 'Choose a practice topic', description: 'Pick a question to practise.', submitLabel: 'Use this topic',
    fields: [{ id: 'topic', label: 'Question topic', kind: 'choice', required: true, options: ['Opening hours', 'Location'] }] };
  const helpText = 'Choose the question you want to ask first.';
  const misplaced = { ...base, helpText };
  const fixed = { ...base, fields: base.fields.map(field => ({ ...field, helpText })) };
  assert.equal(parseGeneratedForm(JSON.stringify(misplaced)), null, 'root helpText must stay invalid');
  const requests: Array<{ role: string; content: string }[]> = [];
  const { client } = await start({ engine: { fetchImpl: async (_url, init) => {
    requests.push(JSON.parse(String(init?.body)).messages);
    const content = requests.length === 1
      ? '<vi>Cháu muốn hỏi việc nào trước?</vi><en>Which thing would you like to ask about first?</en><ui>' + JSON.stringify(misplaced) + '</ui>'
      : JSON.stringify(fixed);
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`);
  } } });
  const result = await run(client, { ...msg('Help me choose a question to practise.'), interactive: true });
  assert.equal(result.outcome, 'done');
  assert.equal(requests.length, 2, 'one initial generation and one existing bounded repair');
  assert.equal(viText(result.events), 'Cháu muốn hỏi việc nào trước?');
  const form = formFrom(result.events);
  assert.equal(form.fields[0].helpText, helpText);
  assert.equal('helpText' in form, false);
  assert.deepEqual(form.fields[0].options, base.fields[0].options);
  const system = requests[0][0].content;
  const examplePrefix = 'Valid one-field choice example: ';
  const example = system.split('\n').find(line => line.startsWith(examplePrefix))!.slice(examplePrefix.length);
  assert.equal(parseGeneratedForm(example)?.fields[0].kind, 'choice', 'the advertised JSON example itself validates');
  assert.ok(system.includes('choice, select, multi_choice, number, text, textarea, compose, sequence, or revise.'));
  const repair = requests[1].at(-1)!.content;
  assert.match(repair, /Detected issue: ui_schema/);
  assert.equal(requests[1].length, 2, 'schema repair sends compact role and turn context');
  assert.ok(requests[1].reduce((length, message) => length + message.content.length, 0) < requests[0][0].content.length);
  assert.match(requests[1][0].content, /ROLE:/);
  assert.match(repair, /ROOT KEYS ONLY: title, description, submitLabel, fields, purpose, summary/);
  assert.match(repair, /Move useful root helpText into the relevant fields entry, or omit it/);
  assert.match(repair, /Never generate formId/);
});

test('T225: banking fees require learner-supplied numeric VND, never an earlier assistant quote', async () => {
  const { bankingFeeIssue } = await import('../src/response-quality.ts');
  const observed = 'Phí mở tài khoản thường là 0 đồng, nhưng một số loại tài khoản có thể có phí duy trì hàng tháng khoảng 10\u202f000 đồng.';
  assert.equal(bankingFeeIssue(observed, [], 'Phí mở tài khoản'), 'unsupported_banking_fee');
  assert.equal(bankingFeeIssue('Phí mở tài khoản là 0 đồng.', [], 'Phí mở tài khoản'), 'unsupported_banking_fee');
  assert.equal(bankingFeeIssue('Phí duy trì là 10.000 đồng.', [{ role: 'assistant', text: 'Phí duy trì 10.000 đồng.' }], 'Nhắc lại phí nhé.'), 'unsupported_banking_fee');
  assert.equal(bankingFeeIssue('Phí duy trì trong bài tập là 10.000 đồng.', [], 'Trong bài tập này, phí duy trì là 10.000 đồng.'), null);
  assert.equal(bankingFeeIssue('Phí mở tài khoản trong bài tập là 0 đồng.', [{ role: 'user', text: 'Giả sử phí mở tài khoản là 0 đồng.' }], 'Nhắc lại số phí.'), null);
  const numeric = JSON.stringify({ type: 'ui_response', answers: [{ field: 'fee', question: 'Practice fee', value: '10000', unit: 'VND' }] });
  assert.equal(bankingFeeIssue('Phí trong bài tập là 10.000 đồng.', [], numeric), null);
  const metadataOnly = JSON.stringify({ type: 'ui_response', question: 'Fee 10000 VND', answers: [{ question: 'Is the fee 10000 VND?', value: 'Ask about fees' }] });
  assert.equal(bankingFeeIssue('Phí là 10.000 đồng.', [], metadataOnly), 'unsupported_banking_fee');
  assert.equal(bankingFeeIssue('Bạn muốn rút 100.000 đồng.', [], 'Tập hỏi cách rút tiền.'), null, 'a withdrawal amount is not a fee');
});

test('T225: an unsupported banking fee is regenerated before display, without affecting other scenarios', async () => {
  for (const scenarioId of ['banking', 'market']) {
    const requests: Array<{ role: string; content: string }[]> = [];
    const { client } = await start({ engine: { fetchImpl: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)).messages);
      const content = requests.length === 1 ? '<vi>Phí dịch vụ là 10.000 đồng.</vi><en>The service fee is 10,000 VND.</en>'
        : '<vi>Bài tập chưa có biểu phí. Bạn thử hỏi phí mở tài khoản nhé.</vi><en>This exercise has no fee schedule. Try asking about the account opening fee.</en>';
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`);
    } } });
    const result = await run(client, { ...msg('Help me practise asking about the service fee.'), scenarioId, interactive: true });
    assert.equal(result.outcome, 'done');
    assert.equal(requests.length, scenarioId === 'banking' ? 2 : 1);
    if (scenarioId === 'banking') {
      assert.equal(viText(result.events), 'Bài tập chưa có biểu phí. Bạn thử hỏi phí mở tài khoản nhé.');
      assert.ok(!JSON.stringify(result.events).includes('10.000'));
      assert.match(requests[1].at(-1)!.content, /Previous issue: unsupported_banking_fee/);
      assert.match(requests[1].at(-1)!.content, /selecting a fee topic and earlier assistant quotes supply no fee data/);
    } else assert.equal(viText(result.events), 'Phí dịch vụ là 10.000 đồng.');
  }
});

test('T225: repeated unsupported banking fees fail within two attempts and commit nothing', async () => {
  class ObservedStore extends Store { last = newUser(); override get(id: string) { this.last = super.get(id); return this.last; } }
  const store = new ObservedStore(); let calls = 0;
  const { client } = await start({ store, engine: { fetchImpl: async () => {
    calls++;
    return new Response('data: {"choices":[{"delta":{"content":"<vi>Phí mở tài khoản là 0 đồng.</vi><en>Zero opening fee.</en>"}}]}\n\ndata: [DONE]\n\n');
  } } });
  const result = await run(client, { ...msg('Tập hỏi phí mở tài khoản.'), scenarioId: 'banking', interactive: true });
  assert.equal(result.outcome, 'error'); assert.equal(calls, 2);
  assert.equal(viText(result.events), ''); assert.ok(!result.events.some(event => event.type === 'done'));
  assert.equal((await client.getProgress()).totals.turns, 0);
  assert.deepEqual(store.last.history, {}); assert.deepEqual(store.last.activeForms, {});
});

test('T225: a transport failure cannot flush a partial unsupported banking fee', async () => {
  let calls = 0;
  const { client } = await start({ engine: { fetchImpl: async () => {
    calls++;
    return new Response('data: {"choices":[{"delta":{"content":"<vi>Phí mở tài khoản là 0 đồng."}}]}\n\n');
  } } });
  const result = await run(client, { ...msg('Tập hỏi phí mở tài khoản.'), scenarioId: 'banking', interactive: true });
  assert.equal(result.outcome, 'error'); assert.equal(calls, 1);
  assert.equal(viText(result.events), ''); assert.equal((await client.getProgress()).totals.turns, 0);
});

test('T225: banking fee checks cover visible UI text and repair without rendering invented fees', async () => {
  const { bankingFormFeeIssue } = await import('../src/response-quality.ts');
  const base = { formId: 'bank-fee-check', title: 'Choose a practice question', description: 'Choose what to ask.', submitLabel: 'Continue',
    fields: [{ id: 'topic', label: 'Topic', kind: 'choice' as const, required: true, options: ['Opening fee', 'Opening hours'] }] };
  const variants = [
    { ...base, description: 'The opening fee is 0 VND.' },
    { ...base, summary: [{ label: 'Opening fee', value: '10000 VND' }] },
    { ...base, fields: [{ ...base.fields[0], helpText: 'The opening fee is 10000 VND.' }] },
    { ...base, fields: [{ ...base.fields[0], label: 'Opening fee', options: ['0 VND', '10000 VND'] }] },
    { ...base, fields: [{ ...base.fields[0], optionDetails: [{ option: 'Opening fee', description: 'Ask about the fee.', badge: '0 VND' }] }] },
    { ...base, fields: [{ ...base.fields[0], optionDetails: [{ option: 'Opening fee', description: 'Ask about the fee.', facts: [{ label: 'Monthly fee', value: '10000 VND' }, { label: 'Topic', value: 'Account' }] }] }] },
  ];
  for (const form of variants) assert.equal(bankingFormFeeIssue(form, [], 'Help me choose a question.'), 'unsupported_banking_fee');
  assert.equal(bankingFormFeeIssue(base, [], 'Help me choose a question.'), null);
  assert.equal(bankingFormFeeIssue({ ...base, summary: [{ label: 'Withdrawal amount', value: '100000 VND' }] }, [], 'Tập hỏi rút tiền.'), null);
  const { formId: _discard, ...unsafe } = variants[1];
  const { formId: _discard2, ...safe } = base;
  const requests: Array<{ role: string; content: string }[]> = [];
  const { client } = await start({ engine: { fetchImpl: async (_url, init) => {
    requests.push(JSON.parse(String(init?.body)).messages);
    const content = requests.length === 1 ? '<vi>Bạn muốn hỏi điều gì trước?</vi><ui>' + JSON.stringify(unsafe) + '</ui>' : JSON.stringify(safe);
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`);
  } } });
  const result = await run(client, { ...msg('Help me choose a practice question.'), scenarioId: 'banking', interactive: true });
  assert.equal(result.outcome, 'done'); assert.equal(requests.length, 2);
  assert.equal(formFrom(result.events).summary, undefined);
  assert.ok(!JSON.stringify(result.events).includes('10000 VND'));
  assert.match(requests[1].at(-1)!.content, /Detected issue: unsupported_banking_fee/);
});

test('T225: explicitly requested choices can reopen UI while unrelated repeats and settled answers stay blocked', async () => {
  const { uiConversationIssue } = await import('../src/dialogue-quality.ts');
  const dish = { formId: 'dish', title: 'Choose a dish', description: 'Choose a dish to practise ordering.', submitLabel: 'Choose',
    fields: [{ id: 'dish', label: 'Dish', kind: 'choice' as const, required: true, options: ['Phở bò', 'Bánh mì thịt'] }] };
  const history = [{ role: 'assistant' as const, text: 'Bạn muốn ăn món gì?\nInteractive question: ' + JSON.stringify(dish) }];
  for (const message of ['Help me choose a dish and several preferences.', 'Could you show these practice choices in a card?', 'Giúp mình chọn món nhé.']) {
    assert.equal(uiConversationIssue(dish, history, message), null, message);
  }
  assert.equal(uiConversationIssue(dish, history, 'Quán đóng cửa lúc mấy giờ?'), 'repeated_question');
  assert.equal(uiConversationIssue(dish, history, 'Do not help me choose; tell me the opening hours.'), 'repeated_question');
  const payment = { ...dish, title: 'Payment method', fields: [{ ...dish.fields[0], label: 'Payment method', options: ['Cash', 'Card'] }] };
  assert.equal(uiConversationIssue(payment, history, 'Help me choose a dish.'), 'unsolicited_payment');
  const quantity = { ...dish, fields: [{ ...dish.fields[0], label: 'How many servings?', options: ['1 serving', '2 servings'] }] };
  assert.equal(uiConversationIssue(quantity, history, 'Help me choose a dish. I want 2 servings.'), 'answered_question');
});

test('T225: banking paperwork checklist is repaired into practice questions', async () => {
  const unsafe = { title: 'Select required documents', description: 'Choose the documents you have ready.', submitLabel: 'Continue',
    fields: [{ id: 'documents', label: 'Documents you can provide', kind: 'multi_choice', required: true, options: ['Passport', 'Residence certificate'] }] };
  const safe = { title: 'Practise asking about paperwork', description: 'Pick a question to ask staff.', submitLabel: 'Practise',
    fields: [{ id: 'question', label: 'Practice question', kind: 'choice', required: true, options: ['Tôi cần mang giấy tờ gì?', 'Tôi có thể kiểm tra yêu cầu về hồ sơ ở đâu?'] }] };
  const requests: string[] = [];
  const { client } = await start({ engine: { fetchImpl: async (_url, init) => {
    requests.push(JSON.parse(String(init?.body)).messages.at(-1).content);
    const content = requests.length === 1 ? '<vi>Bạn muốn hỏi gì về hồ sơ?</vi><ui>' + JSON.stringify(unsafe) + '</ui>' : JSON.stringify(safe);
    return new Response('data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\ndata: [DONE]\n\n');
  } } });
  const result = await run(client, { ...msg('Help me practise asking about paperwork.'), scenarioId: 'banking', interactive: true });
  assert.equal(result.outcome, 'done');
  assert.equal(requests.length, 2);
  assert.match(requests[1], /Detected issue: banking_document_checklist/);
  assert.equal(formFrom(result.events).title, safe.title);
  assert.ok(!JSON.stringify(result.events).includes('Residence certificate'));
});

test('T235: the banking follow-up receives earlier chat and the newer validated choice', async () => {
  const service = {
    title: 'Choose a service', description: 'Choose which service to practise.', submitLabel: 'Practise',
    fields: [{ id: 'service', label: 'Service', kind: 'choice', required: true, options: ['Rút tiền mặt', 'Mở tài khoản'] }],
  };
  const requests: Array<{ role: string; content: string }[]> = [];
  const { client } = await start({ engine: { fetchImpl: async (_url, init) => {
    requests.push(JSON.parse(String(init?.body)).messages);
    const content = requests.length === 2
      ? '<vi>Bạn chọn dịch vụ muốn luyện nhé.</vi><ui>' + JSON.stringify(service) + '</ui>'
      : '<vi>Bạn có thể luyện hỏi về dịch vụ đó.</vi>';
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`);
  } } });
  const bank = (text: string) => ({ ...msg(text), scenarioId: 'banking', interactive: true });
  const first = 'Mình muốn luyện hỏi rút tiền mặt.';
  assert.equal((await run(client, bank(first))).outcome, 'done');
  const form = formFrom((await run(client, bank('Cho mình chọn lại dịch vụ bằng thẻ.'))).events);
  const chosen = await run(client, {
    ...bank('Mở tài khoản'), interaction: { formId: form.formId, values: { service: 'Mở tài khoản' } },
  });
  assert.equal(chosen.outcome, 'done');
  const followUp = 'Mình nên hỏi về giấy tờ của dịch vụ vừa chọn thế nào?';
  assert.equal((await run(client, bank(followUp))).outcome, 'done');
  const dialogue = requests[3].filter(message => message.role === 'user');
  assert.equal(dialogue[0].content, first);
  assert.equal(JSON.parse(dialogue.at(-2)!.content).answers[0].value, 'Mở tài khoản');
  assert.equal(dialogue.at(-1)!.content, followUp);
});

for (const example of [
  {name: 'accepts on-topic first-pass options', opening: 'on-topic', calls: 1, showsForm: true},
  {name: 'repairs mixed first-pass options', opening: 'mixed', calls: 2, showsForm: true},
  {name: 'drops a repair about a different service', opening: 'mixed', repair: 'different-service', calls: 2, showsForm: false},
] as const) {
  test('T225: account-opening paperwork ' + example.name, async () => {
    const questions = ['Tôi cần chuẩn bị giấy tờ gì để mở tài khoản ạ?', 'Tôi có thể kiểm tra hồ sơ mở tài khoản ở đâu ạ?'];
    const mixed = [questions[0], 'Phí mở tài khoản là bao nhiêu?', 'Tôi có thể mở tài khoản online không?'];
    const other = ['Tôi cần giấy tờ gì để rút tiền?', 'Tôi có thể kiểm tra hồ sơ rút tiền ở đâu?'];
    const card = (options: string[]) => JSON.stringify({
      title: 'Choose a practice question', description: 'Pick a question about the required documents for opening an account.', submitLabel: 'Practise',
      fields: [{id: 'question', label: 'Practice question', kind: 'choice', required: true, options}],
    });
    const requests: string[] = [];
    const { client } = await start({ engine: { fetchImpl: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)).messages.at(-1).content);
      const content = requests.length === 1
        ? '<vi>Bạn có thể tập hỏi về hồ sơ mở tài khoản.</vi><ui>' + card(example.opening === 'on-topic' ? questions : mixed) + '</ui>'
        : card('repair' in example ? other : questions);
      return new Response('data: ' + JSON.stringify({choices: [{delta: {content}}]}) + '\n\ndata: [DONE]\n\n');
    } } });
    const result = await run(client, { ...msg('Mình muốn tập hỏi nhân viên cần chuẩn bị gì để mở tài khoản. Cho mình chọn giữa vài câu hỏi tiếng Việt để luyện nhé.'), scenarioId: 'banking', interactive: true });
    assert.equal(result.outcome, 'done');
    assert.equal(requests.length, example.calls);
    if (example.calls === 2) assert.match(requests[1], /Detected issue: banking_paperwork_options/);
    if (example.showsForm) assert.deepEqual(formFrom(result.events).fields[0].options, questions);
    else assert.ok(!result.events.some(event => event.type === 'error' || (event.type === 'ui_card' && event.card.type === 'scenario_form' && (event.card.data as { fields: { id: string }[] }).fields[0]?.id !== 'next_step')));
  });
}

test('T225: a spoken banking checklist is regenerated before reaching the learner', async () => {
  const requests: string[] = [];
  const { client } = await start({ engine: { fetchImpl: async (_url, init) => {
    requests.push(JSON.parse(String(init?.body)).messages.at(-1).content);
    const content = requests.length === 1
      ? '<vi>Mình sẽ liệt kê các giấy tờ thường cần: CMND/CCCD, sổ hộ khẩu, và giấy tờ chứng minh thu nhập nếu có.</vi>'
      : '<vi>Bạn có thể hỏi: Tôi cần chuẩn bị giấy tờ gì để mở tài khoản ạ?</vi>';
    return new Response('data: ' + JSON.stringify({choices: [{delta: {content}}]}) + '\n\ndata: [DONE]\n\n');
  } } });
  const result = await run(client, { ...msg('Mình muốn biết giấy tờ cần chuẩn bị để mở tài khoản.'), scenarioId: 'banking', interactive: true });
  assert.equal(result.outcome, 'done');
  assert.equal(requests.length, 2);
  assert.match(requests[1], /Previous issue: banking_document_checklist/);
  assert.ok(!JSON.stringify(result.events).includes('hộ khẩu'));
  assert.ok(JSON.stringify(result.events).includes('mở tài khoản'));
});

test('T225: optional UI repair timeout preserves speech and completes without Retry', async () => {
  let calls = 0;
  const { client } = await start({ engine: { fetchImpl: async (_url, init) => {
    if (++calls === 2) {
      return new Promise<Response>((_resolve, reject) => {
        const signal = init!.signal!;
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    }
    const content = '<vi>Bạn muốn tập hỏi về hồ sơ à?</vi><ui>{"title":"Required documents","description":"Choose documents.","submitLabel":"Continue","fields":[{"id":"doc","label":"Document","kind":"choice","required":true,"options":["Passport","ID"]}]}</ui>';
    return new Response('data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\ndata: [DONE]\n\n');
  } } }, { timeoutMs: 250 });
  const result = await run(client, { ...msg('Help me practise asking about paperwork.'), scenarioId: 'banking', interactive: true });
  assert.equal(calls, 2);
  assert.equal(result.outcome, 'done');
  assert.ok(result.events.some(event => event.type === 'ui_card'));
  assert.ok(!result.events.some(event => event.type === 'error' || (event.type === 'ui_card' && event.card.type === 'scenario_form' && (event.card.data as { fields: { id: string }[] }).fields[0]?.id !== 'next_step')));
});
