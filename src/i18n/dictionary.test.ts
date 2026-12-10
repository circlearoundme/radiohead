import { describe, expect, it } from "vitest";
import { en, type Dict } from "./en";
import { lt } from "./lt";
import { LOCALES, getDict, isLocale } from "./index";
import { formatDate, formatPrice, interpolate } from "./format";

// The dictionary is a plain typed object, so TypeScript already refuses a
// Lithuanian file that is missing a key. These tests cover what the type system
// cannot see: placeholders, empty values, array lengths, and the sneaky one — a
// key that exists in both languages but still holds the English text. That last
// case compiles, renders, and is invisible in review, which is exactly how an
// untranslated sentence survives for months.

// Values that are the same in both languages on purpose: brand names, file
// formats, and words a Lithuanian print shop would also leave untranslated.
// Nothing needs the exemption today, which is what we want -- adding an entry
// should be a decision, not the shortcut someone takes to make this test pass.
const IDENTICAL_BY_DESIGN = new Set<string>([
  "notFound.kicker", // "404" -- a status code, not a word
]);

type Flat = Record<string, string>;

function flatten(value: unknown, path = "", out: Flat = {}): Flat {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => flatten(entry, `${path}[${index}]`, out));
    return out;
  }
  if (value && typeof value === "object") {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      flatten(entry, path ? `${path}.${key}` : key, out);
    }
    return out;
  }
  out[path] = String(value);
  return out;
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

const EN = flatten(en);
const LT = flatten(lt);

describe("dictionaries", () => {
  it("declares the same leaf keys in both languages", () => {
    expect(Object.keys(LT).sort()).toEqual(Object.keys(EN).sort());
  });

  it("keeps the same placeholders in both languages", () => {
    const mismatched = Object.keys(EN)
      .filter((key) => key in LT)
      .filter((key) => placeholders(EN[key]).join(",") !== placeholders(LT[key]).join(","))
      .map((key) => ({
        key,
        en: placeholders(EN[key]),
        lt: placeholders(LT[key]),
      }));

    expect(mismatched).toEqual([]);
  });

  it("has no empty or untrimmed values", () => {
    const bad = [...Object.entries(EN), ...Object.entries(LT)]
      .filter(([, value]) => value.trim() !== value || value.trim() === "")
      .map(([key, value]) => `${key}=${JSON.stringify(value)}`);

    expect(bad).toEqual([]);
  });

  it("translates every value instead of copying the English one", () => {
    const untranslated = Object.keys(EN)
      .filter((key) => key in LT)
      .filter((key) => !IDENTICAL_BY_DESIGN.has(key))
      .filter((key) => EN[key] === LT[key])
      .map((key) => `${key}: ${JSON.stringify(EN[key])}`);

    expect(untranslated).toEqual([]);
  });

  it("keeps arrays the same length, so no accordion loses an item", () => {
    const arrays = (dict: Dict): Record<string, number> => {
      const out: Record<string, number> = {};
      const walk = (value: unknown, path: string) => {
        if (Array.isArray(value)) {
          out[path] = value.length;
          value.forEach((entry, index) => walk(entry, `${path}[${index}]`));
          return;
        }
        if (value && typeof value === "object") {
          for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
            walk(entry, path ? `${path}.${key}` : key);
          }
        }
      };
      walk(dict, "");
      return out;
    };

    expect(arrays(lt)).toEqual(arrays(en));
  });

  it("names itself after the locale it is served for", () => {
    for (const { code } of LOCALES) {
      expect(getDict(code).locale).toBe(code);
    }
  });

  it("only accepts a locale it actually has", () => {
    expect(isLocale("lt")).toBe(true);
    expect(isLocale("en")).toBe(true);
    expect(isLocale("de")).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });
});

describe("interpolate", () => {
  it("replaces every named placeholder", () => {
    expect(
      interpolate("{name} is {size}. The limit is {max} MB.", {
        name: "flyer.pdf",
        size: "60 MB",
        max: 50,
      }),
    ).toBe("flyer.pdf is 60 MB. The limit is 50 MB.");
  });

  it("leaves a placeholder alone when no value is given", () => {
    expect(interpolate("Limit is {max} MB", {})).toBe("Limit is {max} MB");
  });

  it("does not treat the replacement value as a pattern", () => {
    expect(interpolate("{name}", { name: "$& $1 $'" })).toBe("$& $1 $'");
  });
});

describe("formatting follows the locale", () => {
  it("writes prices the way each language writes them", () => {
    const enPrice = formatPrice(123450, "en");
    const ltPrice = formatPrice(123450, "lt");

    expect(enPrice).not.toBe(ltPrice);
    // Lithuanian puts the sign after the amount and uses a decimal comma.
    expect(ltPrice.trimEnd().endsWith("€")).toBe(true);
    expect(ltPrice).toContain(",");
    expect(enPrice).toContain("€");
  });

  it("defaults to English where no visitor is asking, so emails do not drift", () => {
    expect(formatPrice(1000)).toBe(formatPrice(1000, "en"));
  });

  it("formats dates without asking the machine", () => {
    const date = "2026-12-09T10:00:00Z";
    expect(formatDate(date, "en")).not.toBe(formatDate(date, "lt"));
    expect(formatDate(date, "lt")).toMatch(/2026/);
  });
});
