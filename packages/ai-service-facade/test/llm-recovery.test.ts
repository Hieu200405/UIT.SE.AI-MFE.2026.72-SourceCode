import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFacadeClient } from '@app/facade-client';
import { newUser, pushHistory } from '../src/store.ts';
import { DailyBudget, RateLimiter, streamCompletion, retryAfterDelay } from '../src/llm.ts';
import { buildMessages } from '../src/prompt.ts';
import { resolveAddressTerms } from '../../rules-xung-ho/src/index.ts';
import { rules, renting, FULL, fake, reset, start, run, msg, viText, generated, uiReply, formFrom } from './llm-fixture.ts';

test('one schema repair recovers UI without repeating speech or leaking JSON', async () => {
  let calls = 0;
  const { client } = await start({ engine: { fetchImpl: async () => {
    const content = ++calls === 1 ? '<vi>Chọn món nhé.</vi><en>Choose a dish.</en><ui>{broken}</ui>' : JSON.stringify(generated());
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`);
  } } });
  const r = await run(client, { ...msg('Help me choose'), interactive: true });
  assert.equal(calls, 2); assert.equal(r.outcome, 'done'); formFrom(r.events);
  assert.equal(viText(r.events), 'Chọn món nhé.');
  assert.equal((await client.getProgress()).totals.turns, 1);
});

test('Groq GPT-OSS uses documented completion budget and low reasoning; other providers stay compatible', async () => {
  for (const baseUrl of ['https://api.groq.com/openai/v1', 'https://other.invalid/v1']) {
    let body: any;
    for await (const _ of streamCompletion({ baseUrl, apiKey: 'test', model: 'openai/gpt-oss-120b', maxTokens: 2400 }, [], undefined, async (_url, init) => { body = JSON.parse(String(init?.body)); return new Response('data: [DONE]\n\n'); })) {}
    if (baseUrl.includes('api.groq.com')) { assert.equal(body.max_completion_tokens, 2400); assert.equal(body.reasoning_effort, 'low'); assert.equal(body.include_reasoning, false); assert.equal(body.max_tokens, undefined); }
    else { assert.equal(body.max_tokens, 2400); assert.equal(body.reasoning_effort, undefined); }
  }
});

test('T215: UI-only output recovers once without leaking abandoned translation/UI', async () => {
  let calls = 0;
  const { client } = await start({ engine: { fetchImpl: async () => {
    const content = ++calls === 1 ? `<en>Abandoned translation</en><ui>${JSON.stringify(generated('Abandoned UI'))}</ui>` : uiReply(generated('Recovered UI'));
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`);
  } } });
  const r = await run(client, { ...msg('Help choose'), interactive: true });
  assert.equal(calls, 2); assert.equal(r.outcome, 'done');
  assert.equal(formFrom(r.events).title, 'Recovered UI');
  assert.ok(!JSON.stringify(r.events).includes('Abandoned'));
  assert.equal(r.events.filter((e) => e.type === 'done').length, 1);
  assert.equal((await client.getProgress()).totals.turns, 1);
});

test('T215: repeated empty output stops after two calls and commits nothing', async () => {
  let calls = 0;
  const { client } = await start({ engine: { fetchImpl: async () => { calls++; return new Response('data: [DONE]\n\n'); } } });
  const r = await run(client, { ...msg('Help choose'), interactive: true });
  assert.equal(calls, 2); assert.equal(r.outcome, 'error');
  assert.equal((await client.getProgress()).totals.turns, 0);
});

test('T215: empty recovery obeys rate limiter without a second provider call', async () => {
  let calls = 0;
  const { client } = await start({ engine: { limiter: new RateLimiter(1), fetchImpl: async () => { calls++; return new Response('data: [DONE]\n\n'); } } });
  const r = await run(client, { ...msg('Help choose'), interactive: true });
  assert.equal(calls, 1); assert.equal(r.outcome, 'error');
  assert.ok(JSON.stringify(r.events).includes('Too many AI requests'));
});

test('T216: early network failure recovers once, commits once; repeated failure stops', async () => {
  for (const recover of [true, false]) {
    let calls = 0;
    const { client } = await start({ engine: { fetchImpl: async () => {
      calls++;
      if (calls === 1 || !recover) throw new TypeError('fetch failed');
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: FULL } }] })}\n\ndata: [DONE]\n\n`);
    } } });
    const r = await run(client, { ...msg('Continue'), interactive: true });
    assert.equal(calls, 2); assert.equal(r.outcome, recover ? 'done' : 'error');
    assert.equal((await client.getProgress()).totals.turns, recover ? 1 : 0);
  }
});

test('T216: network after spoken text never replays the response', async () => {
  let calls = 0;
  const { client } = await start({ engine: { fetchImpl: async () => {
    calls++;
    return new Response(new ReadableStream({ start(c) {
      c.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"<vi>Được rồi"}}]}\n\n'));
      setTimeout(() => c.error(new Error('connection lost')), 20);
    } }));
  } } });
  const r = await run(client, { ...msg('Continue'), interactive: true });
  assert.equal(calls, 1); assert.equal(r.outcome, 'error'); assert.equal(viText(r.events), 'Được rồi');
  assert.equal((await client.getProgress()).totals.turns, 0);
});

test('T234: an interrupted interactive reply recovers only before Vietnamese dialogue', async () => {
  for (const partial of ['', '<vi>Được rồi']) {
    let calls = 0;
    const { client } = await start({ engine: { fetchImpl: async () => {
      if (++calls === 1) {
        // EOF without a stop event or [DONE].
        return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: partial } }] })}\n\n`);
      }
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: FULL } }] })}\n\ndata: [DONE]\n\n`);
    } } });
    const r = await run(client, { ...msg('Continue'), interactive: true });
    assert.equal(calls, partial ? 1 : 2);
    assert.equal(r.outcome, partial ? 'error' : 'done');
    assert.equal((await client.getProgress()).totals.turns, partial ? 0 : 1);
    if (partial) assert.equal(viText(r.events), 'Được rồi');
  }
});

test('T216: abort during network backoff prevents another provider call', async () => {
  const ac = new AbortController(); let calls = 0;
  const { client } = await start({ engine: { fetchImpl: async () => { calls++; setTimeout(() => ac.abort(), 40); throw new TypeError('network'); } } });
  const r = await run(client, { ...msg('Continue'), interactive: true }, { signal: ac.signal });
  assert.equal(r.outcome, 'aborted'); await new Promise(r => setTimeout(r, 850)); assert.equal(calls, 1);
});

test('T216: older free-text payment decision remains user data after 14 turns', () => {
  const u = newUser(); pushHistory(u, 'renting', [{ role: 'user', text: 'Mình trả tiền mặt nhé.' }]);
  for (let i = 0; i < 14; i++) pushHistory(u, 'renting', [{ role: 'user', text: `Question ${i}` }, { role: 'assistant', text: `Answer ${i}` }]);
  const result = resolveAddressTerms({ learner: { age: 28 }, counterpart: { gender: 'male', ageRange: 'over50' }, relationship: 'landlord' }, rules);
  const m = buildMessages({ scenario: renting, profile: u.profile, result, history: u.history.renting, userMessage: 'More napkins please', interactive: true });
  assert.ok(m.some(x => x.role === 'user' && x.content.includes('Mình trả tiền mặt nhé.')));
  assert.ok(!m[0].content.includes('Mình trả tiền mặt nhé.'));
  assert.ok(m.slice(1, -1).reduce((n,x) => n+x.content.length,0) <= 10000);
});

test('T216: network recovery obeys limiter and shares empty-recovery attempt cap', async () => {
  for (const limited of [true, false]) {
    let calls = 0;
    const { client } = await start({ engine: { limiter: new RateLimiter(limited ? 1 : 100), fetchImpl: async () => {
      if (++calls === 1) throw new TypeError('network');
      return new Response('data: [DONE]\n\n');
    } } });
    const r = await run(client, { ...msg('Continue'), interactive: true });
    assert.equal(r.outcome, 'error'); assert.equal(calls, limited ? 1 : 2);
    assert.equal((await client.getProgress()).totals.turns, 0);
  }
});

test('T216: assistant UI history is context, not a reply-shaped form template', () => {
  const result = resolveAddressTerms({ learner: { age: 28 }, counterpart: { gender: 'male', ageRange: 'over50' }, relationship: 'landlord' }, rules);
  const text = 'Chọn nhé.\nInteractive question: ' + JSON.stringify(generated('Payment'));
  const m = buildMessages({ scenario: renting, profile: newUser().profile, result, history: [{ role: 'assistant', text }], userMessage: 'Có trà đá không?', interactive: true });
  assert.ok(!m[1].content.includes('Interactive question:'));
  assert.ok(!m[1].content.includes('"fields":'));
  assert.ok(m[1].content.includes('Previously displayed UI context'));
  assert.ok(m[1].content.includes('Phở'));
});

test('T217: Retry-After seconds/date and malformed bounds are safe', () => {
  const now = Date.UTC(2026, 10, 18, 0, 0, 0);
  assert.equal(retryAfterDelay('12', now), 12000);
  assert.equal(retryAfterDelay(new Date(now + 90000).toUTCString(), now), 90000);
  for (const raw of [null, '', 'secret-key', '-2', 'NaN', '1.2', new Date(now - 1000).toUTCString()]) assert.equal(retryAfterDelay(raw, now), 60000);
  assert.equal(retryAfterDelay('0', now), 1000);
  assert.equal(retryAfterDelay('9999999999', now), 86400000);
});

test('T217: cooldown and local RPM expire independently and never shorten an existing block', () => {
  let now = 0; const limiter = new RateLimiter(1, () => now);
  assert.ok(limiter.tryAcquire()); limiter.blockFor(90000); limiter.blockFor(1000);
  now = 60001; assert.equal(limiter.tryAcquire(), false); assert.equal(limiter.retryAfterMs(), 29999);
  now = 90000; assert.equal(limiter.retryAfterMs(), 0); assert.ok(limiter.tryAcquire());
  assert.equal(limiter.retryAfterMs(), 60000);
});

test('T217: provider 429 blocks other users without provider or budget calls; recovers after deadline', async () => {
  let now = 0; let calls = 0; let reservations = 0;
  class CountingBudget extends DailyBudget { override tryReserve(chars: number) { reservations++; return super.tryReserve(chars); } }
  const { client, base } = await start({ engine: { limiter: new RateLimiter(100, () => now), budget: new CountingBudget(0), fetchImpl: async () => {
    if (++calls === 1) return new Response('private provider details', { status: 429, headers: { 'retry-after': '90' } });
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: FULL } }] })}\n\ndata: [DONE]\n\n`);
  } } });
  const first = await run(client, { ...msg('Hello'), interactive: true });
  assert.equal(first.outcome, 'error'); assert.ok(JSON.stringify(first.events).includes('90 seconds'));
  const other = createFacadeClient({ baseUrl: base, anonymousId: 't217-another-learner' });
  now = 30000;
  const blocked = await run(other, { ...msg('Hello'), interactive: true });
  assert.equal(blocked.outcome, 'error'); assert.ok(JSON.stringify(blocked.events).includes('60 seconds'));
  assert.equal(calls, 1); assert.equal(reservations, 1);
  assert.equal((await client.getProgress()).totals.turns, 0); assert.equal((await other.getProgress()).totals.turns, 0);
  now = 90000;
  assert.equal((await run(other, { ...msg('Hello'), interactive: true })).outcome, 'done');
  assert.equal(calls, 2); assert.equal(reservations, 2);
});

test('T226: schema repair 429 preserves speech and starts the shared cooldown', async () => {
  let calls = 0;
  const { client } = await start({ engine: { limiter: new RateLimiter(100), fetchImpl: async () => {
    if (++calls === 1) return new Response('data: {"choices":[{"delta":{"content":"<vi>Chọn nhé.</vi><ui>{broken}</ui>"}}]}\n\ndata: [DONE]\n\n');
    return new Response('', { status: 429, headers: { 'retry-after': '30' } });
  } } });
  const first = await run(client, { ...msg('Choose'), interactive: true });
  assert.equal(first.outcome, 'done');
  assert.ok(first.events.some(event => event.type === 'ui_card'));
  assert.ok(!first.events.some(event => event.type === 'ui_card' && event.card.type === 'scenario_form' && (event.card.data as { fields: { id: string }[] }).fields[0]?.id !== 'next_step'));
  assert.equal((await run(client, { ...msg('Try again'), interactive: true })).outcome, 'error');
  assert.equal(calls, 2); assert.equal((await client.getProgress()).totals.turns, 1);
});

test('T218: provider-generated comparison survives validation and selected option reaches the model', async () => {
  reset(); fake.chunkSize = 2048;
  const {client} = await start();
  const comparison = generated('Compare two dishes');
  comparison.fields[0] = { ...comparison.fields[0], presentation: 'comparison', optionDetails: comparison.fields[0].options.map((option: string) => ({ option, description: 'Practice option', facts: [{ label: 'Serving', value: option === 'Phở' ? 'Warm broth' : 'With herbs' }, { label: 'Texture', value: 'Rice noodles' }] })) };
  fake.reply = uiReply(comparison);
  const r = await run(client, {...msg('Compare two dishes'),interactive:true});
  assert.equal(r.outcome,'done'); const form=formFrom(r.events);
  assert.equal(form.fields[0].presentation,'comparison'); assert.equal(form.fields[0].optionDetails[0].facts[0].value,'Warm broth');
  fake.reply='<vi>Phở không cay nhé.</vi><en>Non-spicy pho, then.</en>';
  const next=await run(client,{...msg('Selected Phở'),interactive:true,interaction:{formId:form.formId,values:{dish:'Phở'}}});
  assert.equal(next.outcome,'done'); assert.ok(fake.requests.at(-1).body.messages.at(-1).content.includes('Phở'));
});
