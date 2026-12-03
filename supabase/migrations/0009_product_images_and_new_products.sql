alter table products add column if not exists image_url text;

insert into products (slug, name, tagline, description, base_price_cents, default_quantity, max_quantity, file_hint)
values
  ('folder', 'Folder', 'The folded flyer that reads like a small brochure', 'Four-page folded flyers: one fold, double the room for your story.', 28, 250, 5000, 'Single PDF with all four pages in reading order.'),
  ('letterheads', 'Letterheads', 'The paper your invoices are printed on', 'A4 letterheads, offset quality, run through any office printer.', 14, 500, 5000, 'Single page PDF at A4, with 3 mm bleed.'),
  ('postcards', 'Postcards', 'Stamped, written on, kept on the fridge', 'Thick postcards, printed both sides, rounded corners optional.', 24, 100, 5000, 'Front and back on separate pages of the same PDF.')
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
  ('folder', 'size', 'a5-fold', 0, 'Size', 'A5 folded (A4 open)', '{"widthMm":148,"heightMm":210}'),
  ('folder', 'size', 'a4-fold', 8, 'Size', 'A4 folded (A3 open)', '{"widthMm":210,"heightMm":297}'),
  ('folder', 'stock', '135g-silk', 0, 'Paper stock', '135 g silk', null),
  ('folder', 'stock', '170g-silk', 3, 'Paper stock', '170 g silk', null),
  ('folder', 'finish', 'none', 0, 'Finish', 'Uncoated', null),
  ('folder', 'finish', 'matte', 2, 'Finish', 'Matte lamination', null),
  ('letterheads', 'size', 'a4', 0, 'Size', 'A4 · 210 × 297 mm', '{"widthMm":210,"heightMm":297}'),
  ('letterheads', 'stock', '80g', 0, 'Paper stock', '80 g offset', null),
  ('letterheads', 'stock', '90g', 1, 'Paper stock', '90 g offset', null),
  ('letterheads', 'stock', '100g', 2, 'Paper stock', '100 g premium white', null),
  ('postcards', 'size', 'a6', 0, 'Size', 'A6 · 105 × 148 mm', '{"widthMm":105,"heightMm":148}'),
  ('postcards', 'size', 'a5', 5, 'Size', 'A5 · 148 × 210 mm', '{"widthMm":148,"heightMm":210}'),
  ('postcards', 'stock', '250g', 0, 'Card stock', '250 g silk', null),
  ('postcards', 'stock', '350g', 3, 'Card stock', '350 g silk', null),
  ('postcards', 'corners', 'square', 0, 'Corners', 'Square', null),
  ('postcards', 'corners', 'rounded', 1, 'Corners', 'Rounded', null)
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
  ('folder', 1, 24, 28), ('folder', 25, 99, 20), ('folder', 100, 499, 13), ('folder', 500, 9999, 10),
  ('letterheads', 1, 24, 14), ('letterheads', 25, 99, 11), ('letterheads', 100, 499, 8), ('letterheads', 500, 9999, 6),
  ('postcards', 1, 24, 24), ('postcards', 25, 99, 18), ('postcards', 100, 499, 12), ('postcards', 500, 9999, 9)
) as t(slug, min_quantity, max_quantity, unit_price_cents) on t.slug = p.slug;
