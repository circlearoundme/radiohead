import { headers } from "next/headers";

// The per-request CSP nonce minted in src/middleware.ts. Every inline <script>
// must carry it, or a strict script-src blocks the script once CSP_ENFORCE=1.
export async function cspNonce(): Promise<string | undefined> {
  return (await headers()).get("x-nonce") ?? undefined;
}
