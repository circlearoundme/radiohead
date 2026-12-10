-- Catalog copy in Lithuanian, stored next to the English instead of inside the
-- translation dictionary. The reason is who edits it: taglines, descriptions and
-- the option labels are merchandising copy, and the shop already edits them in
-- /admin/products. A dictionary keyed by slug would have needed a deploy for every
-- new product and would have fallen back to English silently — this way an empty
-- Lithuanian column is visible in the admin form, next to the field that fills it.
--
-- English stays in the original columns and remains the fallback: a null or empty
-- `*_lt` value renders the English string, so a half-translated catalogue degrades
-- per field rather than per page.
alter table public.products
  add column if not exists tagline_lt text,
  add column if not exists description_lt text;

alter table public.product_options
  add column if not exists group_label_lt text,
  add column if not exists option_label_lt text;

-- Seed what the catalogue ships with, so the Lithuanian storefront is not English
-- on the day this lands. `coalesce` keeps it re-runnable: a store that has already
-- typed its own wording is never overwritten by re-pasting this file.
update public.products set
  tagline_lt = coalesce(tagline_lt, 'Dalijamos, segamos, pakišamos po durimis'),
  description_lt = coalesce(description_lt, 'Vienpusės ar dvipusės skrajutės ant šilkinio ar perdirbto popieriaus. Kaina apima spalvotą spaudą abiejose pusėse.')
where slug = 'flyers';

update public.products set
  tagline_lt = coalesce(tagline_lt, 'Tai, ką įduodate sakydami, ką darote'),
  description_lt = coalesce(description_lt, 'Storas kartonas, pasirinktinai švelnaus pojūčio laminacija. Tiekiama po 100 vnt. paminkštintose dėžutėse.')
where slug = 'business-cards';

update public.products set
  tagline_lt = coalesce(tagline_lt, 'Išpjauti, lupami po vieną'),
  description_lt = coalesce(description_lt, 'Viniliniai lipdukai su 3 mm baltu tarpu, išpjauti pagal jūsų formą ritinyje.')
where slug = 'stickers';

update public.products set
  tagline_lt = coalesce(tagline_lt, 'Ta, kuri dabar kabo prie jūsų parduotuvės'),
  description_lt = coalesce(description_lt, 'Atsparūs orui PVC baneriai su užlenktais kraštais ir kilpelėmis kas 50 cm. Maketas spausdinamas 720 dpi raiška.')
where slug = 'banners';

update public.products set
  tagline_lt = coalesce(tagline_lt, 'Sienoms, kurioms reikia daugiau nei dažų'),
  description_lt = coalesce(description_lt, 'Vidaus plakatai ant 200 g plakatinio popieriaus, suvynioti ir siunčiami tūboje.')
where slug = 'posters';

update public.products set
  tagline_lt = coalesce(tagline_lt, 'Sulankstoma skrajutė, kuri atrodo kaip mažas bukletas'),
  description_lt = coalesce(description_lt, 'Keturių puslapių sulankstomos skrajutės: vienas lankstymas, dvigubai daugiau vietos jūsų istorijai.')
where slug = 'folder';

update public.products set
  tagline_lt = coalesce(tagline_lt, 'Popierius, ant kurio spausdinamos jūsų sąskaitos'),
  description_lt = coalesce(description_lt, 'A4 blankai, ofsetinė kokybė, tinkami bet kuriam biuro spausdintuvui.')
where slug = 'letterheads';

update public.products set
  tagline_lt = coalesce(tagline_lt, 'Antspauduojami, užrašomi, laikomi ant šaldytuvo'),
  description_lt = coalesce(description_lt, 'Stori atvirukai, spausdinami iš abiejų pusių, apvalūs kampai pasirinktinai.')
where slug = 'postcards';

-- Group labels. These are denormalised across a product's options, so they are
-- matched by their English text rather than by product — one statement per label,
-- and it covers every product that uses it.
update public.product_options set group_label_lt = coalesce(group_label_lt, 'Dydis')
  where group_label = 'Size';
update public.product_options set group_label_lt = coalesce(group_label_lt, 'Popierius')
  where group_label = 'Paper stock';
update public.product_options set group_label_lt = coalesce(group_label_lt, 'Kartonas')
  where group_label = 'Card stock';
update public.product_options set group_label_lt = coalesce(group_label_lt, 'Apdaila')
  where group_label = 'Finish';
update public.product_options set group_label_lt = coalesce(group_label_lt, 'Medžiaga')
  where group_label = 'Material';
update public.product_options set group_label_lt = coalesce(group_label_lt, 'Pjūvis')
  where group_label = 'Cut';
update public.product_options set group_label_lt = coalesce(group_label_lt, 'Kampai')
  where group_label = 'Corners';
update public.product_options set group_label_lt = coalesce(group_label_lt, 'Tvirtinimas')
  where group_label = 'Fixing';

-- Option labels that are pure dimensions ("A5 · 148 × 210 mm", "100 × 150 cm") are
-- deliberately left null: the Lithuanian is byte-identical, so storing it would be
-- duplicate data that can drift. Those fall back to the English column, which is
-- already correct in both languages.
update public.product_options set option_label_lt = coalesce(option_label_lt, '40 mm apskritimas')
  where option_label = '40 mm circle';
update public.product_options set option_label_lt = coalesce(option_label_lt, '60 mm apskritimas')
  where option_label = '60 mm circle';
update public.product_options set option_label_lt = coalesce(option_label_lt, '100 × 100 mm kvadratas')
  where option_label = '100 × 100 mm square';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'A5 sulankstytas (A4 išskleistas)')
  where option_label = 'A5 folded (A4 open)';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'A4 sulankstytas (A3 išskleistas)')
  where option_label = 'A4 folded (A3 open)';

-- Paper, board and finish names. The shop should read these once: paper trade names
-- ("silk", "soft touch", "offset") are the vocabulary the supplier answers the phone
-- with, and translating them wrongly means promising a stock that is not on the shelf.
update public.product_options set option_label_lt = coalesce(option_label_lt, '135 g šilkas')
  where option_label = '135 g silk';
update public.product_options set option_label_lt = coalesce(option_label_lt, '170 g šilkas')
  where option_label = '170 g silk';
update public.product_options set option_label_lt = coalesce(option_label_lt, '250 g šilkas')
  where option_label = '250 g silk';
update public.product_options set option_label_lt = coalesce(option_label_lt, '350 g šilkas')
  where option_label = '350 g silk';
update public.product_options set option_label_lt = coalesce(option_label_lt, '300 g perdirbtas')
  where option_label = '300 g recycled';
update public.product_options set option_label_lt = coalesce(option_label_lt, '80 g ofsetinis')
  where option_label = '80 g offset';
update public.product_options set option_label_lt = coalesce(option_label_lt, '90 g ofsetinis')
  where option_label = '90 g offset';
update public.product_options set option_label_lt = coalesce(option_label_lt, '100 g aukščiausios kokybės baltas')
  where option_label = '100 g premium white';
-- "400 g soft touch" keeps the English trade name: there is no Lithuanian term a
-- customer or a supplier would recognise, so it is left to fall back on purpose.
update public.product_options set option_label_lt = coalesce(option_label_lt, 'Nepadengtas')
  where option_label = 'Uncoated';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'Matine laminacija')
  where option_label = 'Matte lamination';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'Blizgi laminacija')
  where option_label = 'Gloss lamination';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'Matinis')
  where option_label = 'Matte';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'Blizgus')
  where option_label = 'Gloss';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'Balta vinilinė plėvelė')
  where option_label = 'White vinyl';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'Skaidri vinilinė plėvelė')
  where option_label = 'Transparent vinyl';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'Holografinė')
  where option_label = 'Holographic';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'Apskritimas')
  where option_label = 'Circle';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'Pjūvis pagal kontūrą')
  where option_label = 'Contour cut';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'Statūs')
  where option_label = 'Square';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'Apvalūs')
  where option_label = 'Rounded';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'Kilpelės kas 50 cm')
  where option_label = 'Eyelets every 50 cm';
update public.product_options set option_label_lt = coalesce(option_label_lt, 'Kišenės stulpui viršuje ir apačioje')
  where option_label = 'Pole pockets top and bottom';

-- Verify (expect: no nulls among the seeded rows, and 8 products with a tagline):
--   select count(*) from public.products where tagline_lt is null;
--   select count(*) from public.product_options where group_label_lt is null;
