alter table products
  add column if not exists tagline text,
  add column if not exists default_quantity int not null default 1,
  add column if not exists max_quantity int not null default 1000,
  add column if not exists file_hint text,
  add column if not exists turnaround text[] not null default '{standard,express}';

alter table product_options
  add column if not exists group_label text,
  add column if not exists option_label text,
  add column if not exists metadata jsonb;

insert into products (slug, name, tagline, description, base_price_cents, default_quantity, max_quantity, file_hint)
values
  ('flyers', 'Flyers', 'Handed out, pinned up, slid under doors', 'Single or double-sided flyers on silk or recycled stock. Prices include full colour printing on both sides.', 22, 250, 5000, 'One PDF, single or multiple pages, one page per side.'),
  ('business-cards', 'Business cards', 'The thing you hand over when you say what you do', 'Thick stock, optional soft-touch lamination. Supplied in padded boxes of 100.', 19, 100, 2000, 'Front and back on separate pages of the same PDF.'),
  ('stickers', 'Stickers', 'Kiss-cut, peeled off one at a time', 'Vinyl stickers, printed with a 3 mm white margin and cut to your shape on a roll.', 45, 100, 2000, 'Single page PDF. Keep important details 3 mm inside the cut line.'),
  ('banners', 'Banners', 'The one hanging outside your shop right now', 'Weatherproof PVC banners with hemmed edges and eyelets every 50 cm. Artwork printed at 720 dpi.', 850, 1, 50, 'Single page PDF, 1:1 scale. Add 5 mm bleed on all sides.'),
  ('posters', 'Posters', 'For walls that need more than paint', 'Indoor posters on 200 g poster stock, rolled and shipped in a tube.', 320, 10, 500, 'Single page PDF at final size, with 3 mm bleed.')
on conflict (slug) do update set
  tagline = excluded.tagline,
  description = excluded.description,
  base_price_cents = excluded.base_price_cents,
  default_quantity = excluded.default_quantity,
  max_quantity = excluded.max_quantity,
  file_hint = excluded.file_hint,
  active = true;

insert into product_options (product_id, name, value, price_modifier_cents, group_label, option_label, metadata)
select p.id, v.name, v.value, v.price_modifier_cents, v.group_label, v.option_label, v.metadata::jsonb
from products p
join (values
  ('flyers', 'size', 'a6', 0, 'Size', 'A6 · 105 × 148 mm', '{"widthMm":105,"heightMm":148}'),
  ('flyers', 'size', 'a5', 4, 'Size', 'A5 · 148 × 210 mm', '{"widthMm":148,"heightMm":210}'),
  ('flyers', 'size', 'a4', 10, 'Size', 'A4 · 210 × 297 mm', '{"widthMm":210,"heightMm":297}'),
  ('flyers', 'stock', '135g-silk', 0, 'Paper stock', '135 g silk', null),
  ('flyers', 'stock', '250g-silk', 3, 'Paper stock', '250 g silk', null),
  ('flyers', 'stock', '300g-recycled', 5, 'Paper stock', '300 g recycled', null),
  ('flyers', 'finish', 'none', 0, 'Finish', 'Uncoated', null),
  ('flyers', 'finish', 'matte', 2, 'Finish', 'Matte lamination', null),
  ('flyers', 'finish', 'gloss', 2, 'Finish', 'Gloss lamination', null),
  ('business-cards', 'size', '85x55', 0, 'Size', '85 × 55 mm', '{"widthMm":85,"heightMm":55}'),
  ('business-cards', 'size', '90x50', 0, 'Size', '90 × 50 mm', '{"widthMm":90,"heightMm":50}'),
  ('business-cards', 'stock', '350g', 0, 'Card stock', '350 g silk', null),
  ('business-cards', 'stock', '400g', 6, 'Card stock', '400 g soft touch', null),
  ('business-cards', 'corners', 'square', 0, 'Corners', 'Square', null),
  ('business-cards', 'corners', 'rounded', 1, 'Corners', 'Rounded', null),
  ('stickers', 'size', '40mm', 0, 'Size', '40 mm circle', '{"widthMm":40,"heightMm":40}'),
  ('stickers', 'size', '60mm', 4, 'Size', '60 mm circle', '{"widthMm":60,"heightMm":60}'),
  ('stickers', 'size', '100mm', 9, 'Size', '100 × 100 mm square', '{"widthMm":100,"heightMm":100}'),
  ('stickers', 'material', 'white-vinyl', 0, 'Material', 'White vinyl', null),
  ('stickers', 'material', 'transparent', 3, 'Material', 'Transparent vinyl', null),
  ('stickers', 'material', 'holographic', 8, 'Material', 'Holographic', null),
  ('stickers', 'cut', 'circle', 0, 'Cut', 'Circle', null),
  ('stickers', 'cut', 'contour', 5, 'Cut', 'Contour cut', null),
  ('banners', 'size', '100x150', 0, 'Size', '100 × 150 cm', '{"widthMm":1000,"heightMm":1500}'),
  ('banners', 'size', '200x100', 600, 'Size', '200 × 100 cm', '{"widthMm":2000,"heightMm":1000}'),
  ('banners', 'size', '300x100', 1400, 'Size', '300 × 100 cm', '{"widthMm":3000,"heightMm":1000}'),
  ('banners', 'eyelets', 'eyelets', 0, 'Fixing', 'Eyelets every 50 cm', null),
  ('banners', 'eyelets', 'pole-pockets', 400, 'Fixing', 'Pole pockets top and bottom', null),
  ('posters', 'size', 'a3', 0, 'Size', 'A3 · 297 × 420 mm', '{"widthMm":297,"heightMm":420}'),
  ('posters', 'size', 'a2', 350, 'Size', 'A2 · 420 × 594 mm', '{"widthMm":420,"heightMm":594}'),
  ('posters', 'size', 'a1', 900, 'Size', 'A1 · 594 × 841 mm', '{"widthMm":594,"heightMm":841}'),
  ('posters', 'finish', 'matte', 0, 'Finish', 'Matte', null),
  ('posters', 'finish', 'gloss', 0, 'Finish', 'Gloss', null)
) as v(slug, name, value, price_modifier_cents, group_label, option_label, metadata) on v.slug = p.slug
on conflict (product_id, name, value) do update set
  price_modifier_cents = excluded.price_modifier_cents,
  group_label = excluded.group_label,
  option_label = excluded.option_label,
  metadata = excluded.metadata;

insert into pricing_rules (product_id, min_quantity, max_quantity, unit_price_cents)
select p.id, t.min_quantity, t.max_quantity, t.unit_price_cents
from products p
join (values
  ('flyers', 1, 24, 22), ('flyers', 25, 99, 16), ('flyers', 100, 499, 10), ('flyers', 500, 9999, 8),
  ('business-cards', 1, 24, 19), ('business-cards', 25, 99, 12), ('business-cards', 100, 499, 9), ('business-cards', 500, 9999, 7),
  ('stickers', 1, 24, 45), ('stickers', 25, 99, 32), ('stickers', 100, 499, 21), ('stickers', 500, 9999, 15),
  ('banners', 1, 24, 850), ('banners', 25, 99, 790), ('banners', 100, 499, 720), ('banners', 500, 9999, 650),
  ('posters', 1, 24, 320), ('posters', 25, 99, 240), ('posters', 100, 499, 180), ('posters', 500, 9999, 140)
) as t(slug, min_quantity, max_quantity, unit_price_cents) on t.slug = p.slug;

alter table products enable row level security;
alter table product_options enable row level security;
alter table pricing_rules enable row level security;

create policy "anyone can read active products"
  on products for select using (active = true);
create policy "anyone can read product options"
  on product_options for select using (true);
create policy "anyone can read pricing rules"
  on pricing_rules for select using (true);
