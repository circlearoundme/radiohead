import type { Turnaround } from "@/modules/pricing/engine";

export type OptionGroup = {
  name: string;
  label: string;
  options: { value: string; label: string; priceModifierCents: number }[];
};

export type ProductSize = {
  value: string;
  label: string;
  widthMm: number;
  heightMm: number;
  priceModifierCents: number;
};

export type Product = {
  // Database uuid (products.id). Static fallback products use the slug.
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  basePriceCents: number;
  tiers: { min: number; max: number; unitPriceCents: number }[];
  defaultQuantity: number;
  maxQuantity: number;
  sizes: ProductSize[];
  optionGroups: OptionGroup[];
  turnaround: Turnaround[];
  fileHint: string;
  imageUrl: string | null;
};

const standardTiers = [
  { min: 1, max: 24, unitPriceCents: 0 },
  { min: 25, max: 99, unitPriceCents: 0 },
  { min: 100, max: 499, unitPriceCents: 0 },
  { min: 500, max: 9999, unitPriceCents: 0 },
];

function tiers(unitPrices: number[]) {
  return standardTiers.map((t, i) => ({ ...t, unitPriceCents: unitPrices[i] }));
}

export const products: Product[] = [
  {
    id: "flyers",
    slug: "flyers",
    name: "Flyers",
    tagline: "Handed out, pinned up, slid under doors",
    description:
      "Single or double-sided flyers on silk or recycled stock. Prices include full colour printing on both sides.",
    basePriceCents: 22,
    tiers: tiers([22, 16, 10, 8]),
    defaultQuantity: 250,
    maxQuantity: 5000,
    sizes: [
      { value: "a6", label: "A6 · 105 × 148 mm", widthMm: 105, heightMm: 148, priceModifierCents: 0 },
      { value: "a5", label: "A5 · 148 × 210 mm", widthMm: 148, heightMm: 210, priceModifierCents: 4 },
      { value: "a4", label: "A4 · 210 × 297 mm", widthMm: 210, heightMm: 297, priceModifierCents: 10 },
    ],
    optionGroups: [
      {
        name: "stock",
        label: "Paper stock",
        options: [
          { value: "135g-silk", label: "135 g silk", priceModifierCents: 0 },
          { value: "250g-silk", label: "250 g silk", priceModifierCents: 3 },
          { value: "300g-recycled", label: "300 g recycled", priceModifierCents: 5 },
        ],
      },
      {
        name: "finish",
        label: "Finish",
        options: [
          { value: "none", label: "Uncoated", priceModifierCents: 0 },
          { value: "matte", label: "Matte lamination", priceModifierCents: 2 },
          { value: "gloss", label: "Gloss lamination", priceModifierCents: 2 },
        ],
      },
    ],
    turnaround: ["standard", "express"],
    fileHint: "One PDF, single or multiple pages, one page per side.",
    imageUrl: null,
  },
  {
    id: "business-cards",
    slug: "business-cards",
    name: "Business cards",
    tagline: "The thing you hand over when you say what you do",
    description:
      "Thick stock, optional soft-touch lamination. Supplied in padded boxes of 100.",
    basePriceCents: 19,
    tiers: tiers([19, 12, 9, 7]),
    defaultQuantity: 100,
    maxQuantity: 2000,
    sizes: [
      { value: "85x55", label: "85 × 55 mm", widthMm: 85, heightMm: 55, priceModifierCents: 0 },
      { value: "90x50", label: "90 × 50 mm", widthMm: 90, heightMm: 50, priceModifierCents: 0 },
    ],
    optionGroups: [
      {
        name: "stock",
        label: "Card stock",
        options: [
          { value: "350g", label: "350 g silk", priceModifierCents: 0 },
          { value: "400g", label: "400 g soft touch", priceModifierCents: 6 },
        ],
      },
      {
        name: "corners",
        label: "Corners",
        options: [
          { value: "square", label: "Square", priceModifierCents: 0 },
          { value: "rounded", label: "Rounded", priceModifierCents: 1 },
        ],
      },
    ],
    turnaround: ["standard", "express"],
    fileHint: "Front and back on separate pages of the same PDF.",
    imageUrl: null,
  },
  {
    id: "stickers",
    slug: "stickers",
    name: "Stickers",
    tagline: "Kiss-cut, peeled off one at a time",
    description:
      "Vinyl stickers, printed with a 3 mm white margin and cut to your shape on a roll.",
    basePriceCents: 45,
    tiers: tiers([45, 32, 21, 15]),
    defaultQuantity: 100,
    maxQuantity: 2000,
    sizes: [
      { value: "40mm", label: "40 mm circle", widthMm: 40, heightMm: 40, priceModifierCents: 0 },
      { value: "60mm", label: "60 mm circle", widthMm: 60, heightMm: 60, priceModifierCents: 4 },
      { value: "100mm", label: "100 × 100 mm square", widthMm: 100, heightMm: 100, priceModifierCents: 9 },
    ],
    optionGroups: [
      {
        name: "material",
        label: "Material",
        options: [
          { value: "white-vinyl", label: "White vinyl", priceModifierCents: 0 },
          { value: "transparent", label: "Transparent vinyl", priceModifierCents: 3 },
          { value: "holographic", label: "Holographic", priceModifierCents: 8 },
        ],
      },
      {
        name: "cut",
        label: "Cut",
        options: [
          { value: "circle", label: "Circle", priceModifierCents: 0 },
          { value: "contour", label: "Contour cut", priceModifierCents: 5 },
        ],
      },
    ],
    turnaround: ["standard", "express"],
    fileHint: "Single page PDF. Keep important details 3 mm inside the cut line.",
    imageUrl: null,
  },
  {
    id: "banners",
    slug: "banners",
    name: "Banners",
    tagline: "The one hanging outside your shop right now",
    description:
      "Weatherproof PVC banners with hemmed edges and eyelets every 50 cm. Artwork printed at 720 dpi.",
    basePriceCents: 850,
    tiers: tiers([850, 790, 720, 650]),
    defaultQuantity: 1,
    maxQuantity: 50,
    sizes: [
      { value: "100x150", label: "100 × 150 cm", widthMm: 1000, heightMm: 1500, priceModifierCents: 0 },
      { value: "200x100", label: "200 × 100 cm", widthMm: 2000, heightMm: 1000, priceModifierCents: 600 },
      { value: "300x100", label: "300 × 100 cm", widthMm: 3000, heightMm: 1000, priceModifierCents: 1400 },
    ],
    optionGroups: [
      {
        name: "eyelets",
        label: "Fixing",
        options: [
          { value: "eyelets", label: "Eyelets every 50 cm", priceModifierCents: 0 },
          { value: "pole-pockets", label: "Pole pockets top and bottom", priceModifierCents: 400 },
        ],
      },
    ],
    turnaround: ["standard", "express"],
    fileHint: "Single page PDF, 1:1 scale. Add 5 mm bleed on all sides.",
    imageUrl: null,
  },
  {
    id: "posters",
    slug: "posters",
    name: "Posters",
    tagline: "For walls that need more than paint",
    description:
      "Indoor posters on 200 g poster stock, rolled and shipped in a tube.",
    basePriceCents: 320,
    tiers: tiers([320, 240, 180, 140]),
    defaultQuantity: 10,
    maxQuantity: 500,
    sizes: [
      { value: "a3", label: "A3 · 297 × 420 mm", widthMm: 297, heightMm: 420, priceModifierCents: 0 },
      { value: "a2", label: "A2 · 420 × 594 mm", widthMm: 420, heightMm: 594, priceModifierCents: 350 },
      { value: "a1", label: "A1 · 594 × 841 mm", widthMm: 594, heightMm: 841, priceModifierCents: 900 },
    ],
    optionGroups: [
      {
        name: "finish",
        label: "Finish",
        options: [
          { value: "matte", label: "Matte", priceModifierCents: 0 },
          { value: "gloss", label: "Gloss", priceModifierCents: 0 },
        ],
      },
    ],
    turnaround: ["standard", "express"],
    fileHint: "Single page PDF at final size, with 3 mm bleed.",
    imageUrl: null,
  },
  {
    id: "folder",
    slug: "folder",
    name: "Folder",
    tagline: "The folded flyer that reads like a small brochure",
    description:
      "Four-page folded flyers: one fold, double the room for your story.",
    basePriceCents: 28,
    tiers: tiers([28, 20, 13, 10]),
    defaultQuantity: 250,
    maxQuantity: 5000,
    sizes: [
      { value: "a5-fold", label: "A5 folded (A4 open)", widthMm: 148, heightMm: 210, priceModifierCents: 0 },
      { value: "a4-fold", label: "A4 folded (A3 open)", widthMm: 210, heightMm: 297, priceModifierCents: 8 },
    ],
    optionGroups: [
      {
        name: "stock",
        label: "Paper stock",
        options: [
          { value: "135g-silk", label: "135 g silk", priceModifierCents: 0 },
          { value: "170g-silk", label: "170 g silk", priceModifierCents: 3 },
        ],
      },
      {
        name: "finish",
        label: "Finish",
        options: [
          { value: "none", label: "Uncoated", priceModifierCents: 0 },
          { value: "matte", label: "Matte lamination", priceModifierCents: 2 },
        ],
      },
    ],
    turnaround: ["standard", "express"],
    fileHint: "Single PDF with all four pages in reading order.",
    imageUrl: null,
  },
  {
    id: "letterheads",
    slug: "letterheads",
    name: "Letterheads",
    tagline: "The paper your invoices are printed on",
    description:
      "A4 letterheads, offset quality, run through any office printer.",
    basePriceCents: 14,
    tiers: tiers([14, 11, 8, 6]),
    defaultQuantity: 500,
    maxQuantity: 5000,
    sizes: [
      { value: "a4", label: "A4 · 210 × 297 mm", widthMm: 210, heightMm: 297, priceModifierCents: 0 },
    ],
    optionGroups: [
      {
        name: "stock",
        label: "Paper stock",
        options: [
          { value: "80g", label: "80 g offset", priceModifierCents: 0 },
          { value: "90g", label: "90 g offset", priceModifierCents: 1 },
          { value: "100g", label: "100 g premium white", priceModifierCents: 2 },
        ],
      },
    ],
    turnaround: ["standard", "express"],
    fileHint: "Single page PDF at A4, with 3 mm bleed.",
    imageUrl: null,
  },
  {
    id: "postcards",
    slug: "postcards",
    name: "Postcards",
    tagline: "Stamped, written on, kept on the fridge",
    description:
      "Thick postcards, printed both sides, rounded corners optional.",
    basePriceCents: 24,
    tiers: tiers([24, 18, 12, 9]),
    defaultQuantity: 100,
    maxQuantity: 5000,
    sizes: [
      { value: "a6", label: "A6 · 105 × 148 mm", widthMm: 105, heightMm: 148, priceModifierCents: 0 },
      { value: "a5", label: "A5 · 148 × 210 mm", widthMm: 148, heightMm: 210, priceModifierCents: 5 },
    ],
    optionGroups: [
      {
        name: "stock",
        label: "Card stock",
        options: [
          { value: "250g", label: "250 g silk", priceModifierCents: 0 },
          { value: "350g", label: "350 g silk", priceModifierCents: 3 },
        ],
      },
      {
        name: "corners",
        label: "Corners",
        options: [
          { value: "square", label: "Square", priceModifierCents: 0 },
          { value: "rounded", label: "Rounded", priceModifierCents: 1 },
        ],
      },
    ],
    turnaround: ["standard", "express"],
    fileHint: "Front and back on separate pages of the same PDF.",
    imageUrl: null,
  },
];

export function getProduct(slug: string): Product | undefined {
  return products.find((p) => p.slug === slug);
}

export function fromPrice(product: Product): number {
  const lowestTier = [...product.tiers].sort((a, b) => a.unitPriceCents - b.unitPriceCents)[0];
  return lowestTier.unitPriceCents;
}
