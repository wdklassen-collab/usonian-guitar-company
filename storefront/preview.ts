import type { Listing } from "./model";

// Test-only catalog fixture from eBay 188282046357. Never used to price checkout.
export const previewGuide: Listing = {
  id: "preview-neck-guide", slug: "neck-centering-guide", revision: 1, status: "draft",
  category: "Alignment Guides", title: "Neck Centering & Bridge Alignment Guide",
  description: "Center the guide on the neck, set your scale length and check the bridge position against the neck centerline before you commit to placement.",
  specifications: "23⅜″–27⅛″",
  variants: [{ id: "preview-black", name: "Black", sku: "PREVIEW-NCG-V2", cents: 7699, available: true }],
  media: [
    ["10", "Black guide aligned with an acoustic guitar neck and bridge"],
    ["04", "Full length of the adjustable rail and both centering mechanisms"],
    ["03", "Side view of the self-centering arms and locking hardware"],
    ["07", "Scale rail running from the fretboard across the guitar top"],
    ["09", "Close-up of the locating screw at the saddle slot"]
  ].map(([photo, alt]) => ({ key: "guide-" + photo + ".webp", kind: "image", alt }))
};
