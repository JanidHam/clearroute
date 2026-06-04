// Server-only mock client. The browser NEVER calls the mock directly — all
// /ping and /post traffic is proxied through our Astro API routes, which call
// these helpers. The mock base URL is read server-side from PINGPOST_BASE_URL.
import type { Shipment, Lead } from "./leadSchema";

const BASE = import.meta.env.PINGPOST_BASE_URL ?? "http://localhost:9000";

/** Thrown when a request exceeds its timeout budget (AbortController fires). */
export class TimeoutError extends Error {
  constructor(message = "request timed out") {
    super(message);
    this.name = "TimeoutError";
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  ms = 8000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new TimeoutError();
    }
    throw err;
  } finally {
    // Always clear the timer so a completed request never leaks it or aborts late.
    clearTimeout(timer);
  }
}

const jsonInit = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export interface PingResult {
  accepted: boolean;
  price?: number;
  pingId?: string;
  reason?: string;
}

export async function pingLead(shipment: Shipment): Promise<PingResult> {
  const res = await fetchWithTimeout(`${BASE}/ping`, jsonInit(shipment));
  return (await res.json()) as PingResult;
}

export interface PostResult {
  status: number;
  body: {
    confirmed?: boolean;
    leadId?: string;
    reason?: string;
    error?: string;
  };
}

export async function postLead(lead: Lead & { pingId: string }): Promise<PostResult> {
  // Returns { status, body } so the route can distinguish 200 (confirmed) from 409 (duplicate).
  const res = await fetchWithTimeout(`${BASE}/post`, jsonInit(lead));
  return { status: res.status, body: await res.json() };
}
