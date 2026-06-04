import type { APIRoute } from "astro";
import { postSchema } from "../../lib/leadSchema";
import { postLead, TimeoutError } from "../../lib/pingPost";

export const prerender = false;

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

export const POST: APIRoute = async ({ request }) => {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const parsed = postSchema.safeParse(payload);
  if (!parsed.success) {
    return json({ error: "invalid_lead", issues: parsed.error.issues }, 400);
  }

  try {
    const { status, body } = await postLead(parsed.data);
    if (status === 200 && body.confirmed) {
      return json({ confirmed: true, leadId: body.leadId }, 200);
    }
    if (status === 409) {
      return json({ confirmed: false, reason: "duplicate" }, 409);
    }
    return json({ error: "post_failed" }, 502);
  } catch (err) {
    // The 8000ms timeout intentionally trips the mock's 10s "slow" email path —
    // this is the deliberate demo of timeout handling. No retries here (see README).
    if (err instanceof TimeoutError) {
      return json({ error: "post_timeout" }, 504);
    }
    return json({ error: "post_failed" }, 502);
  }
};
