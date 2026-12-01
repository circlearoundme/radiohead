const FAMILY_COLORS: Record<string, { fg: string; soft: string }> = {
  flyers: { fg: "var(--accent)", soft: "var(--accent-soft)" },
  "business-cards": { fg: "var(--success)", soft: "var(--success-soft)" },
  stickers: { fg: "var(--violet)", soft: "var(--violet-soft)" },
  banners: { fg: "var(--info)", soft: "var(--info-soft)" },
  posters: { fg: "var(--warning)", soft: "var(--warning-soft)" },
  folder: { fg: "var(--info)", soft: "var(--info-soft)" },
  letterheads: { fg: "var(--success)", soft: "var(--success-soft)" },
  postcards: { fg: "var(--accent)", soft: "var(--accent-soft)" },
};

export function familyColor(slug: string) {
  return FAMILY_COLORS[slug] ?? { fg: "var(--accent)", soft: "var(--accent-soft)" };
}
