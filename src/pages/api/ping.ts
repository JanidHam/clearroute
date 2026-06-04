import type { APIRoute } from "astro";
import { shipmentSchema } from "../../lib/leadSchema";
import { pingLead, TimeoutError } from "../../lib/pingPost";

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

  const parsed = shipmentSchema.safeParse(payload);
  if (!parsed.success) {
    return json({ error: "invalid_shipment", issues: parsed.error.issues }, 400);
  }

  try {
    const result = await pingLead(parsed.data);
    if (result.accepted) {
      return json(
        { accepted: true, price: result.price, pingId: result.pingId },
        200,
      );
    }
    return json({ accepted: false, reason: result.reason ?? "no_buyers" }, 200);
  } catch (err) {
    if (err instanceof TimeoutError) {
      return json({ error: "ping_timeout" }, 504);
    }
    return json({ error: "ping_failed" }, 502);
  }
};
