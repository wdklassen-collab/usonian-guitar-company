export type Media = { key: string; kind: "image" | "video"; alt: string };
export type Variant = { id: string; name: string; sku: string; cents: number; available: boolean };
export type Listing = {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string;
  specifications: string;
  variants: Variant[];
  media: Media[];
  status: "draft" | "published" | "archived";
  revision: number;
};

export const categories = ["Alignment Guides", "Headstock Templates", "Tuning Machine Locators",
  "Nut Spacing Guides", "Ukulele Tools", "Jigs & Fixtures", "Parts & Materials"];
export const imageLimit = 10 * 1024 * 1024;
export const videoLimit = 30 * 1024 * 1024;
export const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);

export function slugify(title: string) {
  return title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .slice(0, 72).replace(/^-|-$/g, "");
}

export function emptyListing(): Listing {
  return {
    id: crypto.randomUUID(), slug: "", title: "", category: categories[0],
    description: "", specifications: "", media: [],
    variants: [{ id: crypto.randomUUID(), name: "Standard", sku: "", cents: 0, available: true }],
    status: "draft", revision: 0,
  };
}

export function listingProblem(listing: Listing) {
  if (listing.status !== "published") return null;
  if (!listing.title || !listing.description || !listing.slug) return "Add a title, product URL and description.";
  if (!listing.media.some(item => item.kind === "image")) return "Upload a product photo.";
  if (!listing.variants.length || listing.variants.some(item => !item.name || !item.sku || item.cents < 50)) {
    return "Enter a name, SKU and price of at least $0.50 for each option.";
  }
  return null;
}
