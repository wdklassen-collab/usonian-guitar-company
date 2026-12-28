"use client";

import { useEffect, useMemo, useState } from "react";
import { categories, money } from "../../storefront/model";
import type { Listing } from "../../storefront/model";
import { Guide } from "./Guide";
import { GalleryMedia, shopApi } from "./common";

type Line = { slug: string; variantId: string; quantity: number };


export default function Shop() {
  const [preview, setPreview] = useState(false);
  const cartKey = preview ? "usonian-preview-guide-cart" : "usonian-test-shop-cart";
  const [listings, setListings] = useState<Listing[]>();
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [slug, setSlug] = useState("");
  const [variant, setVariant] = useState("");
  const [cart, setCart] = useState<Line[]>([]);
  const [restored, setRestored] = useState(false);
  const [checkoutReady, setCheckoutReady] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [attempt, setAttempt] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const returned = params.get("checkout") === "complete";
    const target = params.get("product") ?? "";
    setSlug(target);
    shopApi<{ listings: Listing[]; checkoutReady: boolean; preview?: boolean }>("catalog").then(result => {
      setPreview(!!result.preview);
      setComplete(returned && !result.preview);
      setListings(result.listings);
      setCheckoutReady(!result.preview && result.checkoutReady);
    }).catch(failure => setError(failure.message));
  }, []);
  useEffect(() => {
    if (!listings) return;
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(cartKey) ?? "[]");
      if (!complete && Array.isArray(saved)) setCart(saved.filter(item =>
        typeof item?.slug === "string" && typeof item.variantId === "string" &&
        Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 20).slice(0, 10));
    } catch { /* The cart also works without browser storage. */ }
    setRestored(true);
  }, [listings, cartKey, complete]);
  useEffect(() => {
    if (restored) {
      try { localStorage.setItem(cartKey, JSON.stringify(cart)); } catch { /* Storage is optional. */ }
    }
  }, [cart, restored, cartKey]);

  const product = listings?.find(item => item.slug === slug);
  const option = product?.variants.find(item => item.id === variant && item.available)
    ?? product?.variants.find(item => item.available);
  const cartRows = useMemo(() => cart.map(line => {
    const listing = listings?.find(item => item.slug === line.slug);
    return { ...line, listing, option: listing?.variants.find(item => item.id === line.variantId && item.available) };
  }), [cart, listings]);
  const total = cartRows.reduce((amount, line) => amount + (line.option?.cents ?? 0) * line.quantity, 0);

  function add() {
    if (!product || !option) return;
    const existing = cart.find(item => item.slug === product.slug && item.variantId === option.id);
    if (existing?.quantity === 20 || (!existing && cart.length >= 10)) {
      setNotice("The cart supports 10 distinct options and up to 20 units of each.");
      return;
    }
    setCart(existing ? cart.map(item => item === existing ? { ...item, quantity: item.quantity + 1 } : item)
      : [...cart, { slug: product.slug, variantId: option.id, quantity: 1 }]);
    setAttempt("");
    setCartOpen(true);
    window.scrollTo(0, 0);
    setNotice(product.title + " added to your cart.");
  }

  async function checkout() {
    const id = attempt || crypto.randomUUID();
    setAttempt(id);
    setError("");
    setBusy(true);
    try {
      const result = await shopApi<{ url: string }>("checkout", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attempt: id, lines: cart }),
      });
      window.location.assign(result.url);
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  const filtered = listings?.filter(item =>
    (!category || item.category === category) &&
    [item.title, item.description, item.specifications, item.category].join(" ").toLowerCase().includes(search.trim().toLowerCase()));

  return <>
    <div className="shop-heading">
      {preview ? <div className="guide-crumb">
        {product ? <a href="/shop/">← Back to shop</a> : <strong>Workshop store</strong>}
        <span>Preview</span>
      </div> : <section><p className="eyebrow">Usonian Guitar Co.</p><h1>{product?.title ?? "Lutherie Tools"}</h1>
        {!product && <p>Jigs, guides and templates from our Colorado workshop.</p>}</section>}
      <button className="button secondary" type="button" onClick={() => { setCartOpen(!cartOpen); setNotice(""); }} aria-expanded={cartOpen}>
        Cart ({cart.reduce((count, item) => count + item.quantity, 0)})
      </button>
    </div>
    {error && <p className="shop-message" role="alert">{error}</p>}
    {complete && <p className="shop-message" role="status">You returned from Stripe test checkout. Check the order dashboard to verify payment.</p>}
    {notice && <p className="shop-message" role="status">{notice}</p>}
    {cartOpen && <section className="shop-panel" aria-label="Shopping cart">
      <h2>Your cart</h2>
      {cartRows.length === 0 && <p>Your cart is empty.</p>}
      {cartRows.map((line, index) => <div className="shop-row" key={line.slug + line.variantId}>
        <div><strong>{line.listing?.title ?? "Product unavailable"}</strong><p>{line.option?.name ?? "Option unavailable"}</p></div>
        <label>Quantity <input type="number" min="1" max="20" value={line.quantity} disabled={busy} onChange={event => {
          const quantity = Number(event.target.value);
          if (Number.isInteger(quantity) && quantity >= 1 && quantity <= 20) {
            setCart(cart.map((item, position) => position === index ? { ...item, quantity } : item));
            setAttempt("");
          }
        }} /></label>
        <span>{line.option ? money(line.option.cents * line.quantity) : "—"}</span>
        <button className="button secondary" disabled={busy} onClick={() => { setNotice(""); setCart(cart.filter((_, position) => position !== index)); setAttempt(""); }}>Remove</button>
      </div>)}
      {cartRows.length > 0 && <div className="shop-actions">
        <strong>Subtotal {money(total)}</strong>
        <button className="button primary" disabled={busy || !checkoutReady || cartRows.some(line => !line.option)} onClick={checkout}>
          {busy ? "Opening Stripe…" : "Test checkout"}
        </button>
        {!checkoutReady && <p>{preview ? "Preview only. Checkout and shipping are disabled." : "Stripe test checkout is awaiting configuration."}</p>}
      </div>}
    </section>}
    {preview && listings?.length ? <>
      {slug && !product && <p role="status">That item is unavailable. Here’s the featured guide.</p>}
      <Guide item={listings[0]} detail={!!product} add={add} />
    </> : product ? <section className="shop-detail">
      <div className="shop-gallery">{product.media.map(item => <GalleryMedia key={item.key} item={item} listing={product} />)}</div>
      <div className="shop-panel">
        <a className="text-link" href="/shop/">All products</a>
        <p className="eyebrow">{product.category}</p>
        <p className="shop-description">{product.description}</p>
        {!!product.specifications && <><h2>Specifications</h2><p className="shop-description">{product.specifications}</p></>}
        {option ? <>
          <label>Option<select value={option.id} onChange={event => setVariant(event.target.value)}>
            {product.variants.map(item => <option key={item.id} value={item.id} disabled={!item.available}>{item.name} · {money(item.cents)}{item.available ? "" : " · Unavailable"}</option>)}
          </select></label>
          <p><strong>{money(option.cents)}</strong> <span className="shop-muted">SKU {option.sku}</span></p>
          <button className="button primary" onClick={add}>Add to cart</button>
        </> : <p>Currently unavailable.</p>}
      </div>
    </section> : <>
      {slug && listings && <p>This product is unavailable. Browse the catalog below.</p>}
      <div className="shop-filters">
        <label>Search products<input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label>Category<select value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>
          {categories.map(item => <option value={item} key={item}>{item}</option>)}</select></label>
      </div>
      {!listings && !error && <p role="status">Loading products…</p>}
      {filtered?.length === 0 && <p>{listings?.length ? "No products match those filters." : "No test listings are published yet."}</p>}
      <div className="shop-grid">
        {filtered?.map(item => {
          const photo = item.media.find(asset => asset.kind === "image");
          const prices = item.variants.filter(choice => choice.available).map(choice => choice.cents);
          return <article className="shop-card" key={item.id}>
            {photo && <GalleryMedia item={photo} listing={item} />}
            <div><p className="eyebrow">{item.category}</p><h2><a href={"/shop/?product=" + item.slug}>{item.title}</a></h2>
              <p>{prices.length ? (new Set(prices).size > 1 ? "From " : "") + money(Math.min(...prices)) : "Currently unavailable"}</p></div>
          </article>;
        })}
      </div>
    </>}
  </>;
}
