import { createFacade, type FacadeOptions } from '../../packages/ai-service-facade/src/server.ts';
import type { EngineOptions, runTurn } from '../../packages/ai-service-facade/src/engine.ts';
import { planTurn } from './scripted-turns.ts';

type TestOptions = Omit<FacadeOptions, 'engine'> & { engine?: Partial<EngineOptions>; simulateFailures?: boolean };

// Scripted turns are confined to deterministic tests. Application startup always uses runTurn.
export function createTestFacade({ engine, simulateFailures, ...options }: TestOptions) {
  const config: EngineOptions = {
    llm: { baseUrl: 'http://127.0.0.1', apiKey: 'test-fixture', model: 'test-fixture' },
    ...engine,
  };
  if (engine?.llm) return createFacade({ ...options, engine: config });
  const scripted: typeof runTurn = async function* (request, context, _engine, signal) {
    for (const step of planTurn(request, { ...context, devTriggers: !!simulateFailures })) {
      if ('stall' in step) {
        if (!signal?.aborted) await new Promise<void>(resolve => signal?.addEventListener('abort', () => resolve(), { once: true }));
        return;
      }
      yield step;
    }
  };
  return createFacade({ ...options, engine: config }, scripted);
}
