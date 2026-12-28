type StripeConfig = { STRIPE_SECRET_KEY?: string; STRIPE_WEBHOOK_SECRET?: string };
const encoder = new TextEncoder();

export function stripeReady(config: StripeConfig) {
  return /^(sk|rk)_test_/.test(config.STRIPE_SECRET_KEY ?? "") &&
    !!config.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_");
}

export async function stripe<T>(config: StripeConfig, path: string, body?: URLSearchParams, key?: string): Promise<T> {
  const headers = new Headers({ Authorization: "Bearer " + config.STRIPE_SECRET_KEY, "Stripe-Version": "2025-04-30.basil" });
  if (key) headers.set("Idempotency-Key", key);
  const response = await fetch("https://api.stripe.com/v1" + path, {
    method: body ? "POST" : "GET", headers, body, signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Stripe API returned HTTP " + response.status);
  return response.json() as Promise<T>;
}

export async function validSignature(payload: string, header: string, secret: string, now = Date.now()) {
  const parts = header.split(",").map(part => part.trim().split("="));
  const timestamp = parts.find(([key]) => key === "t")?.[1] ?? "";
  if (!/^\d+$/.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const data = encoder.encode(timestamp + "." + payload);
  for (const [type, hex] of parts) {
    if (type !== "v1" || !/^[0-9a-f]{64}$/i.test(hex ?? "")) continue;
    const signature = Uint8Array.from(hex.match(/../g)!, byte => Number.parseInt(byte, 16));
    if (await crypto.subtle.verify("HMAC", key, signature, data)) return true;
  }
  return false;
}

export type StripeSession = {
  id: string;
  url?: string;
  livemode: boolean;
  payment_status: string;
  amount_total: number | null;
  currency: string | null;
  metadata?: { usonian_store?: string };
  customer_details?: { email?: string; name?: string };
  collected_information?: { shipping_details?: { name: string; address: Record<string, string | null> } };
  line_items?: { has_more: boolean; data: Array<{ description: string; quantity: number; amount_total: number }> };
};
