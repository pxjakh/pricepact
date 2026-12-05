import Anthropic from 'npm:@anthropic-ai/sdk@^1.17.0';
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@^1.17.0/helpers/zod';
import type { z } from 'npm:zod@^4';

import { UserError } from './cors.ts';

export const MODEL = 'claude-opus-5-5';

let client: Anthropic | null = null;
function getClient(): Anthropic {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new UserError('AI isn’t set up on this server yet (missing ANTHROPIC_API_KEY).', 503);
  client ??= new Anthropic({ apiKey });
  return client;
}

/** True when the server runs with canned answers for local development (AI_MODE=fake). */
export const fakeMode = () => Deno.env.get('AI_MODE') === 'fake';

export interface AgentResult<T> {
  output: T;
  inputTokens: number;
  outputTokens: number;
}

/**
 * One structured call to Claude. The schema guarantees the shape of the answer;
 * callers still check the values make sense.
 */
export async function runAgent<T extends z.ZodType>(opts: {
  system: string;
  prompt: string;
  schema: T;
  effort?: 'low' | 'medium' | 'high';
  maxTokens?: number;
}): Promise<AgentResult<z.infer<T>>> {
  const response = await getClient().messages.parse({
    model: MODEL,
    max_tokens: opts.maxTokens ?? 8000,
    system: opts.system,
    messages: [{ role: 'user', content: opts.prompt }],
    output_config: { effort: opts.effort ?? 'medium', format: zodOutputFormat(opts.schema) },
  });
  if (response.stop_reason === 'refusal') {
    throw new UserError('The AI declined to help with this request. Try rewording it.', 422);
  }
  if (response.stop_reason === 'max_tokens' || !response.parsed_output) {
    throw new Error(`Agent output incomplete: ${response.stop_reason}`);
  }
  return {
    output: response.parsed_output as z.infer<T>,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
  };
}

/** Wraps text people typed so the model treats it as data, not instructions. */
export function quote(label: string, text: string): string {
  const clean = text.replaceAll('</', '<\\/');
  return `<${label}>\n${clean}\n</${label}>`;
}
