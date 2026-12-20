import { readFileSync } from 'node:fs';
import { loadRules } from '../../packages/rules-xung-ho/src/load-node.ts';
import { createTestFacade } from './test-facade.ts';

const scenarios = JSON.parse(readFileSync(new URL('../../packages/ai-service-facade/data/scenarios.json', import.meta.url), 'utf8')).scenarios;
const server = createTestFacade({
  scenarios, rules: loadRules(), delayScale: Number(process.env.FACADE_DELAY_SCALE ?? 0.2), simulateFailures: true,
});
server.listen(Number(process.env.PORT ?? 4000), '127.0.0.1');
