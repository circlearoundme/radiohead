import type { Dict } from "./en";

// `dict.products` is a literal object (so a typo in a key fails the build), which
// means indexing it by a slug that came out of the database needs widening. The
// fallback rule is the interesting part and it belongs in one place: an
// admin-created product has no translation until somebody adds one, and then the
// database name is the right answer rather than an empty string.
export function productName(dict: Dict, slug: string, fallback: string): string {
  return (dict.products as Record<string, string | undefined>)[slug] ?? fallback;
}
