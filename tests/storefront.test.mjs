import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { test } from "node:test";
import { Miniflare, Response } from "miniflare";

test("isolated test shop publishes media, prices carts on the server, and records paid Stripe sessions once", async () => {
  const checkoutId = "cs_test_usonian1";
  const stripeSecret = "whsec_local_fixture";
  const password = "fake-admin-password-for-tests";
  const stripeCalls = [];
  async function stripe(request) {
    const url = new URL(request.url);
    assert.equal(url.origin, "https://api.stripe.com");
    stripeCalls.push(request.method);
    if (request.method === "POST") {
      assert.equal(url.pathname, "/v1/checkout/sessions");
      const fields = new URLSearchParams(await request.text());
      assert.equal(fields.get("line_items[0][price_data][unit_amount]"), "3799");
      assert.equal(fields.get("line_items[0][quantity]"), "2");
      assert.equal(fields.get("shipping_address_collection[allowed_countries][0]"), "US");
      return Response.json({ id: checkoutId, livemode: false, url: "https://checkout.stripe.com/c/pay/" + checkoutId });
    }
    assert.equal(url.pathname, "/v1/checkout/sessions/" + checkoutId);
    assert.equal(url.searchParams.get("expand[]"), "line_items");
    return Response.json({
      id: checkoutId, livemode: false, payment_status: "paid", amount_total: 7598,
      currency: "usd", metadata: { usonian_store: "staging" },
      line_items: { has_more: false, data: [{ description: "Neck Guide", quantity: 2, amount_total: 7598 }] },
    });
  }
  const workerRoot = resolve("dist/server");
  const modules = ["index.js", ...(await readdir(workerRoot, { recursive: true }))
    .filter(file => file !== "index.js" && /\.m?js$/.test(file))];
  const mf = new Miniflare({
    modulesRoot: workerRoot,
    modules: modules.map(file => ({ path: resolve(workerRoot, file), type: "ESModule" })),
    compatibilityDate: "2026-05-15",
    compatibilityFlags: ["nodejs_compat"],
    d1Databases: ["SHOP_DB"],
    r2Buckets: ["SHOP_MEDIA"],
    bindings: { USONIAN_TEST_SITE: "1", SHOP_ADMIN_PASSWORD: password,
      STRIPE_SECRET_KEY: "sk_test_fixture", STRIPE_WEBHOOK_SECRET: stripeSecret },
    outboundService: stripe,
  });
  const origin = "http://localhost";
  const auth = "Basic " + btoa("usonian:" + password);
  const asAdmin = { Authorization: auth, Origin: origin };
  const api = (path, init) => mf.dispatchFetch(origin + "/api/shop/" + path, init);
  const write = (path, data, headers = asAdmin) => api(path, {
    method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(data),
  });
  try {
    const db = await mf.getD1Database("SHOP_DB");
    const schema = await readFile("storefront/schema.sql", "utf8");
    for (const sql of schema.split(";").map(part => part.trim()).filter(Boolean)) await db.prepare(sql).run();
    const prod = await mf.dispatchFetch("https://usonianguitar.com/shop/");
    assert.equal(prod.status, 404);
    const shell = await mf.dispatchFetch(origin + "/shop/");
    assert.equal(shell.status, 200);
    assert.match(await shell.text(), /Lutherie Tools/);
    assert.equal((await api("admin/listings")).status, 401);
    assert.equal((await api("admin/listings", { headers: asAdmin })).status, 200);
    assert.equal((await write("admin/listings", {}, { Authorization: auth })).status, 403);

    const id = randomUUID();
    const file = Uint8Array.of(255, 216, 255, 224, 0, 0, 0, 0);
    const uploaded = await api("admin/upload/" + id, {
      method: "POST", headers: { ...asAdmin, "Content-Type": "image/jpeg", "X-Upload-Length": "8" }, body: file,
    });
    assert.equal(uploaded.status, 201, await uploaded.clone().text());
    const { media } = await uploaded.json();
    const video = await api("admin/upload/" + id, {
      method: "POST", headers: { ...asAdmin, "Content-Type": "video/mp4", "X-Upload-Length": "12" },
      body: Uint8Array.of(0, 0, 0, 12, 102, 116, 121, 112, 0, 0, 0, 0),
    });
    assert.equal(video.status, 201);
    const clip = (await video.json()).media;
    const variantId = randomUUID();
    const listing = { id, slug: "neck-guide", title: "Neck Guide", revision: 0, status: "draft",
      category: "Alignment Guides", description: "Test description", specifications: "",
      variants: [{ id: variantId, cents: 3799, sku: "NECK-TEST", name: "Standard", available: true }], media: [media, clip] };
    const draft = await write("admin/listings", listing);
    assert.equal(draft.status, 200, await draft.clone().text());
    assert.equal((await (await api("catalog")).json()).listings.length, 0);
    assert.equal((await api("media/neck-guide/" + media.key)).status, 404);
    const published = await write("admin/listings", { ...listing, revision: 1, status: "published" });
    assert.equal(published.status, 200, await published.clone().text());
    assert.equal((await write("admin/listings", listing)).status, 409);
    const catalog = await (await api("catalog")).json();
    assert.equal(catalog.listings[0].variants[0].cents, 3799);
    const partial = await api("media/neck-guide/" + clip.key, { headers: { Range: "bytes=4-7" } });
    assert.equal(partial.status, 206);
    assert.equal(partial.headers.get("Content-Range"), "bytes 4-7/12");
    assert.equal(await partial.text(), "ftyp");
    const result = await write("checkout", {
      attempt: randomUUID(), lines: [{ slug: listing.slug, variantId, quantity: 2, cents: 1 }],
    }, { Origin: origin });
    assert.equal(result.status, 200, await result.clone().text());
    assert.match((await result.json()).url, /checkout\.stripe\.com/);

    const body = JSON.stringify({ livemode: false, type: "checkout.session.completed", data: { object: { id: checkoutId } } });
    const stamp = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", stripeSecret).update(stamp + "." + body).digest("hex");
    assert.equal((await api("webhook", { method: "POST", body })).status, 400);
    for (let count = 0; count < 2; count++) {
      const hook = await api("webhook", { method: "POST", body, headers: { "Stripe-Signature": "t=" + stamp + ",v1=" + signature } });
      assert.equal(hook.status, 200, await hook.clone().text());
    }
    const orders = await (await api("admin/orders", { headers: asAdmin })).json();
    assert.equal(orders.orders.length, 1);
    assert.equal(orders.orders[0].cents, 7598);
    assert.equal((await write("admin/listings", { ...listing, revision: 2, status: "archived" })).status, 200);
    assert.equal((await api("media/neck-guide/" + media.key)).status, 404);
    assert.deepEqual(stripeCalls, ["POST", "GET"]);
  } finally {
    await mf.dispose();
  }
});
