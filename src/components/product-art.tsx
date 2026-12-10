
function Art({ slug, fg }: { slug: string; fg: string }) {
  const line = "var(--border)";
  const ink = "var(--muted-foreground)";

  switch (slug) {
    case "flyers":
      return (
        <g>
          <rect x="18" y="20" width="56" height="76" fill="var(--surface)" stroke={line} strokeWidth="2" />
          <rect x="14" y="26" width="56" height="76" fill="var(--surface)" stroke={ink} strokeWidth="2" transform="rotate(-4 14 26)" />
          <rect x="10" y="32" width="56" height="76" fill="var(--surface)" stroke={fg} strokeWidth="2" transform="rotate(-8 10 32)" />
          <line x1="18" y1="46" x2="58" y2="46" stroke={line} strokeWidth="3" />
          <line x1="18" y1="54" x2="50" y2="54" stroke={line} strokeWidth="3" />
          <line x1="18" y1="62" x2="54" y2="62" stroke={line} strokeWidth="3" />
        </g>
      );
    case "business-cards":
      return (
        <g>
          <rect x="10" y="28" width="72" height="44" fill="var(--surface)" stroke={fg} strokeWidth="2" />
          <rect x="16" y="34" width="72" height="44" fill="var(--surface)" stroke={ink} strokeWidth="2" />
          <line x1="24" y1="48" x2="64" y2="48" stroke={line} strokeWidth="3" />
          <line x1="24" y1="56" x2="52" y2="56" stroke={line} strokeWidth="3" />
        </g>
      );
    case "stickers":
      return (
        <g>
          <circle cx="32" cy="44" r="20" fill="var(--surface)" stroke={fg} strokeWidth="2" strokeDasharray="4 4" />
          <circle cx="64" cy="64" r="14" fill={fg} opacity="0.15" stroke={fg} strokeWidth="2" />
          <line x1="10" y1="78" x2="86" y2="78" stroke={line} strokeWidth="2" strokeDasharray="6 4" />
        </g>
      );
    case "banners":
      return (
        <g>
          <rect x="6" y="30" width="88" height="34" fill="var(--surface)" stroke={fg} strokeWidth="2" />
          <circle cx="12" cy="30" r="4" fill="none" stroke={ink} strokeWidth="2" />
          <circle cx="12" cy="64" r="4" fill="none" stroke={ink} strokeWidth="2" />
          <circle cx="88" cy="30" r="4" fill="none" stroke={ink} strokeWidth="2" />
          <circle cx="88" cy="64" r="4" fill="none" stroke={ink} strokeWidth="2" />
          <line x1="26" y1="44" x2="74" y2="44" stroke={line} strokeWidth="3" />
          <line x1="26" y1="52" x2="60" y2="52" stroke={line} strokeWidth="3" />
        </g>
      );
    case "posters":
      return (
        <g>
          <rect x="28" y="10" width="46" height="80" fill="var(--surface)" stroke={fg} strokeWidth="2" />
          <rect x="34" y="18" width="34" height="24" fill={fg} opacity="0.15" />
          <line x1="34" y1="52" x2="68" y2="52" stroke={line} strokeWidth="3" />
          <line x1="34" y1="60" x2="60" y2="60" stroke={line} strokeWidth="3" />
          <line x1="34" y1="68" x2="64" y2="68" stroke={line} strokeWidth="3" />
        </g>
      );
    case "folder":
      return (
        <g>
          <rect x="10" y="18" width="76" height="64" fill="var(--surface)" stroke={fg} strokeWidth="2" />
          <line x1="48" y1="18" x2="48" y2="82" stroke={fg} strokeWidth="2" strokeDasharray="5 4" />
          <line x1="20" y1="32" x2="42" y2="32" stroke={line} strokeWidth="3" />
          <line x1="56" y1="32" x2="78" y2="32" stroke={line} strokeWidth="3" />
          <line x1="20" y1="44" x2="42" y2="44" stroke={line} strokeWidth="3" />
          <line x1="56" y1="44" x2="78" y2="44" stroke={line} strokeWidth="3" />
        </g>
      );
    case "letterheads":
      return (
        <g>
          <rect x="24" y="12" width="52" height="76" fill="var(--surface)" stroke={fg} strokeWidth="2" />
          <rect x="30" y="18" width="20" height="8" fill={fg} opacity="0.15" />
          <line x1="30" y1="38" x2="70" y2="38" stroke={line} strokeWidth="3" />
          <line x1="30" y1="48" x2="70" y2="48" stroke={line} strokeWidth="3" />
          <line x1="30" y1="58" x2="70" y2="58" stroke={line} strokeWidth="3" />
          <line x1="30" y1="68" x2="56" y2="68" stroke={line} strokeWidth="3" />
        </g>
      );
    case "postcards":
      return (
        <g>
          <rect x="8" y="34" width="72" height="44" fill="var(--surface)" stroke={fg} strokeWidth="2" />
          <rect x="14" y="40" width="26" height="32" fill={fg} opacity="0.15" />
          <line x1="46" y1="44" x2="74" y2="44" stroke={line} strokeWidth="3" />
          <line x1="46" y1="52" x2="74" y2="52" stroke={line} strokeWidth="3" />
          <rect x="46" y="60" width="28" height="10" stroke={line} strokeWidth="2" fill="none" />
        </g>
      );
    default:
      return (
        <g>
          <rect x="20" y="20" width="60" height="60" fill="var(--surface)" stroke={fg} strokeWidth="2" />
        </g>
      );
  }
}

// The line art is drawn in the accent, for every product. It used to be drawn in
// a per-family hue (flyers orange, cards green, stickers violet, banners blue,
// posters amber), which put five colours of equal weight beside leuchtorange and
// made the accent one of five rather than the identity. What tells the products
// apart is the drawing and the name.
export function ProductArt({ slug, className }: { slug: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      role="img"
      aria-hidden="true"
    >
      <Art slug={slug} fg="var(--accent)" />
    </svg>
  );
}
