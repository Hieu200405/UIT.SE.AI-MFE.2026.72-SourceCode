import { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Scenario, StreamEvent } from '@app/shared-types';
import { createFacadeClient } from '@app/facade-client';
import { createFacade } from '../src/server.ts';
import { RateLimiter } from '../src/llm.ts';
import { ReplyParser } from '../src/reply-parser.ts';
import { loadRules } from '../../rules-xung-ho/src/load-node.ts';

export const scenarios: Scenario[] = JSON.parse(readFileSync(new URL('../data/scenarios.json', import.meta.url), 'utf-8')).scenarios;

export const rules = loadRules();

export const renting = scenarios.find((s) => s.id === 'renting')!;

export const feed = (text: string, size: number) => { const p = new ReplyParser(); const out: Array<[string, string]> = []; const add = (ps: any[]) => ps.forEach((x) => out.push([x.section, x.text]));
  for (let i = 0; i < text.length; i += size) add(p.push(text.slice(i, i + size))); add(p.end());
  const join = (s: string) => out.filter(([k]) => k === s).map(([, t]) => t).join(''); return { user_en: join('user_en'), vi: join('vi'), en: join('en') }; };

export const FULL = '<user_en>Hey, how much?</user_en>\n<vi>Điện ba nghìn rưỡi một số.</vi>\n<en>3,500 per unit.</en>';

type Mode = 'ok' | '429' | '401' | '500' | 'hang' | 'plain' | 'garbled';

export const fake = { mode: 'ok' as Mode, reply: FULL, chunkSize: 7, requests: [] as Array<{ auth: string; body: any }>, closed: 0 };

export const fakeServer = http.createServer(async (req, res) => {
  let raw = ''; for await (const c of req) raw += c;
  fake.requests.push({ auth: String(req.headers.authorization), body: JSON.parse(raw) });
  res.on('close', () => { fake.closed++; });
  if (fake.mode === '429' || fake.mode === '401' || fake.mode === '500') { res.writeHead(Number(fake.mode), { 'content-type': 'application/json' }); return res.end('{"error":{"message":"secret provider detail test-key-123"}}'); }
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  if (fake.mode === 'hang') { res.write('data: {"choices":[{"delta":{"content":"<vi>Để bác"}}]}\n\n'); return; }
  const hint = fake.requests.at(-1)?.body.messages[0]?.content.includes('suggestions array');
  const text = hint ? JSON.stringify({ suggestions: [{ text: 'Tiền điện bao nhiêu ạ?', translation: 'How much is electricity?' }] })
    : fake.mode === 'plain' ? 'Dạ, bác nghe đây.' : fake.reply;
  for (let i = 0; i < text.length; i += fake.chunkSize) { res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text.slice(i, i + fake.chunkSize) } }] })}\n\n`); await new Promise((r) => setTimeout(r, 2)); }
  if (fake.mode === 'garbled') res.write('data: {không phải json\n\n');
  res.write('data: [DONE]\n\n'); res.end();
});

await new Promise<void>((r) => fakeServer.listen(0, r));

export const fakeBase = `http://localhost:${(fakeServer.address() as AddressInfo).port}/v1`;

export const cleanup: Array<() => void> = [() => { fakeServer.closeAllConnections?.(); fakeServer.close(); }];

after(() => cleanup.forEach((f) => f()));

export const reset = (mode: Mode = 'ok') => { fake.mode = mode; fake.reply = FULL; fake.chunkSize = 7; fake.requests.length = 0; fake.closed = 0; };

let n = 0;

export async function start(over: Partial<Parameters<typeof createFacade>[0]> = {}, llmOver: object = {}) {
  const server = createFacade({ scenarios, rules, delayScale: 0, ...over,
    engine: { llm: { baseUrl: fakeBase, apiKey: 'test-key-123', model: 'fake-model', timeoutMs: 1500, ...llmOver }, limiter: new RateLimiter(100), ...(over.engine ?? {}) } });
  await new Promise<void>((r) => server.listen(0, r)); cleanup.push(() => { server.closeAllConnections?.(); server.close(); });
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;
  return { base, client: createFacadeClient({ baseUrl: base, anonymousId: `llm-user-${++n}-abcdef` }) };
}

export const run = async (c: ReturnType<typeof createFacadeClient>, req: Parameters<typeof c.streamChat>[0], opts: { signal?: AbortSignal; idleTimeoutMs?: number } = {}) => {
  const events: StreamEvent[] = []; const outcome = await c.streamChat(req, { onEvent: (e) => events.push(e), idleTimeoutMs: 4000, ...opts }); return { events, outcome };
};

export const msg = (text: string) => ({ requestId: 'r' + ++n, scenarioId: 'renting', kind: 'message' as const, message: text });

export const viText = (ev: StreamEvent[]) => ev.filter((e): e is Extract<StreamEvent, { type: 'text_delta' }> => e.type === 'text_delta').map((e) => e.text).join('');

export const types = (ev: StreamEvent[]) => ev.map((e) => e.type === 'ui_card' ? `card:${e.card.type}` : e.type);

export const generated = (title = 'Choose a dish') => ({ title, description: 'What would you like to practice ordering?', submitLabel: 'Continue',
  fields: [{ id: 'dish', label: 'Dish', kind: 'choice', required: true, options: ['Phở', 'Bún'] }] });

export const uiReply = (data: unknown) => `<vi>Bạn muốn chọn món nào?</vi><en>Which dish would you like?</en><ui>${JSON.stringify(data)}</ui>`;

export const formFrom = (events: StreamEvent[]) => {
  const e = events.find((x) => x.type === 'ui_card' && x.card.type === 'scenario_form');
  assert.ok(e && e.type === 'ui_card' && e.card.type === 'scenario_form');
  return e.card.data;
};
