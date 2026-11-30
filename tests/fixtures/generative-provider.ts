// TEST ONLY. Simulates provider output through the real Facade/stream/parser path.
// No production module imports this fixture.
import { readFileSync } from 'node:fs';
import { createFacade } from '../../packages/ai-service-facade/src/server.ts';
import { loadRules } from '../../packages/rules-xung-ho/src/load-node.ts';

const form = (title: string, description: string, fields: unknown[]) => ({ title, description, submitLabel: 'Continue', fields });
const dish = form('What would you like to order?', 'Choose a dish for our conversation.', [
  { id: 'meal', label: 'Dish', kind: 'choice', required: true, options: ['Phở', 'Bún'], presentation: 'cards', optionDetails: [{ option: 'Phở', description: 'Rice noodles in a warm broth', badge: 'Warm bowl', icon: 'bowl' }, { option: 'Bún', description: 'Thin rice noodles with fresh herbs', badge: 'Fresh herbs', icon: 'basket' }] },
  { id: 'preference', label: 'Anything else?', kind: 'text', required: false },
]);
const spiceBase = form('How spicy?', 'Let’s adapt the order to your preference.', [
  { id: 'heat', label: 'Spice level', kind: 'select', required: true, options: ['Not spicy', 'A little spicy'] },
  { id: 'phrase', label: 'Try saying your order', kind: 'textarea', required: false },
]);
const spice = { ...spiceBase, summary: [{ label: 'Practice order', value: 'Your selected noodles' }] };
const comparison = form('Compare your options', 'Two practice dishes, with the same details to help you choose.', [{ id: 'meal', label: 'Your dish', kind: 'choice', required: true, presentation: 'comparison', options: ['Phở', 'Bún'], optionDetails: [
  { option: 'Phở', description: 'A warming noodle bowl', icon: 'bowl', facts: [{ label: 'Serving', value: 'In warm broth' }, { label: 'Texture', value: 'Soft flat noodles' }] },
  { option: 'Bún', description: 'A lighter noodle option', icon: 'basket', facts: [{ label: 'Serving', value: 'With fresh herbs' }, { label: 'Texture', value: 'Thin round noodles' }] },
] }]);
const room = form('What matters in your room?', 'Tell me what you need before we practice asking the landlord.', [
  { id: 'priority', label: 'Your priority', kind: 'choice', required: true, options: ['Quiet', 'Near transport'], presentation: 'compact' },
]);
const workshop = form('Practise an order', 'Build a sentence, set your priorities, and revise a draft.', [
  { id: 'phrase', label: 'Build a sentence', kind: 'compose', required: true, options: ['Cho tôi', 'một bát phở', 'ạ'] },
  { id: 'plan', label: 'Order your priorities', kind: 'sequence', required: true, options: ['Find a seat', 'Ask about the dish'] },
  { id: 'rewrite', label: 'Edit your sentence', kind: 'revise', required: true, draft: 'Tôi muốn ăn phở.', suggestions: ['Cho tôi một bát phở ạ.'] },
]);
// Capability fixtures, NOT evidence of a real model choosing UI. This catalog is test-only.
const adaptiveTopics: Record<string, string[]> = {
  renting: ['Quiet street', 'Natural light', 'Near transport'],
  doctor: ['When it started', 'How it feels', 'What changed'],
  visa: ['Documents to bring', 'Where to submit', 'Opening hours'],
  banking: ['Documents to bring', 'Opening hours', 'Account questions'],
  market: ['Check ripeness', 'Ask the price', 'Bring my bag'],
  neighbors: ['Introduce myself', 'Ask about noise', 'Ask about the area'],
  weddings: ['Introduce myself', 'Offer congratulations', 'Find my table'],
  street_food: ['Less spicy', 'Extra herbs', 'No onions'],
};
const adaptive = (scenario: string) => ({
  ...form(`Prepare your conversation: ${scenario}`, 'Test-only capability fixture with deterministic choices, not a live model response.', [
    { id: 'topics', label: 'Conversation topics', kind: 'multi_choice', required: true,
      options: adaptiveTopics[scenario], minSelections: 2, maxSelections: 2, presentation: 'cards',
      helpText: 'Choose two things you want to include. You can change them before sending.',
      optionDetails: adaptiveTopics[scenario].map(option => ({ option, description: `Practise how to say this: ${option.toLowerCase()}.`, icon: 'speech' })),
    },
    { id: 'quantity', label: scenario === 'market' ? 'Amount' : 'Practice turns', kind: 'number', required: true,
      min: scenario === 'market' ? 0.5 : 1, max: scenario === 'market' ? 3 : 4, step: scenario === 'market' ? 0.5 : 1,
      unit: scenario === 'market' ? 'kg' : 'turns', helpText: 'Use the buttons or type a value within the range.',
    },
  ]), purpose: 'prepare',
});
const text = (vi: string, en: string, ui: unknown = null) => `<vi>${vi}</vi><en>${en}</en><ui>${JSON.stringify(ui)}</ui>`;
const scenarios = JSON.parse(readFileSync(new URL('../../packages/ai-service-facade/data/scenarios.json', import.meta.url), 'utf8')).scenarios;
const server = createFacade({ scenarios, rules: loadRules(), delayScale: 0, engine: {
  llm: { baseUrl: 'https://fixture.invalid', model: 'fixture', apiKey: 'fixture-only' },
  fetchImpl: async (_url, init) => {
    const messages = JSON.parse(String(init?.body)).messages;
    const latest: string = messages.at(-1).content;
    let output = text('Chào bạn, bạn muốn luyện gì?', 'Hello, what would you like to practice?');
    if (latest.startsWith('{')) {
      const response = JSON.parse(latest);
      const meal = response.answers.find((a: any) => a.field === 'meal')?.value;
      const topics = response.answers.find((a: any) => a.field === 'topics');
      const quantity = response.answers.find((a: any) => a.field === 'quantity');
      const practice = response.answers.find((a: any) => a.kind === 'compose');
      output = meal ? text(`Bạn chọn ${meal}. Bạn muốn ăn cay không?`, `You chose ${meal}. Would you like it spicy?`, spice)
        : text('Được rồi, mình tiếp tục nhé.', 'All right, let’s continue.');
      if (topics) {
        // Assert that the real Facade preserves typed answers and the number's unit.
        if (!Array.isArray(topics.value) || topics.value.length !== 2 || typeof quantity?.value !== 'string' || !quantity.unit) throw new Error('Adaptive fixture received an invalid answer shape');
        output = text('Mình bắt đầu từ những ý bạn vừa chọn.', `Received ${topics.value.join(', ')}; ${quantity.value} ${quantity.unit}.`);
      }
      if (practice) {
        const actual = response.answers.map((a: any) => [a.kind, a.value]);
        const expected = [['compose', ['Cho tôi', 'một bát phở']], ['sequence', ['Ask about the dish', 'Find a seat']], ['revise', 'Cho mình một bát phở nhé.']];
        if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('Practice fixture received unexpected answers');
        output = text('Mình nhận được câu bạn vừa sửa.', 'Received the sentence, order, and revision.');
      }
    } else if (latest.startsWith('adaptive controls: ') && adaptiveTopics[latest.slice('adaptive controls: '.length)]) output = text('Mình chọn vài ý để luyện trước nhé.', 'Choose what you would like to practise.', adaptive(latest.slice('adaptive controls: '.length)));
    else if (latest === 'practice workshop') output = text('Bạn thử luyện một câu gọi món nhé.', 'Try practising an order.', workshop);
    else if (latest.toLowerCase().includes('compare')) output = text('Phở có nước dùng nóng, bún ăn kèm rau. Bạn thích món nào?', 'Pho comes in warm broth; bun is served with herbs. Which do you prefer?', comparison);
    else if (latest.toLowerCase().includes('noodles')) output = text('Bạn muốn ăn món nào?', 'Which dish would you like?', dish);
    else if (latest.toLowerCase().includes('room')) output = text('Bạn cần phòng như thế nào?', 'What kind of room do you need?', room);
    else if (latest === 'invalid ui') output = '<vi>Bạn có thể trả lời ở đây.</vi><en>You can answer here.</en><ui>{broken}</ui>';
    const slow = latest === 'slow noodles';
    return new Response(new ReadableStream({
      async start(controller) {
        for (let i = 0; i < output.length; i += 40) {
          if (init?.signal?.aborted) { controller.close(); return; }
          controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: output.slice(i, i + 40) } }] })}\n\n`));
          await new Promise((resolve) => setTimeout(resolve, slow ? 400 : 2));
        }
        controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n')); controller.close();
      },
    }), { headers: { 'content-type': 'text/event-stream' } });
  },
} });
server.listen(4002, '127.0.0.1');
