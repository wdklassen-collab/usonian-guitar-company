"use client";

import { useEffect, useState } from "react";
import { categories, emptyListing, imageLimit, listingProblem, money, slugify, videoLimit } from "../../../storefront/model";
import type { Listing, Media, Variant } from "../../../storefront/model";
import { GalleryMedia, shopApi } from "../common";

const steps = ["Details", "Pricing & Options", "Photos & Videos", "Review"];
type Order = {
  id: string; cents: number; receivedAt: string; email?: string;
  shipping?: { name: string; address: Record<string, string | null> };
  items: Array<{ description: string; quantity: number; amount_total: number }>;
};

export default function ShopAdmin() {
  const [listings, setListings] = useState<Listing[]>();
  const [orders, setOrders] = useState<Order[]>();
  const [tab, setTab] = useState<"listings" | "orders">("listings");
  const [listing, setListing] = useState<Listing>();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [checkoutReady, setCheckoutReady] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    shopApi<{ listings: Listing[]; checkoutReady: boolean }>("admin/listings").then(result => {
      setListings(result.listings);
      setCheckoutReady(result.checkoutReady);
    }).catch(failure => setError(failure.message));
  }, []);

  async function showOrders() {
    setTab("orders");
    setError("");
    try {
      const result = await shopApi<{ orders: Order[] }>("admin/orders");
      setOrders(result.orders);
    } catch (failure) { setError((failure as Error).message); }
  }

  function edit(item: Listing) {
    setListing(item);
    setStep(0);
    setError("");
    setNotice("");
  }

  function update(values: Partial<Listing>) {
    setListing(previous => previous ? { ...previous, ...values } : previous);
  }

  function variant(index: number, values: Partial<Variant>) {
    if (listing) update({ variants: listing.variants.map((item, current) => current === index ? { ...item, ...values } : item) });
  }

  async function save(status: Listing["status"]) {
    if (!listing || busy) return;
    const document = { ...listing, status, slug: listing.slug || slugify(listing.title) };
    const problem = listingProblem(document);
    if (problem) { setError(problem); return; }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await shopApi<{ listing: Listing }>("admin/listings", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(document),
      });
      const saved = result.listing;
      setListing(saved);
      setListings(previous => [saved, ...(previous ?? []).filter(item => item.id !== saved.id)]);
      setNotice(status === "published" ? "Published on the test shop." : status === "archived" ? "Listing archived." : "Draft saved.");
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  async function upload(files: File[]) {
    if (!listing || !files.length || busy) return;
    if (files.length + listing.media.length > 12) { setError("Each listing can have up to 12 photos and videos."); return; }
    const invalid = files.find(file => file.size > (file.type.startsWith("video/") ? videoLimit : imageLimit));
    if (invalid) { setError(invalid.name + " exceeds the upload size limit."); return; }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      for (const file of files) {
        const result = await shopApi<{ media: Media }>("admin/upload/" + listing.id, {
          method: "POST", headers: { "Content-Type": file.type, "X-Upload-Length": String(file.size) }, body: file,
        });
        setListing(previous => previous?.id === listing.id ? { ...previous, media: [...previous.media, result.media] } : previous);
      }
      setNotice("Uploads ready. Save the listing to keep them attached.");
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  function move(index: number, change: number) {
    if (!listing) return;
    const media = [...listing.media];
    const target = index + change;
    [media[index], media[target]] = [media[target], media[index]];
    update({ media });
  }

  return <>
    <div className="shop-heading">
      <section><p className="eyebrow">Usonian Guitar Co. · Test shop</p><h1>Shop dashboard</h1></section>
      <a className="button secondary" href="/shop/">View test shop</a>
    </div>
    <div className="shop-actions">
      <button className={"button " + (tab === "listings" ? "primary" : "secondary")} disabled={busy} onClick={() => { setTab("listings"); setError(""); }}>Listings</button>
      <button className={"button " + (tab === "orders" ? "primary" : "secondary")} disabled={busy} onClick={showOrders}>Test orders</button>
      <span className="shop-muted">{checkoutReady ? "Stripe test checkout connected" : "Stripe test checkout awaiting configuration"}</span>
    </div>
    {error && <p role="alert" className="shop-message">{error}</p>}
    {notice && tab === "listings" && <p role="status" className="shop-message">{notice}</p>}
    {tab === "orders" ? <section className="shop-panel">
      <h2>Paid test orders</h2>
      {!orders && !error && <p role="status">Loading orders…</p>}
      {orders?.length === 0 && <p>No confirmed test payments yet.</p>}
      {orders?.map(order => <details className="shop-order" key={order.id}>
        <summary>{money(order.cents)} · {order.email ?? "Test order"} · {order.receivedAt} UTC</summary>
        <ul>{order.items.map((item, index) => <li key={index}>{item.quantity} × {item.description} · {money(item.amount_total)}</li>)}</ul>
        {order.shipping && <p>{order.shipping.name}<br />{Object.values(order.shipping.address).filter(Boolean).join(", ")}</p>}
        <small>{order.id}</small>
      </details>)}
    </section> : <div className="shop-admin">
      <aside className="shop-panel" aria-label="Listings">
        <button className="button primary" disabled={busy || !listings} onClick={() => edit(emptyListing())}>New listing</button>
        {!listings && !error && <p role="status">Loading listings…</p>}
        {listings?.length === 0 && <p>No listings yet.</p>}
        {listings?.map(item => <button className="shop-listing" aria-pressed={listing?.id === item.id} key={item.id} disabled={busy} onClick={() => edit(item)}>
          <strong>{item.title || "Untitled draft"}</strong><span>{item.status}</span>
        </button>)}
      </aside>
      {listing && <section className="shop-panel">
        <h2>{listing.title || "New listing"}</h2>
        <ol className="shop-steps">
          {steps.map((name, index) => <li key={name}><button className="button secondary" disabled={busy}
            aria-current={step === index ? "step" : undefined} onClick={() => setStep(index)}>{name}</button></li>)}
        </ol>
        <fieldset disabled={busy}>
          <legend>{steps[step]}</legend>
          {step === 0 && <>
            <label>Product title<input value={listing.title} maxLength={140} onChange={event => {
              const title = event.target.value;
              const currentGenerated = slugify(listing.title);
              update({ title, slug: !listing.revision && (!listing.slug || listing.slug === currentGenerated) ? slugify(title) : listing.slug });
            }} /></label>
            <label>Product URL name<input value={listing.slug === listing.id ? "" : listing.slug} maxLength={72} onChange={event => update({ slug: event.target.value })} onBlur={event => update({ slug: slugify(event.target.value) })} /></label>
            <label>Category<select value={listing.category} onChange={event => update({ category: event.target.value })}>
              {categories.map(item => <option key={item}>{item}</option>)}
            </select></label>
            <label>Description<textarea rows={5} maxLength={8000} value={listing.description} onChange={event => update({ description: event.target.value })} /></label>
            <label>Specifications<textarea rows={4} maxLength={4000} value={listing.specifications} onChange={event => update({ specifications: event.target.value })} placeholder="Dimensions, materials and instrument compatibility" /></label>
          </>}
          {step === 1 && <>
            {listing.variants.map((item, index) => <div className="shop-option" key={item.id}>
              <label>Option name<input value={item.name} maxLength={100} onChange={event => variant(index, { name: event.target.value })} /></label>
              <label>SKU<input value={item.sku} maxLength={64} onChange={event => variant(index, { sku: event.target.value })} /></label>
              <label>Price (USD)<input type="number" min="0" max="10000" step="0.01" defaultValue={item.cents ? (item.cents / 100).toFixed(2) : ""}
                onChange={event => variant(index, { cents: Math.round(Number(event.target.value) * 100) })} /></label>
              <label className="shop-check"><input type="checkbox" checked={item.available} onChange={event => variant(index, { available: event.target.checked })} />Available</label>
              <button className="button secondary" onClick={() => update({ variants: listing.variants.filter(choice => choice.id !== item.id) })}>Remove</button>
            </div>)}
            <button className="button secondary" disabled={listing.variants.length >= 20}
              onClick={() => update({ variants: [...listing.variants, { id: crypto.randomUUID(), name: "", sku: "", cents: 0, available: true }] })}>Add option</button>
          </>}
          {step === 2 && <>
            <label>Upload photos and videos<input type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
              onChange={event => { const files = Array.from(event.target.files ?? []); event.target.value = ""; void upload(files); }} /></label>
            <p className="shop-muted">JPEG, PNG or WebP up to 10 MB. MP4 or WebM up to 30 MB. The first photo becomes the catalog image.</p>
            <div className="shop-grid">{listing.media.map((item, index) => <div className="shop-card shop-upload" key={item.key}>
              <GalleryMedia item={item} listing={listing} admin />
              <label>{item.kind === "image" ? "Alt text" : "Video label"}<input value={item.alt} maxLength={240}
                onChange={event => update({ media: listing.media.map((other, position) => position === index ? { ...other, alt: event.target.value } : other) })} /></label>
              <div className="shop-actions">
                <button disabled={index === 0} onClick={() => move(index, -1)}>Earlier</button>
                <button disabled={index === listing.media.length - 1} onClick={() => move(index, 1)}>Later</button>
                <button onClick={() => update({ media: listing.media.filter(asset => asset.key !== item.key) })}>Remove</button>
              </div>
            </div>)}</div>
          </>}
          {step === 3 && <>
            <p className="eyebrow">{listing.category}</p><h3>{listing.title || "Untitled listing"}</h3>
            <p className="shop-description">{listing.description}</p><p className="shop-description">{listing.specifications}</p>
            <ul>{listing.variants.map(item => <li key={item.id}>{item.name || "Unnamed option"} · {item.sku || "No SKU"} · {money(item.cents)} · {item.available ? "Available" : "Unavailable"}</li>)}</ul>
            <div className="shop-gallery">{listing.media.map(item => <GalleryMedia key={item.key} listing={listing} item={item} admin />)}</div>
            {listing.status === "published" && <a className="text-link" href={"/shop/?product=" + listing.slug}>Open published test listing</a>}
          </>}
        </fieldset>
        <div className="shop-actions">
          {step > 0 && <button className="button secondary" disabled={busy} onClick={() => setStep(step - 1)}>Back</button>}
          {step < steps.length - 1 && <button className="button secondary" disabled={busy} onClick={() => setStep(step + 1)}>Continue</button>}
          <button className="button secondary" disabled={busy} onClick={() => save("draft")}>{listing.status === "published" ? "Unpublish to draft" : "Save as draft"}</button>
          {step === 3 && <button className="button primary" disabled={busy} onClick={() => save("published")}>
            {listing.status === "published" ? "Save published listing" : "Publish to test shop"}
          </button>}
          {listing.revision > 0 && listing.status !== "archived" && <button className="button secondary" disabled={busy} onClick={() => save("archived")}>Archive listing</button>}
          {busy && <span role="status">Working…</span>}
        </div>
      </section>}
    </div>}
  </>;
}
