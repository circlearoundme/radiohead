import { redirect } from "next/navigation";
import { isSignedInAdminDetailed } from "./admin";

// Every admin page calls this itself. The layout guard alone is thin: layouts
// and pages render in parallel, so a page's service-role reads should never
// depend on an ancestor having run first.
export async function requireAdmin(): Promise<{ id: string }> {
  const state = await isSignedInAdminDetailed();
  if (!state.ok) {
    redirect(`/login?next=/admin&reason=${state.reason}`);
  }
  return { id: state.id };
}
