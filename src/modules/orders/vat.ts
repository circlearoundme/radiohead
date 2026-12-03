const VAT_ID_PATTERN = /^[A-Z]{2}[A-Z0-9]{2,13}$/;

export function normalizeVatId(raw: string): string | null {
  const value = raw.trim().toUpperCase().replace(/[ \t]/g, "");
  if (!VAT_ID_PATTERN.test(value)) return null;
  return value;
}

function ltVatChecksum(digits: string): boolean {
  if (!/^\d{9}$/.test(digits)) return false;
  const d = digits.split("").map(Number);
  const sum1to8 = d.slice(0, 8).reduce((a, b) => a + b, 0);
  if (d[8] === ((sum1to8 + 1) % 10)) return true;
  const weighted =
    -1 * d[0] + 2 * d[1] + 3 * d[2] + 4 * d[3] + 5 * d[4] + 6 * d[5] + 7 * d[6] + 8 * d[7];
  const r = (weighted + 1) % 11;
  const expected = r === 10 ? 0 : r;
  return d[8] === expected;
}

export function formatValidVatId(vatId: string): boolean {
  const normalized = normalizeVatId(vatId);
  if (!normalized) return false;
  const country = normalized.slice(0, 2);
  const number = normalized.slice(2);
  if (country === "LT" && !ltVatChecksum(number)) return false;
  return true;
}

export type ViesResult =
  | { valid: true }
  | { valid: false; reason: string }
  | { unknown: true };

export async function checkVies(vatId: string): Promise<ViesResult> {
  const normalized = normalizeVatId(vatId);
  if (!normalized) return { valid: false, reason: "Malformed VAT ID." };
  const country = normalized.slice(0, 2);
  const number = normalized.slice(2);
  try {
    const res = await fetch(
      `https://ec.europa.eu/taxation_customs/vies/rest-api/ms/${country}/vat/${number}`,
      { signal: AbortSignal.timeout(4000), cache: "no-store" },
    );
    if (res.status === 404) return { valid: false, reason: "VAT ID not registered in VIES." };
    if (!res.ok) return { unknown: true };
    const data = (await res.json()) as { isValid?: boolean };
    return data.isValid ? { valid: true } : { valid: false, reason: "VAT ID is not valid in VIES." };
  } catch {
    return { unknown: true };
  }
}
