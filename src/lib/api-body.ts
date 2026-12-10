import { NextResponse } from "next/server";
import type { z } from "zod";

// Reading a JSON body and validating it were two prologues in every JSON route:
// a try/catch that turned malformed JSON into a 400, then a `safeParse` with its
// own message for a body that parsed but said the wrong thing. Both failures are
// the caller's fault, so they share one shape and one place.
//
// The schema decides the type: `data` is what the schema outputs, so a route
// never casts the parsed body back to the shape it hopes it has.
export type BodyResult<S extends z.ZodType> =
  | { ok: true; data: z.output<S> }
  | { ok: false; response: NextResponse };

export async function readValidatedBody<S extends z.ZodType>(
  req: Request,
  schema: S,
  message: string,
): Promise<BodyResult<S>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Invalid JSON body." }, { status: 400 }),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, response: NextResponse.json({ error: message }, { status: 400 }) };
  }
  return { ok: true, data: parsed.data };
}
