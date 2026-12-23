"use client";

import type { Listing, Media } from "../../storefront/model";

export async function shopApi<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/shop/" + path, { cache: "no-store", ...init });
  const data = await response.json().catch(() => null) as { error?: string } | null;
  if (!response.ok) throw new Error(data?.error ?? "The shop could not complete this request.");
  return data as T;
}

export function GalleryMedia({ item, listing, admin = false }: { item: Media; listing: Listing; admin?: boolean }) {
  const root = admin ? "/api/shop/admin/media/" + listing.id : "/api/shop/media/" + listing.slug;
  const src = root + "/" + item.key;
  return item.kind === "video"
    ? <video controls playsInline preload="metadata" src={src} aria-label={item.alt || listing.title || "Product video"} />
    : <img loading="lazy" src={src} alt={item.alt || listing.title || "Product photo"} />;
}
