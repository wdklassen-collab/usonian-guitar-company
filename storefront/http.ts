import { previewGuide } from "./preview";
import { categories, idPattern, imageLimit, listingProblem, slugPattern, videoLimit } from "./model";
import type { Listing } from "./model";
import { stripe, stripeReady, validSignature } from "./stripe";
import type { StripeSession } from "./stripe";

export interface StoreEnv {
  USONIAN_TEST_SITE?: string;
  SHOP_DB?: D1Database;
  SHOP_MEDIA?: R2Bucket;
  SHOP_ADMIN_PASSWORD?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
}

type Store = StoreEnv & { SHOP_DB: D1Database; SHOP_MEDIA: R2Bucket };
type Fields = Record<string, unknown>;
type DocumentRow = { document: string };
const json = (data: unknown, status = 200) => Response.json(data, {
  status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
});
const error = (message: string, status = 400) => json({ error: message }, status);
const field = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";
const record = (value: unknown): Fields => value && typeof value === "object" && !Array.isArray(value) ? value as Fields : {};
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

class InvalidRequest extends Error {}

async function readBytes(request: Request, max: number) {
  const declared = request.headers.get("Content-Length");
  if (declared && Number(declared) > max) throw new InvalidRequest("The file or request is too large.");
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new InvalidRequest("The file or request is too large.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function parse(text: string) {
  try { return record(JSON.parse(text)); } catch { throw new InvalidRequest("Invalid JSON."); }
}
async function payload(request: Request) {
  return parse(new TextDecoder().decode(await readBytes(request, 64 * 1024)));
}

async function authenticated(request: Request, password?: string) {
  if (!password || password.length < 20) return false;
  const auth = request.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Basic ") || auth.length > 1024) return false;
  let supplied: string;
  try { supplied = atob(auth.slice(6)); } catch { return false; }
  const encoder = new TextEncoder();
  const digest = (value: string) => crypto.subtle.digest("SHA-256", encoder.encode(value));
  const [actual, expected] = await Promise.all([digest(supplied), digest("usonian:" + password)]);
  const right = new Uint8Array(expected);
  let difference = 0;
  new Uint8Array(actual).forEach((byte, index) => { difference |= byte ^ right[index]; });
  return difference === 0;
}

async function find(store: Store, slug: string) {
  const row = await store.SHOP_DB.prepare("SELECT document FROM shop_listings WHERE slug = ? AND status = 'published'")
    .bind(slug).first<DocumentRow>();
  return row ? JSON.parse(row.document) as Listing : undefined;
}

function validateListing(body: Fields): Listing {
  const id = field(body.id, 36);
  const title = field(body.title, 140);
  const slug = field(body.slug, 72) || id;
  const status = body.status;
  const category = field(body.category, 80);
  if (!idPattern.test(id) || !slugPattern.test(slug) ||
      !integer(body.revision, 0, Number.MAX_SAFE_INTEGER - 1) ||
      !categories.includes(category) || !["draft", "published", "archived"].includes(String(status))) {
    throw new InvalidRequest("Check the category, URL and listing status.");
  }
  const variants = list(body.variants).map(value => {
    const item = record(value);
    const optionId = field(item.id, 36);
    if (!idPattern.test(optionId) || !integer(item.cents, 0, 1000000)) throw new InvalidRequest("Invalid option or price.");
    return { id: optionId, name: field(item.name, 100), sku: field(item.sku, 64),
      cents: item.cents, available: item.available === true };
  });
  const media = list(body.media).map(value => {
    const item = record(value);
    const key = field(item.key, 36);
    if (!idPattern.test(key) || (item.kind !== "image" && item.kind !== "video")) throw new InvalidRequest("Invalid media.");
    return { key, kind: item.kind as "image" | "video", alt: field(item.alt, 240) };
  });
  if (media.length > 12 || variants.length > 20 || new Set(variants.map(item => item.id)).size !== variants.length ||
      new Set(media.map(item => item.key)).size !== media.length) throw new InvalidRequest("Check the option and media counts.");
  const listing: Listing = {
    id, slug, title, category, status: status as Listing["status"], revision: body.revision + 1,
    description: field(body.description, 8000), specifications: field(body.specifications, 4000), variants, media,
  };
  const problem = listingProblem(listing);
  if (problem) throw new InvalidRequest(problem);
  return listing;
}

async function saveListing(request: Request, store: Store) {
  const listing = validateListing(await payload(request));
  const objects = await Promise.all(listing.media.map(item => store.SHOP_MEDIA.head(listing.id + "/" + item.key)));
  if (objects.some((object, index) => !object?.httpMetadata?.contentType?.startsWith(listing.media[index].kind + "/"))) {
    return error("One of the uploads is missing. Upload it again.");
  }
  const result = await store.SHOP_DB.prepare(
    "INSERT INTO shop_listings (id, slug, status, revision, document) " +
    "SELECT ?, ?, ?, ?, ? WHERE ? = 1 OR EXISTS (SELECT 1 FROM shop_listings WHERE id = ?) " +
    "ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, status=excluded.status, revision=excluded.revision, " +
    "document=excluded.document, updated_at=CURRENT_TIMESTAMP WHERE shop_listings.revision = excluded.revision - 1",
  ).bind(listing.id, listing.slug, listing.status, listing.revision, JSON.stringify(listing), listing.revision, listing.id)
    .run().catch((failure: unknown) => {
      if (String(failure).includes("UNIQUE constraint failed: shop_listings.slug")) return null;
      throw failure;
    });
  if (!result) return error("That product URL is already in use.", 409);
  if (result.meta.changes !== 1) return error("The listing changed. Reload it before saving again.", 409);
  return json({ listing });
}

const formats = {
  "image/jpeg": { kind: "image", match: (b: Uint8Array) => b[0] === 255 && b[1] === 216 && b[2] === 255 },
  "image/png": { kind: "image", match: (b: Uint8Array) => ascii(b, 1, 4) === "PNG" && b[0] === 137 },
  "image/webp": { kind: "image", match: (b: Uint8Array) => ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP" },
  "video/mp4": { kind: "video", match: (b: Uint8Array) => ascii(b, 4, 8) === "ftyp" },
  "video/webm": { kind: "video", match: (b: Uint8Array) => b[0] === 26 && b[1] === 69 && b[2] === 223 && b[3] === 163 },
};
function ascii(bytes: Uint8Array, start: number, end: number) {
  return String.fromCharCode(...bytes.slice(start, end));
}

async function upload(request: Request, store: Store, listingId: string) {
  const contentType = request.headers.get("Content-Type") ?? "";
  const format = formats[contentType as keyof typeof formats];
  if (!idPattern.test(listingId) || !Object.hasOwn(formats, contentType)) {
    return error("Use a JPEG, PNG, WebP, MP4 or WebM file.");
  }
  const size = Number(request.headers.get("Content-Length") ?? request.headers.get("X-Upload-Length"));
  const limit = format.kind === "image" ? imageLimit : videoLimit;
  if (!Number.isSafeInteger(size) || size <= 0 || size > limit || !request.body) {
    return error("The upload must have a known size within the file limit.");
  }
  const reader = request.body.getReader();
  const prefix = new Uint8Array(12);
  const firstChunks: Uint8Array[] = [];
  let peeked = 0;
  while (peeked < Math.min(size, prefix.length)) {
    const { value, done } = await reader.read();
    if (done) break;
    firstChunks.push(value);
    const part = value.subarray(0, prefix.length - peeked);
    prefix.set(part, peeked);
    peeked += part.length;
  }
  if (peeked < Math.min(8, size) || !format.match(prefix)) {
    await reader.cancel();
    return error("The file does not match its declared format.");
  }
  // R2 needs a known-length stream. Validate just the file header before forwarding.
  const uploadBody = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const buffered = firstChunks.shift();
      if (buffered) { controller.enqueue(buffered); return; }
      const { value, done } = await reader.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel(reason) { return reader.cancel(reason); },
  });
  const fixed = new FixedLengthStream(size);
  const key = crypto.randomUUID();
  await Promise.all([
    uploadBody.pipeTo(fixed.writable),
    store.SHOP_MEDIA.put(listingId + "/" + key, fixed.readable, { httpMetadata: { contentType } }),
  ]);
  return json({ media: { key, kind: format.kind, alt: "" } }, 201);
}

async function mediaResponse(request: Request, store: Store, key: string) {
  const metadata = await store.SHOP_MEDIA.head(key);
  if (!metadata) return error("Media not found.", 404);
  const headers = new Headers({
    "Accept-Ranges": "bytes", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin", "X-Robots-Tag": "noindex",
  });
  metadata.writeHttpMetadata(headers);
  const header = request.headers.get("Range");
  let range: { offset: number; length: number } | undefined;
  if (header) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(header);
    const start = match?.[1] ? Number(match[1]) : Math.max(0, metadata.size - Number(match?.[2]));
    const end = match?.[1] && match[2] ? Math.min(metadata.size - 1, Number(match[2])) : metadata.size - 1;
    if (!match || !Number.isSafeInteger(start) || start > end || (!match[1] && !match[2])) {
      headers.set("Content-Range", "bytes */" + metadata.size);
      return new Response(null, { status: 416, headers });
    }
    range = { offset: start, length: end - start + 1 };
    headers.set("Content-Range", "bytes " + start + "-" + end + "/" + metadata.size);
  }
  headers.set("Content-Length", String(range?.length ?? metadata.size));
  if (request.method === "HEAD") return new Response(null, { status: range ? 206 : 200, headers });
  const object = await store.SHOP_MEDIA.get(key, { range });
  if (!object) return error("Media not found.", 404);
  return new Response(object.body, { status: range ? 206 : 200, headers });
}

async function checkout(request: Request, store: Store) {
  if (!stripeReady(store)) return error("Stripe test checkout is waiting for configuration.", 503);
  const body = await payload(request);
  const lines = list(body.lines);
  const attempt = field(body.attempt, 36);
  if (!lines.length || lines.length > 10 || !idPattern.test(attempt)) return error("Add up to 10 distinct options to the cart.");
  const params = new URLSearchParams({
    mode: "payment",
    "payment_method_types[0]": "card",
    "metadata[usonian_store]": "staging",
    "shipping_address_collection[allowed_countries][0]": "US",
  });
  const url = new URL(request.url);
  // The test custom domain is the callback origin, even if checkout was opened on workers.dev.
  const origin = url.hostname === "localhost" || url.hostname === "127.0.0.1" ? url.origin : "https://test.usonianguitar.com";
  params.set("success_url", origin + "/shop/?checkout=complete");
  params.set("cancel_url", origin + "/shop/");
  const cache = new Map<string, Listing>();
  const checked = new Set<string>();
  for (const [index, value] of lines.entries()) {
    const { slug, variantId, quantity } = record(value);
    if (typeof slug !== "string" || !slugPattern.test(slug) || slug.length > 72 ||
        typeof variantId !== "string" || !idPattern.test(variantId) ||
        !integer(quantity, 1, 20) || checked.has(slug + "/" + variantId)) return error("Review the items in the cart.");
    checked.add(slug + "/" + variantId);
    const listing = cache.get(slug) ?? await find(store, slug);
    if (!listing) return error("A product in your cart is no longer available.", 409);
    cache.set(slug, listing);
    const variant = listing.variants.find(item => item.id === variantId && item.available);
    if (!variant) return error("An option in your cart is no longer available.", 409);
    const line = "line_items[" + index + "]";
    params.set(line + "[quantity]", String(quantity));
    params.set(line + "[price_data][currency]", "usd");
    params.set(line + "[price_data][unit_amount]", String(variant.cents));
    params.set(line + "[price_data][product_data][name]", listing.title + " · " + variant.name);
    params.set(line + "[price_data][product_data][description]", "SKU " + variant.sku);
  }
  const session = await stripe<StripeSession>(store, "/checkout/sessions", params, "usonian-staging-" + attempt);
  if (session.livemode || !session.url || new URL(session.url).origin !== "https://checkout.stripe.com") {
    return error("Stripe did not return a test checkout link.", 502);
  }
  return json({ url: session.url });
}

async function webhook(request: Request, store: Store) {
  if (!stripeReady(store)) return error("Stripe is waiting for configuration.", 503);
  const body = new TextDecoder().decode(await readBytes(request, 256 * 1024));
  if (!await validSignature(body, request.headers.get("Stripe-Signature") ?? "", store.STRIPE_WEBHOOK_SECRET!)) {
    return error("Invalid Stripe signature.");
  }
  const event = parse(body);
  const sessionId = record(record(event.data).object).id;
  if (event.livemode !== false ||
      !["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(String(event.type)) ||
      typeof sessionId !== "string" || !/^cs_test_[a-zA-Z0-9]+$/.test(sessionId)) return json({ received: true });
  const existing = await store.SHOP_DB.prepare("SELECT session_id FROM shop_orders WHERE session_id = ?").bind(sessionId).first();
  if (existing) return json({ received: true });
  const session = await stripe<StripeSession>(store, "/checkout/sessions/" + sessionId + "?expand[]=line_items");
  if (session.livemode || session.payment_status !== "paid" || session.metadata?.usonian_store !== "staging" ||
      session.currency !== "usd" || session.amount_total === null) return json({ received: true });
  if (!session.line_items || session.line_items.has_more) throw new Error("Incomplete Stripe order.");
  const order = {
    id: sessionId, cents: session.amount_total, items: session.line_items.data,
    email: session.customer_details?.email, shipping: session.collected_information?.shipping_details,
  };
  await store.SHOP_DB.prepare("INSERT OR IGNORE INTO shop_orders (session_id, total_cents, document) VALUES (?, ?, ?)")
    .bind(sessionId, order.cents, JSON.stringify(order)).run();
  return json({ received: true });
}

export async function storefront(request: Request, env: StoreEnv): Promise<Response | undefined> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  const api = path === "/api/shop" || path.startsWith("/api/shop/");
  if (!api && path !== "/shop" && !path.startsWith("/shop/")) return;
  if (env.USONIAN_TEST_SITE !== "1" || ["usonianguitar.com", "www.usonianguitar.com"].includes(url.hostname)) {
    return new Response("Not found", { status: 404 });
  }
  const admin = path === "/shop/admin" || path === "/api/shop/admin" || path.startsWith("/api/shop/admin/");
  if (admin && !await authenticated(request, env.SHOP_ADMIN_PASSWORD)) {
    if (!env.SHOP_ADMIN_PASSWORD || env.SHOP_ADMIN_PASSWORD.length < 20) return error("Set the test shop admin password.", 503);
    return new Response("Sign in to manage test listings.", {
      status: 401, headers: { "WWW-Authenticate": 'Basic realm="Usonian Test Shop", charset="UTF-8"', "Cache-Control": "no-store" },
    });
  }
  if (!api) return;
  if (path === "/api/shop/catalog" && request.method === "GET" && (!env.SHOP_DB || !env.SHOP_MEDIA)) {
    return json({ listings: [previewGuide], preview: true, checkoutReady: false });
  }
  if (!env.SHOP_DB || !env.SHOP_MEDIA) return error("Test shop storage is waiting for configuration.", 503);
  const store = env as Store;
  const method = request.method;
  if (method !== "GET" && method !== "HEAD" && path !== "/api/shop/webhook" && request.headers.get("Origin") !== url.origin) {
    return error("This request must originate from the shop.", 403);
  }
  try {
    if (method === "GET" && (path === "/api/shop/catalog" || path === "/api/shop/admin/listings")) {
      const filter = admin ? "" : " WHERE status = 'published'";
      const rows = await store.SHOP_DB.prepare("SELECT document FROM shop_listings" + filter + " ORDER BY updated_at DESC").all<DocumentRow>();
      return json({ listings: rows.results.map(row => JSON.parse(row.document)), checkoutReady: stripeReady(store) });
    }
    if (method === "POST" && path === "/api/shop/admin/listings") return await saveListing(request, store);
    if (method === "GET" && path === "/api/shop/admin/orders") {
      const result = await store.SHOP_DB.prepare("SELECT received_at, document FROM shop_orders ORDER BY received_at DESC LIMIT 50")
        .all<DocumentRow & { received_at: string }>();
      return json({ orders: result.results.map(row => ({ ...JSON.parse(row.document), receivedAt: row.received_at })) });
    }
    if (method === "POST" && path === "/api/shop/checkout") return await checkout(request, store);
    if (method === "POST" && path === "/api/shop/webhook") return await webhook(request, store);
    const parts = path.split("/");
    if (method === "POST" && parts.length === 6 && path.startsWith("/api/shop/admin/upload/")) {
      return await upload(request, store, parts[5]);
    }
    if (method === "GET" || method === "HEAD") {
      if (parts.length === 7 && path.startsWith("/api/shop/admin/media/") &&
          idPattern.test(parts[5]) && idPattern.test(parts[6])) return await mediaResponse(request, store, parts[5] + "/" + parts[6]);
      if (parts.length === 6 && path.startsWith("/api/shop/media/") && slugPattern.test(parts[4]) && idPattern.test(parts[5])) {
        const listing = await find(store, parts[4]);
        if (listing?.media.some(item => item.key === parts[5])) {
          return await mediaResponse(request, store, listing.id + "/" + parts[5]);
        }
      }
    }
    return error("Not found.", 404);
  } catch (failure) {
    if (failure instanceof InvalidRequest) return error(failure.message);
    console.error("Test storefront request failed", method, path, failure instanceof Error ? failure.message : "Unknown error");
    return error("The shop could not complete this request. Try again.", 503);
  }
}
