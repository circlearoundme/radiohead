// Structured data is injected with `dangerouslySetInnerHTML`, which means the
// JSON is parsed as HTML while the browser reads the page. `JSON.stringify`
// escapes quotes but not `<`, so a product description containing `</script>`
// closes the tag and everything after it is markup: stored XSS on every page
// that renders the product. The values come from the database, which makes this
// an admin-controlled sink rather than a public one -- and still a sink worth
// closing, because the admin panel is not the only way a row gets there.
//
// `\u003c` is valid JSON for `<`, so search engines and card validators read the
// same data after parsing. U+2028/U+2029 are escaped for the same reason they
// break `eval`: they are line terminators in JavaScript but legal raw in JSON.
export function jsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
