// Scope Agent: turns the homeowner's description into a scope both sides confirm.
import { scopeAgent } from '../_shared/agents.ts';
import { handle, json, UserError } from '../_shared/cors.ts';
import { admin, checkRateLimit, logRun, readBody, requireJobParty, requireUser } from '../_shared/db.ts';

Deno.serve(
  handle(async (req) => {
    const userId = await requireUser(req);
    const body = await readBody<{ job_id: string; request?: string; timeline?: string }>(req);
    const { job } = await requireJobParty(body.job_id, userId);
    if (job.status !== 'scoping') throw new UserError('The scope is already settled for this job.');

    const request = (body.request ?? '').trim();
    const timeline = (body.timeline ?? '').trim().slice(0, 300);
    if (request.length < 20) throw new UserError('Describe the project in at least a sentence or two.');
    if (request.length > 6000) throw new UserError('Please keep the description under 6,000 characters.');
    await checkRateLimit(userId);

    let result;
    try {
      result = await scopeAgent({
        title: job.title,
        trade: job.trade,
        address: job.address,
        contractorNotes: job.description,
        customerRequest: request,
        timeline,
      });
    } catch (e) {
      await logRun({ job_id: job.id, user_id: userId, agent: 'scope', ok: false });
      throw e;
    }
    await logRun({
      job_id: job.id,
      user_id: userId,
      agent: 'scope',
      input_tokens: result.inputTokens,
      output_tokens: result.outputTokens,
    });

    const out = result.output;
    const items = out.items
      .slice(0, 25)
      .map((i) => ({ area: i.area.slice(0, 80), task: i.task.slice(0, 160), details: i.details.slice(0, 400) }))
      .filter((i) => i.task.trim());
    if (items.length === 0) throw new UserError('The Scope Agent could not find any work in that description. Add more detail.');

    const row = {
      job_id: job.id,
      customer_request: request,
      timeline,
      summary: out.summary.slice(0, 2000),
      items,
      exclusions: out.exclusions.slice(0, 15).map((e) => e.slice(0, 200)),
      questions: out.questions.slice(0, 5).map((q) => q.slice(0, 300)),
      updated_by: userId,
    };
    const { data, error } = await admin.from('scopes').upsert(row, { onConflict: 'job_id' }).select().single();
    if (error) throw error;
    return json({ scope: data });
  }),
);
