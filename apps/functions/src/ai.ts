import { FieldValue } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { db, env } from './env';
import { fail, limit, now, type Ctx } from './lib';

export interface AiRequest {
  system: string;
  prompt: string;
  effort: 'low' | 'medium';
}
export interface AiResult {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}
/** Add a provider by implementing this and listing it in PROVIDERS. Nothing else in the app knows which one runs. */
export interface AiProvider {
  configured(): boolean;
  complete(r: AiRequest): Promise<AiResult>;
}

const anthropic: AiProvider = {
  configured: () => !!env('ANTHROPIC_API_KEY'),
  async complete(r) {
    const { default: Anthropic } = await import('@anthropic-ai/sdk'); // loaded on first use to keep cold starts short
    const client = new Anthropic({ apiKey: env('ANTHROPIC_API_KEY'), timeout: 110_000, maxRetries: 1 });
    const m = await client.beta.messages
      .create({
        model: env('AI_MODEL', 'claude-opus-5-6'),
        max_tokens: 16000,
        system: r.system,
        output_config: { effort: r.effort },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        messages: [{ role: 'user', content: r.prompt }],
      })
      .catch((e: unknown) => {
        if (e instanceof Anthropic.RateLimitError)
          return fail(503, 'The AI service is busy. Try again in a minute.', 'ai_busy');
        if (e instanceof Anthropic.APIError) {
          logger.error('ai provider error', { status: e.status });
          return fail(502, 'The AI service did not respond. Try again later.', 'ai_failed');
        }
        throw e;
      });
    if (m.stop_reason === 'refusal') fail(422, 'The AI service declined this request. Try rewording it.', 'ai_refused');
    return {
      text: m.content
        .flatMap((b) => (b.type === 'text' ? [b.text] : []))
        .join('\n')
        .trim(),
      model: m.model,
      inputTokens: m.usage.input_tokens,
      outputTokens: m.usage.output_tokens,
    };
  },
};
const PROVIDERS: Record<string, AiProvider> = { anthropic };
const provider = () => PROVIDERS[env('AI_PROVIDER', 'anthropic')];
export const aiConfigured = () => provider()?.configured() ?? false;

export async function ai(c: Ctx, feature: string, r: AiRequest): Promise<AiResult> {
  const p = provider();
  if (!p?.configured())
    return fail(503, 'AI is not configured on this server. Everything else keeps working.', 'ai_unconfigured');
  await limit(`ai:${c.uid}`, c.staff.has('ai.marketing') ? 100 : 20, 86400);
  const month = db.doc(`aiBudget/${now().slice(0, 7)}`);
  const spent = (await month.get()).data()?.usd ?? 0;
  if (spent >= Number(env('AI_MONTHLY_BUDGET_USD', '20'))) fail(503, "This month's AI budget is used up.", 'ai_budget');
  const out = await p.complete(r);
  const usd =
    (out.inputTokens * Number(env('AI_INPUT_USD_PER_MTOK', '4')) +
      out.outputTokens * Number(env('AI_OUTPUT_USD_PER_MTOK', '20'))) /
    1e6;
  await Promise.all([
    month.set({ usd: FieldValue.increment(usd), calls: FieldValue.increment(1) }, { merge: true }),
    db
      .collection('aiUsage')
      .add({
        uid: c.uid,
        feature,
        model: out.model,
        inputTokens: out.inputTokens,
        outputTokens: out.outputTokens,
        usd,
        at: now(),
      }),
  ]);
  return out;
}
