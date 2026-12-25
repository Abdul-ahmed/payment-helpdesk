/**
 * Stops other websites from using a visitor's browser to reach the MCP endpoint.
 * - Host must be a name we serve. This blocks DNS rebinding, where a hostile domain is pointed at our address.
 * - Origin, which browsers send, must be this same site. Clients that are not browsers may leave it out.
 */
export function isAllowedRequest(host: string | undefined, origin: string | undefined, allowedHosts: string[]): boolean {
  if (!host || !URL.canParse(`http://${host}`)) return false;
  if (!allowedHosts.includes(new URL(`http://${host}`).hostname)) return false;
  if (origin === undefined) return true;
  return URL.canParse(origin) && new URL(origin).host === host.toLowerCase();
}
