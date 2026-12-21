import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { newUser } from '../src/store.ts';
import { RateLimiter } from '../src/llm.ts';
import { dialogueIssue } from '../src/dialogue-quality.ts';
import { buildMessages } from '../src/prompt.ts';
import { resolveAddressTerms } from '../../rules-xung-ho/src/index.ts';
import { rules, renting, start, run, msg, viText, generated, uiReply, formFrom } from './llm-fixture.ts';

test('T219: quality gate preserves Vietnamese accents/emoji and only targets generic repeated closers', () => {
  const history = [{role:'assistant' as const, text:'Đây nhé. Bạn còn muốn gì nữa không?'}];
  assert.equal(dialogueIssue('Tiền mặt nhé 👍 45.000₫.'.normalize('NFD'),history,'Tiền mặt'),null);
  assert.equal(dialogueIssue('Mình sẽ給 bạn khăn giấy.',[],''),'mixed_script');
  assert.equal(dialogueIssue('Bạn muốn gì thêm không?',history,'Khăn giấy'),'repeated_closer');
  assert.equal(dialogueIssue('Bạn muốn gì thêm không?',history,'Nhắc lại câu hỏi nhé'),null);
  assert.equal(dialogueIssue('Bạn muốn gì thêm không?',history,"Don't repeat that question"),'repeated_closer');
  assert.equal(dialogueIssue('Bạn muốn ăn cay không?',[{role:'assistant',text:'Bạn muốn ăn cay không?'}],''),'repeated_question');
});

test('T219: mixed script split across chunks is repaired before any dialogue/translation/UI leaks', async () => {
  let calls=0;
  const {client}=await start({engine:{fetchImpl:async()=>{
    const content=++calls===1 ? '<vi>Mình sẽ給 bạn khăn giấy.</vi><en>Abandoned translation</en><ui>null</ui>' : '<vi>Khăn giấy đây nhé.</vi><en>Here are the napkins.</en>';
    return new Response([...content].map(c=>`data: ${JSON.stringify({choices:[{delta:{content:c}}]})}\n\n`).join('')+'data: [DONE]\n\n');
  }}});
  const r=await run(client,{...msg('Khăn giấy nhé'),interactive:true});
  assert.equal(r.outcome,'done'); assert.equal(calls,2); assert.equal(viText(r.events),'Khăn giấy đây nhé.');
  assert.ok(!JSON.stringify(r.events).includes('給')); assert.ok(!JSON.stringify(r.events).includes('Abandoned'));
  assert.equal((await client.getProgress()).totals.turns,1);
});

test('T219: repeated generic closer is rewritten, not silently stripped from speech', async () => {
  let calls=0;
  const {client}=await start({engine:{fetchImpl:async()=>{
    const content=++calls<3 ? '<vi>Đây nhé. Bạn còn muốn gì nữa không?</vi><en>Here. Anything else?</en>' : '<vi>Tổng là 45.000 đồng.</vi><en>The total is 45,000 dong.</en>';
    return new Response(`data: ${JSON.stringify({choices:[{delta:{content}}]})}\n\ndata: [DONE]\n\n`);
  }}});
  assert.equal((await run(client,{...msg('Cho thêm rau'),interactive:true})).outcome,'done');
  const r=await run(client,{...msg('Tổng bao nhiêu?'),interactive:true});
  assert.equal(calls,3); assert.equal(r.outcome,'done'); assert.equal(viText(r.events),'Tổng là 45.000 đồng.');
});

test('T219: repeated quality failure stops at two calls without displaying or committing bad text', async () => {
  let calls=0;
  const {client}=await start({engine:{fetchImpl:async()=>{calls++;return new Response('data: {"choices":[{"delta":{"content":"<vi>你好</vi><en>Hi</en>"}}]}\n\ndata: [DONE]\n\n');}}});
  const r=await run(client,{...msg('Chào bạn'),interactive:true});
  assert.equal(calls,2); assert.equal(r.outcome,'error'); assert.equal(viText(r.events),'');
  assert.equal((await client.getProgress()).totals.turns,0);
});

test('T219: quality recovery respects limiter instead of starting an unbudgeted provider call', async () => {
  let calls=0;
  const {client}=await start({engine:{limiter:new RateLimiter(1),fetchImpl:async()=>{calls++;return new Response('data: {"choices":[{"delta":{"content":"<vi>給</vi>"}}]}\n\ndata: [DONE]\n\n');}}});
  const r=await run(client,{...msg('Khăn giấy'),interactive:true});
  assert.equal(calls,1); assert.equal(r.outcome,'error'); assert.equal(viText(r.events),'');
  assert.ok(JSON.stringify(r.events).includes('Too many AI requests'));
});

test('T220: currency normalization and narrow quote guard do not invent a cart', async () => {
  const { dongAmounts, changedQuote } = await import('../src/response-quality.ts');
  assert.deepEqual(dongAmounts('45\u202f000 đ, 10.000 đồng, 55k, 55000 VND'), [45000,10000,55000,55000]);
  const h = [{role:'assistant' as const,text:'Cho thêm rau nhé, giá 45.000 đ.'}];
  assert.ok(changedQuote('Tổng cộng 95.000 đ.',h,'Tổng bao nhiêu vậy?'));
  assert.equal(changedQuote('Tổng 45 nghìn.',h,'Tổng bao nhiêu vậy?'),false);
  assert.equal(changedQuote('Tổng 90.000 đ.',h,'Cho hai phần'),false);
  assert.equal(changedQuote('Tổng 90.000 đ.',[{role:'assistant',text:'Mỗi phần 45.000 đ.'}],'Tổng bao nhiêu vậy?'),false);
});

test('T220: changed total is rewritten before emission; only corrected turn commits', async () => {
  let calls=0;
  const {client}=await start({engine:{fetchImpl:async()=>{
    const content=++calls===2 ? '<vi>Tổng cộng 95.000 đ.</vi><en>Wrong total</en>' : '<vi>Giá 45.000 đ nhé.</vi><en>That is 45,000 dong.</en>';
    return new Response(`data: ${JSON.stringify({choices:[{delta:{content}}]})}\n\ndata: [DONE]\n\n`);
  }}});
  await run(client,{...msg('Một phần nhé'),interactive:true});
  const r=await run(client,{...msg('Tổng bao nhiêu vậy?'),interactive:true});
  assert.equal(r.outcome,'done'); assert.equal(calls,3); assert.ok(!JSON.stringify(r.events).includes('95.000'));
  assert.equal((await client.getProgress()).totals.turns,2);
});

test('T220: UI descriptions are repaired to English while preserving Vietnamese options', async () => {
  let calls=0;
  const form=generated('Choose your dish');
  form.fields[0].optionDetails=form.fields[0].options.map((option:string)=>({option,description:'Noodles mềm, thịt mềm'}));
  const fixed=structuredClone(form);
  fixed.fields[0].optionDetails.forEach((d:{description:string})=>d.description='Soft noodles and tender meat');
  const {client}=await start({engine:{fetchImpl:async()=>{
    const content=++calls===1 ? uiReply(form) : JSON.stringify(fixed);
    return new Response(`data: ${JSON.stringify({choices:[{delta:{content}}]})}\n\ndata: [DONE]\n\n`);
  }}});
  const r=await run(client,{...msg('Compare dishes'),interactive:true});
  assert.equal(r.outcome,'done'); assert.equal(calls,2);
  assert.equal(formFrom(r.events).fields[0].optionDetails[0].description,'Soft noodles and tender meat');
  assert.equal(formFrom(r.events).fields[0].options[0],form.fields[0].options[0]);
});

test('T226: still-mixed UI after repair is dropped and the spoken turn is committed', async () => {
  let calls=0; const form=generated('Choose your dish');form.description='Chọn món nhé';
  const {client}=await start({engine:{fetchImpl:async()=>{
    const content=++calls===1 ? uiReply(form) : JSON.stringify(form);
    return new Response(`data: ${JSON.stringify({choices:[{delta:{content}}]})}\n\ndata: [DONE]\n\n`);
  }}});
  const r=await run(client,{...msg('Compare dishes'),interactive:true});
  assert.equal(r.outcome,'done'); assert.equal(calls,2);
  assert.ok(!r.events.some(e=>e.type==='ui_card' && e.card.type === 'scenario_form' && (e.card.data as { fields: { id: string }[] }).fields[0]?.id !== 'next_step'));
  assert.equal((await client.getProgress()).totals.turns,1);
});

test('T220: old quotes survive recent-message truncation within the memory budget', () => {
  const u=newUser();
  const history=[{role:'assistant' as const,text:'Giá 45.000 đồng nhé.'},...Array.from({length:12},(_,i)=>({role:(i%2?'assistant':'user') as 'assistant'|'user',text:'Short practice turn '+i}))];
  const result=resolveAddressTerms({learner:{age:28},counterpart:{gender:'male',ageRange:'over50'},relationship:'landlord'},rules);
  const messages=buildMessages({scenario:renting,profile:u.profile,result,history,userMessage:'Tổng bao nhiêu vậy?',interactive:true});
  assert.ok(messages.some(m=>m.role==='assistant' && m.content.includes('45.000 đồng')));
  assert.ok(!messages[0].content.includes('45.000 đồng'));
  assert.ok(messages.slice(1,-1).reduce((sum,m)=>sum+m.content.length,0)<=10000);
});

test('T220: repeated price drift fails without leaking or committing a new total', async () => {
  let calls=0;
  const {client}=await start({engine:{fetchImpl:async()=>{
    const content=++calls===1 ? '<vi>Giá 45.000 đ nhé.</vi>' : '<vi>Tổng cộng 95.000 đ.</vi>';
    return new Response(`data: ${JSON.stringify({choices:[{delta:{content}}]})}\n\ndata: [DONE]\n\n`);
  }}});
  await run(client,{...msg('Một phần nhé'),interactive:true});
  const r=await run(client,{...msg('Tổng bao nhiêu vậy?'),interactive:true});
  assert.equal(r.outcome,'error'); assert.equal(calls,3); assert.equal(viText(r.events),'');
  assert.equal((await client.getProgress()).totals.turns,1);
});

test('T220: comparison facts and badges use English; option names can remain Vietnamese', async () => {
  const {uiNeedsEnglish}=await import('../src/response-quality.ts');
  const form={...generated(),formId:'generated-test'};
  form.fields[0].optionDetails=form.fields[0].options.map((option:string)=>({option,description:'Soft noodles',facts:[{label:'Texture',value:'Noodles mềm'},{label:'Serving',value:'In a bowl'}]}));
  assert.ok(uiNeedsEnglish(form));
  form.fields[0].optionDetails.forEach((d:{facts:{label:string,value:string}[]})=>d.facts[0].value='Soft noodles');
  assert.equal(uiNeedsEnglish(form),false);
});

test('T220: a single extra price or unit price for multiple servings is not a total anchor', async () => {
  const {changedQuote}=await import('../src/response-quality.ts');
  assert.equal(changedQuote('Tổng 55.000 đồng.',[{role:'assistant',text:'Phở 45.000 đồng.'},{role:'user',text:'Thêm trà nhé'},{role:'assistant',text:'Trà 10.000 đồng.'}],'Tổng bao nhiêu vậy?'),false);
  assert.equal(changedQuote('Tổng 90.000 đồng.',[{role:'user',text:'Hai phần nhé'},{role:'assistant',text:'Phở 45.000 đồng.'}],'Tổng bao nhiêu vậy?'),false);
  assert.ok(changedQuote('Tổng 95.000 đồng.',[{role:'assistant',text:'Phở 45.000 đồng.'},{role:'assistant',text:'Tổng 55.000 đồng.'}],'Tổng bao nhiêu vậy?'));
  const quotes=[{role:'assistant' as const,text:'Phở 45.000 đồng, trà 10.000 đồng.'},{role:'assistant' as const,text:'Tổng 55.000 đồng.'}];
  assert.equal(changedQuote('45.000 đồng + 10.000 đồng = 55.000 đồng.',quotes,'Tổng bao nhiêu vậy?'),false);
  assert.ok(changedQuote('Tổng 45.000 đồng.',quotes,'Tổng bao nhiêu vậy?'));
});

test('T221: payment is learner-led; tea and price questions are not payment choices', async () => {
  const {asksPaymentMethod,paymentQuestion}=await import('../src/dialogue-quality.ts');
  assert.equal(dialogueIssue('Bạn muốn trả tiền mặt hay thẻ?',[],'Tổng bao nhiêu vậy?'),'unsolicited_payment');
  assert.equal(dialogueIssue('Bạn muốn thanh toán thế nào?',[],'Mình trả tiền mặt nhé.'),'unsolicited_payment');
  assert.equal(dialogueIssue('Bạn muốn trả tiền mặt hay thẻ?',[],'Mình có thể thanh toán bằng cách nào?'),null);
  assert.ok(asksPaymentMethod('Can I pay by card?')); assert.equal(asksPaymentMethod('Đừng hỏi thanh toán nữa'),false);
  assert.equal(paymentQuestion('Bạn muốn uống trà đá không?'),false);
  assert.equal(dialogueIssue('Tiền mặt nhé.',[],'Mình trả tiền mặt nhé.'),null);
});

test('T221: repeated/answered questions trigger recovery but repeat and change remain possible', () => {
  const h=[{role:'assistant' as const,text:'Bạn muốn ăn cay không?'}];
  assert.equal(dialogueIssue('Bạn muốn ăn cay không?',h,'Thêm rau nhé'),'repeated_question');
  assert.equal(dialogueIssue('Bạn muốn ăn cay không?',h,'Nhắc lại nhé'),null);
  assert.equal(dialogueIssue('Bạn muốn ăn cay không?',h,'Đổi món khác nhé'),null);
  assert.equal(dialogueIssue('Bạn muốn bao nhiêu phần?',[],'Một phần phở nhé'),'answered_question');
  assert.equal(dialogueIssue('Bạn muốn ăn cay không?',[],'Không cay nhé'),'answered_question');
  assert.equal(dialogueIssue('Ăn ở đây hay mang về?',[],'Ăn ở đây nhé'),'answered_question');
  assert.equal(dialogueIssue('Mình ghi nhận. Bạn cần gì?',[],'Tiền mặt nhé'),'administrative_tone');
  assert.equal(dialogueIssue('Bạn muốn bao nhiêu phần?',[],JSON.stringify({type:'ui_response',question:'One serving?',answers:[{value:'Not sure'}]})),null);
});

test('T221: unsolicited payment is rewritten before leaking speech or translation', async () => {
  let calls=0;
  const {client}=await start({engine:{fetchImpl:async()=>{
    const content=++calls===1 ? '<vi>Tổng 55.000 đồng. Bạn trả tiền mặt hay thẻ?</vi><en>Cash or card?</en>' : '<vi>Tổng 55.000 đồng.</vi><en>The total is 55,000 VND.</en>';
    return new Response(`data: ${JSON.stringify({choices:[{delta:{content}}]})}\n\ndata: [DONE]\n\n`);
  }}});
  const r=await run(client,{...msg('Tổng bao nhiêu vậy?'),interactive:true});
  assert.equal(r.outcome,'done'); assert.equal(calls,2); assert.ok(!JSON.stringify(r.events).includes('hay thẻ'));
  assert.equal((await client.getProgress()).totals.turns,1);
});

test('T221: payment UI is repaired away unless learner asks about payment methods', async () => {
  let calls=0; const form={title:'Choose payment',description:'How would you like to pay?',submitLabel:'Choose',fields:[{id:'method',label:'Payment method',kind:'choice',required:true,options:['Cash','Card']}]};
  const {client}=await start({engine:{fetchImpl:async()=>{
    const content=++calls===1 ? '<vi>Tổng 55.000 đồng.</vi><ui>'+JSON.stringify(form)+'</ui>' : 'null';
    return new Response(`data: ${JSON.stringify({choices:[{delta:{content}}]})}\n\ndata: [DONE]\n\n`);
  }}});
  const r=await run(client,{...msg('Tổng bao nhiêu vậy?'),interactive:true});
  assert.equal(r.outcome,'done'); assert.equal(calls,2); assert.ok(!r.events.some(e=>e.type==='ui_card' && e.card.type === 'scenario_form' && (e.card.data as { fields: { id: string }[] }).fields[0]?.id !== 'next_step'));
  const {uiConversationIssue}=await import('../src/dialogue-quality.ts');
  assert.equal(uiConversationIssue({...form,formId:'test'} as any,[],'How can I pay?'),null);
});

test('T221: repeated invalid payment reply does not commit and remains bounded', async () => {
  let calls=0; const {client}=await start({engine:{fetchImpl:async()=>{calls++;return new Response('data: {"choices":[{"delta":{"content":"<vi>Bạn trả tiền mặt hay thẻ?</vi>"}}]}\n\ndata: [DONE]\n\n');}}});
  const r=await run(client,{...msg('Thêm rau nhé'),interactive:true});
  assert.equal(r.outcome,'error'); assert.equal(calls,2); assert.equal(viText(r.events),''); assert.equal((await client.getProgress()).totals.turns,0);
});

test('T221: UI repetition respects changed alternatives and explicit reopening; submitted values count as answers', async () => {
  const {uiConversationIssue,asksPaymentMethod}=await import('../src/dialogue-quality.ts');
  const form={...generated(),formId:'example'};
  const history=[{role:'assistant' as const,text:'Chọn nhé.\nInteractive question: '+JSON.stringify(form)}];
  assert.equal(uiConversationIssue(form,history,'Thêm rau nhé'),'repeated_question');
  assert.equal(uiConversationIssue(form,history,'Đổi món nhé'),null);
  const different=structuredClone(form);different.fields[0].options=['Rice','Noodles'];
  assert.equal(uiConversationIssue(different,history,'What else is available?'),null);
  const spice={...form,fields:[{id:'spice',label:'Spice level',kind:'choice' as const,required:true,options:['Not spicy','Spicy']}]};
  assert.equal(uiConversationIssue(spice,[],JSON.stringify({type:'ui_response',question:'Spice?',answers:[{value:'Not spicy'}]})),'answered_question');
  assert.equal(asksPaymentMethod('Có thêm rau không?'),false);
});

test('T221: explicitly requested payment form still reaches the learner', async () => {
  const form={title:'Choose payment',description:'Choose a practice payment method.',submitLabel:'Choose',fields:[{id:'method',label:'Payment method',kind:'choice',required:true,options:['Cash','Card']}]};
  const {client}=await start({engine:{fetchImpl:async()=>{
    const content='<vi>Bạn muốn trả tiền mặt hay thẻ?</vi><ui>'+JSON.stringify(form)+'</ui>';
    return new Response(`data: ${JSON.stringify({choices:[{delta:{content}}]})}\n\ndata: [DONE]\n\n`);
  }}});
  const r=await run(client,{...msg('How can I pay?'),interactive:true});
  assert.equal(r.outcome,'done'); assert.equal(formFrom(r.events).title,'Choose payment');
});

test('T222: corporate closings are rewritten while ordinary goodbyes remain valid', () => {
  for(const text of ['Rất vui được phục vụ, hẹn gặp lại nhé!','Cảm ơn bạn đã tin tưởng lựa chọn chúng tôi.','Mình luôn sẵn sàng hỗ trợ bạn.']) assert.equal(dialogueIssue(text,[],'Cảm ơn, tạm biệt.'),'formulaic_closing');
  for(const text of ['Hẹn gặp lại nhé!','Chào cháu nhé.','Cảm ơn bạn!','Mai cháu cứ đến xem nhé.']) assert.equal(dialogueIssue(text,[],'Tạm biệt.'),null);
  assert.equal(dialogueIssue('Rất vui được phục vụ.',[],'Nhắc lại câu đó nhé'),null);
  assert.equal(dialogueIssue('Bạn còn cần gì nữa không?',[],'Cảm ơn, mình về trước nhé.'),'closing_reopens');
  assert.equal(dialogueIssue('Bạn muốn xem lúc mấy giờ?',[],'Cảm ơn, chiều mai xem phòng được không?'),null);
});

test('T222: goodbye prevents new UI, but a thank-you with another request does not', async () => {
  const {uiConversationIssue}=await import('../src/dialogue-quality.ts');
  const form={...generated(),formId:'test'};
  assert.equal(uiConversationIssue(form,[],'Cảm ơn, lần sau mình quay lại.'),'closing_reopens');
  assert.equal(uiConversationIssue(form,[],'Cảm ơn, giúp mình chọn món nhé.'),null);
});

test('T222: formulaic closing is regenerated before display without replacing it with a canned reply', async () => {
  let calls=0;
  const {client}=await start({engine:{fetchImpl:async()=>{
    const content=++calls===1 ? '<vi>Rất vui được phục vụ, hẹn gặp lại!</vi><en>Glad to serve you.</en>' : '<vi>Hẹn gặp lại nhé!</vi><en>See you!</en>';
    return new Response(`data: ${JSON.stringify({choices:[{delta:{content}}]})}\n\ndata: [DONE]\n\n`);
  }}});
  const r=await run(client,{...msg('Cảm ơn, tạm biệt.'),interactive:true});
  assert.equal(r.outcome,'done'); assert.equal(calls,2); assert.equal(viText(r.events),'Hẹn gặp lại nhé!');assert.ok(!JSON.stringify(r.events).includes('Glad to serve'));
});

test('T222: a goodbye keeps its greeting verb; bare address acknowledgements are allowed mid-conversation', () => {
  assert.equal(dialogueIssue('Cháu nhé, hẹn gặp chiều mai.',[],'Cháu cảm ơn bác. Tạm biệt.'),'incomplete_closing');
  assert.equal(dialogueIssue('Chào cháu nhé, hẹn gặp chiều mai.',[],'Cháu cảm ơn bác. Tạm biệt.'),null);
  assert.equal(dialogueIssue('Cháu nhé.',[],'Ai sẽ đến xem phòng?'),null);
});

test('T223: keep requested mass and equivalent grams, allow explicit count changes', async()=>{
  const {marketIssue,massGrams}=await import('../src/response-quality.ts');
  assert.deepEqual(massGrams('Một ký, nửa ký, 0,5 kg, 500 gram'),[1000,500,500,500]);
  assert.equal(marketIssue('Xoài một trái 30.000 đồng.',[],'Cho một ký xoài nhé.'),'changed_mass');
  assert.equal(marketIssue('Một trái nhé.',[],'Cho một ký nhé. Một ký bao nhiêu?'),'changed_mass');
  assert.equal(marketIssue('500 gram nhé.',[],'Đổi thành nửa ký thôi.'),null);
  assert.equal(marketIssue('Một ký nhé.',[],'Nửa ký thôi.'),'changed_mass');
  const history=[{role:'user' as const,text:'Một ký nhé.'},{role:'user' as const,text:'Đổi thành hai trái nhé.'}];
  assert.equal(marketIssue('Hai trái nhé.',history,'Cho xin túi'),null);
});

test('T223: bag request is not consent; price inquiry and explicit acceptance are distinct', async()=>{
  const {marketIssue}=await import('../src/response-quality.ts');
  assert.equal(marketIssue('Một túi 5.000 đồng nhé. Tổng 35.000 đồng.',[],'Cho xin một túi nhé.'),'unaccepted_bag_fee');
  assert.equal(marketIssue('Túi đây, tổng 30.000 đồng nhé.',[],'Cho xin một túi nhé.'),null);
  assert.equal(marketIssue('Túi giá 5.000 đồng.',[],'Túi giá bao nhiêu?'),null);
  assert.equal(marketIssue('Phí túi 5.000 đồng, tổng 35.000 đồng.',[],'Đồng ý phí túi 5.000 đồng.'),null);
  assert.equal(marketIssue('Phí túi 5.000 đồng.',[{role:'user',text:'Đồng ý phí túi 5.000 đồng.'}],'Không lấy túi nữa.'),'unaccepted_bag_fee');
});

test('T223: wrong fruit count is regenerated before it reaches the learner', async()=>{
  let calls=0;const {client}=await start({engine:{fetchImpl:async()=>{
    const content=++calls===1?'<vi>Xoài một trái 30.000 đồng.</vi>':'<vi>Một ký xoài 30.000 đồng nhé.</vi>';
    return new Response(`data: ${JSON.stringify({choices:[{delta:{content}}]})}\n\ndata: [DONE]\n\n`);
  }}});
  const r=await run(client,{...msg('Cho một ký xoài nhé.'),scenarioId:'market',interactive:true});
  assert.equal(r.outcome,'done');assert.equal(calls,2);assert.equal(viText(r.events),'Một ký xoài 30.000 đồng nhé.');
});

test('T223: repeated invented bag fees fail boundedly without display or progress commit', async()=>{
  let calls=0;const {client}=await start({engine:{fetchImpl:async()=>{calls++;return new Response('data: {"choices":[{"delta":{"content":"<vi>Một túi 5.000 đồng nhé.</vi>"}}]}\n\ndata: [DONE]\n\n');}}});
  const r=await run(client,{...msg('Cho xin một túi nhé.'),scenarioId:'market',interactive:true});
  assert.equal(r.outcome,'error');assert.equal(calls,2);assert.equal(viText(r.events),'');assert.equal((await client.getProgress()).totals.turns,0);
});

test('T223: fee hidden in a new total or comma clause is rejected; free bag and unchanged total remain valid', async()=>{
  const {marketIssue}=await import('../src/response-quality.ts');
  const history=[{role:'assistant' as const,text:'Một ký xoài 30.000 đồng.'}];
  assert.equal(marketIssue('Tổng 35.000 đồng.',history,'Cho xin túi nhé.'),'unaccepted_bag_fee');
  assert.equal(marketIssue('Một túi 5.000 đồng, tổng 35.000 đồng.',[],'Cho xin túi nhé.'),'unaccepted_bag_fee');
  assert.equal(marketIssue('Túi miễn phí, tổng 30.000 đồng.',history,'Cho xin túi nhé.'),null);
  assert.equal(marketIssue('Túi không tính phí. Tổng 30.000 đồng.',history,'Cho xin túi nhé.'),null);
  assert.equal(marketIssue('Phí túi 5.000 đồng.',[],'Đồng ý phí túi, tôi dùng túi này.'),null);
});

test('T223: UI summary cannot reintroduce an unaccepted bag fee after valid speech', async()=>{
  let calls=0;const form={...generated(),summary:[{label:'Bag fee',value:'5000 VND'}]};
  const {client}=await start({engine:{fetchImpl:async()=>{
    const content=++calls===1?'<vi>Túi đây nhé.</vi><ui>'+JSON.stringify(form)+'</ui>':'null';
    return new Response(`data: ${JSON.stringify({choices:[{delta:{content}}]})}\n\ndata: [DONE]\n\n`);
  }}});
  const r=await run(client,{...msg('Cho xin túi nhé.'),scenarioId:'market',interactive:true});
  assert.equal(r.outcome,'done');assert.equal(calls,2);assert.ok(!r.events.some(e=>e.type==='ui_card' && e.card.type === 'scenario_form' && (e.card.data as { fields: { id: string }[] }).fields[0]?.id !== 'next_step'));
});

test('T223: currency abbreviation k is not the first letter of ký/kí/kilogram', async()=>{
  const {dongAmounts}=await import('../src/response-quality.ts');
  assert.deepEqual(dongAmounts('1 ký xoài 120.000 đồng.'),[120000]);
  assert.deepEqual(dongAmounts('1 kí, 2 kg, 3 kilogram, 80k.'),[80000]);
  assert.deepEqual(dongAmounts('0,5 ký giá 60.000₫, túi 0 đồng.'),[60000,0]);
});
