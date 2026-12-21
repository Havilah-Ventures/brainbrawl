/**
 * One public address (ADR-0029). In production, a request on any other host (an older address
 * or Vercel's own aliases) is sent to the same path and query on the public address with a
 * permanent redirect, so old invite links and QR codes still land in the game.
 * Returns the URL to redirect to, or null to carry on.
 */
export function canonicalRedirect(requestUrl: URL, canonicalOrigin: string | null): URL | null {
  if (canonicalOrigin === null) return null;
  const target = new URL(canonicalOrigin);
  if (requestUrl.host === target.host) return null;
  return new URL(`${requestUrl.pathname}${requestUrl.search}`, target);
}
