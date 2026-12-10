import { describe, expect, it } from "vitest";
import { jsonLd } from "./json-ld";

describe("jsonLd", () => {
  it("keeps the data intact after parsing", () => {
    const schema = { "@type": "Product", name: "Flyers & postcards" };

    expect(JSON.parse(jsonLd(schema))).toEqual(schema);
  });

  it("cannot be closed out of its script tag", () => {
    const schema = { name: "</script><img src=x onerror=alert(1)>" };

    const html = jsonLd(schema);

    expect(html).not.toContain("</script>");
    expect(html).not.toContain("<img");
    // Still the same string once a JSON parser reads it.
    expect(JSON.parse(html).name).toBe(schema.name);
  });

  it("escapes the characters that end a JavaScript string", () => {
    const html = jsonLd({ note: "line\u2028break\u2029and & ampersand" });

    expect(html).not.toContain("\u2028");
    expect(html).not.toContain("\u2029");
    expect(html).toContain("\\u0026");
    expect(JSON.parse(html).note).toBe("line\u2028break\u2029and & ampersand");
  });
});
