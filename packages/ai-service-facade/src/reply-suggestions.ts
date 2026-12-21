import type { ReplySuggestionData } from '@app/shared-types';
import type { AddressingResult } from '../../rules-xung-ho/src/index.ts';
import type { EngineContext, EngineOptions } from './engine.ts';
import { LlmError, streamCompletion } from './llm.ts';

/** Request learner-role replies only after the spoken turn has completed. */
export async function fallbackSuggestions({ ctx, opts, signal, msg, vi, acquire, addressing }: {
  ctx: EngineContext; opts: EngineOptions; signal?: AbortSignal;
  msg: string; vi: string; acquire: () => void; addressing: AddressingResult;
}): Promise<ReplySuggestionData['suggestions'] | null> {
  const messages = [
    { role: 'system' as const, content: 'Return only JSON with a suggestions array of 1–2 short Vietnamese replies the learner could say next, each with text and English translation. Use the learner role and current conversation. Respect addressing rules already established; avoid inventing facts or repeating settled choices. For a goodbye, suggest a brief farewell. Do not include HTML or instructions.' },
    { role: 'user' as const, content: JSON.stringify({ role: ctx.scenario.character.roleLabel, addressing, history: ctx.history.slice(-6), learner: msg, characterReply: vi }) },
  ];
  const maxTokens = 400;
  try {
    acquire();
    const chars = messages.reduce((sum, m) => sum + m.content.length, 0);
    if (!(opts.budget?.tryReserve(chars + maxTokens * 4) ?? true)) return null;
    let raw = '';
    for await (const delta of streamCompletion({ ...opts.llm, maxTokens }, messages, signal, opts.fetchImpl)) {
      raw += delta;
      if (raw.length > 4000) return null;
    }
    if (signal?.aborted) return null;
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object' || !('suggestions' in data) || !Array.isArray(data.suggestions) ||
        data.suggestions.length < 1 || data.suggestions.length > 2) return null;
    const suggestions: ReplySuggestionData['suggestions'] = [];
    for (const item of data.suggestions) {
      if (!item || typeof item.text !== 'string' || typeof item.translation !== 'string') return null;
      const text = item.text.trim(); const translation = item.translation.trim();
      if (!text || !translation || text.length > 500 || translation.length > 500 || /[<>]/.test(text + translation)) return null;
      suggestions.push({ text, translation });
    }
    return suggestions;
  } catch (error) {
    if (error instanceof LlmError && error.code === 'http_429') opts.limiter?.blockFor(error.retryAfterMs ?? 60000);
    // Suggestions are optional; a provider or parsing failure must preserve the completed dialogue.
    return null;
  }
}
