// Runs the agent-to-agent negotiation inside both private limits.
import { negotiatorAgent, toCents } from '../_shared/agents.ts';
import { handle, json, UserError } from '../_shared/cors.ts';
import { admin, checkRateLimit, logRun, readBody, requireJobParty, requireUser } from '../_shared/db.ts';
import { agreementZone, MAX_ROUNDS, type Limits } from '../_shared/negotiation.ts';
import { negotiate } from '../_shared/run-negotiation.ts';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

Deno.serve(
  handle(async (req) => {
    const userId = await requireUser(req);
    const body = await readBody<{ job_id: string }>(req);
    const { job } = await requireJobParty(body.job_id, userId);
    if (job.status !== 'pricing') throw new UserError('This job isn’t ready to negotiate.');

    const [{ data: limitsRows, error: limitsError }, { data: range }, { data: scope }] = await Promise.all([
      admin.from('private_limits').select('side, limit_cents').eq('job_id', job.id),
      admin.from('price_ranges').select('*').eq('job_id', job.id).maybeSingle(),
      admin.from('scopes').select('summary').eq('job_id', job.id).maybeSingle(),
    ]);
    if (limitsError) throw limitsError;
    const customer = limitsRows?.find((l) => l.side === 'customer');
    const contractor = limitsRows?.find((l) => l.side === 'contractor');
    if (!customer || !contractor || !range) throw new UserError('Both of you need to set your private limit first.');
    await checkRateLimit(userId);

    const limits: Limits = {
      customerMaxCents: Number(customer.limit_cents),
      contractorMinCents: Number(contractor.limit_cents),
    };

    if (!agreementZone(limits)) {
      // Tell both sides there's no deal in range, without revealing either number.
      const { data, error } = await admin
        .from('negotiations')
        .insert({
          job_id: job.id,
          status: 'no_overlap',
          completed_at: new Date().toISOString(),
          summary:
            'Your private limits don’t overlap, so there is no price both of you have agreed to accept. Either side can change their limit and try again.',
        })
        .select()
        .single();
      if (error) throw error;
      return json({ negotiation: data });
    }

    const { data: negotiation, error } = await admin
      .from('negotiations')
      .insert({ job_id: job.id, status: 'running' })
      .select()
      .single();
    if (error) {
      if (error.code === '23505') throw new UserError('A negotiation is already running for this job.', 409);
      throw error;
    }
    await admin.from('jobs').update({ status: 'negotiating' }).eq('id', job.id);

    const work = runNegotiation({
      negotiationId: negotiation.id,
      jobId: job.id,
      userId,
      limits,
      range: { lowCents: Number(range.low_cents), highCents: Number(range.high_cents) },
      scopeSummary: scope?.summary ?? job.title,
    });
    // Answer right away; the app watches offers arrive.
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(work);
    else await work;
    return json({ negotiation });
  }),
);

async function runNegotiation(ctx: {
  negotiationId: string;
  jobId: string;
  userId: string;
  limits: Limits;
  range: { lowCents: number; highCents: number };
  scopeSummary: string;
}) {
  try {
    const outcome = await negotiate(ctx.limits, ctx.range, {
      async propose(side, round, history) {
        const result = await negotiatorAgent({
          side,
          limitCents: side === 'customer' ? ctx.limits.customerMaxCents : ctx.limits.contractorMinCents,
          range: ctx.range,
          scopeSummary: ctx.scopeSummary,
          round,
          maxRounds: MAX_ROUNDS,
          history,
        });
        await logRun({
          job_id: ctx.jobId,
          user_id: ctx.userId,
          agent: `negotiate-${side}`,
          input_tokens: result.inputTokens,
          output_tokens: result.outputTokens,
        });
        return { offerCents: toCents(result.output.offer_dollars), message: result.output.message };
      },
      async saveOffer(offer) {
        const { error } = await admin.from('offers').insert({
          negotiation_id: ctx.negotiationId,
          round: offer.round,
          side: offer.side,
          amount_cents: offer.amountCents,
          message: offer.message,
          automatic: offer.automatic,
        });
        if (error) throw error;
      },
    });
    const { error } = await admin
      .from('negotiations')
      .update({
        status: 'agreed',
        final_cents: outcome.priceCents,
        completed_at: new Date().toISOString(),
        summary: `The agents agreed after ${outcome.rounds} round${outcome.rounds === 1 ? '' : 's'}. This price is within both of your private limits.`,
      })
      .eq('id', ctx.negotiationId);
    if (error) throw error;
  } catch (e) {
    console.error('negotiation failed', e);
    await admin
      .from('negotiations')
      .update({
        status: 'failed',
        completed_at: new Date().toISOString(),
        summary: 'The negotiation stopped because of an error. Please try again.',
      })
      .eq('id', ctx.negotiationId);
    await admin.from('jobs').update({ status: 'pricing' }).eq('id', ctx.jobId);
  }
}
