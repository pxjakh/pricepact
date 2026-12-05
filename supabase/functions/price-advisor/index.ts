// Price Advisor: a neutral fair price range for the confirmed scope.
import { priceAdvisor, toCents } from '../_shared/agents.ts';
import { handle, json, UserError } from '../_shared/cors.ts';
import { admin, checkRateLimit, logRun, readBody, requireJobParty, requireUser } from '../_shared/db.ts';

Deno.serve(
  handle(async (req) => {
    const userId = await requireUser(req);
    const body = await readBody<{ job_id: string }>(req);
    const { job } = await requireJobParty(body.job_id, userId);

    const { data: scope, error: scopeError } = await admin.from('scopes').select('*').eq('job_id', job.id).maybeSingle();
    if (scopeError) throw scopeError;
    if (!scope || !scope.contractor_confirmed_at || !scope.customer_confirmed_at) {
      throw new UserError('Both of you need to confirm the scope first.');
    }

    const { data: existing } = await admin.from('price_ranges').select('*').eq('job_id', job.id).maybeSingle();
    if (existing && existing.scope_version === scope.version) return json({ range: existing });
    if (job.status !== 'pricing') throw new UserError('Pricing is closed for this job.');
    await checkRateLimit(userId);

    let result;
    try {
      result = await priceAdvisor({
        title: job.title,
        trade: job.trade,
        address: job.address,
        summary: scope.summary,
        items: scope.items,
        exclusions: scope.exclusions,
        timeline: scope.timeline,
      });
    } catch (e) {
      await logRun({ job_id: job.id, user_id: userId, agent: 'price', ok: false });
      throw e;
    }
    await logRun({
      job_id: job.id,
      user_id: userId,
      agent: 'price',
      input_tokens: result.inputTokens,
      output_tokens: result.outputTokens,
    });

    const out = result.output;
    let low = toCents(out.low_dollars);
    let high = toCents(out.high_dollars);
    if (low > high) [low, high] = [high, low];
    if (low < 5000) throw new Error(`Price Advisor returned an implausible range: ${low}-${high}`);
    // Keep the range useful: no more than double from low to high.
    high = Math.min(high, low * 2);

    const row = {
      job_id: job.id,
      low_cents: low,
      high_cents: high,
      breakdown: out.breakdown.slice(0, 10).map((b) => ({
        label: b.label.slice(0, 80),
        low_cents: toCents(Math.min(b.low_dollars, b.high_dollars)),
        high_cents: toCents(Math.max(b.low_dollars, b.high_dollars)),
      })),
      rationale: out.rationale.slice(0, 1200),
      assumptions: out.assumptions.slice(0, 8).map((a) => a.slice(0, 300)),
      scope_version: scope.version,
    };
    const { data, error } = await admin.from('price_ranges').upsert(row, { onConflict: 'job_id' }).select().single();
    if (error) throw error;
    return json({ range: data });
  }),
);
