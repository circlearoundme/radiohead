export function captureAmountCents(
  currentTotalCents: number,
  authorizedCents: number,
): number | null {
  if (authorizedCents <= 0 || currentTotalCents <= 0) return null;
  if (currentTotalCents >= authorizedCents) return authorizedCents;
  return currentTotalCents;
}
