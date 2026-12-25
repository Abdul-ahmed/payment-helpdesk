const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];

/**
 * The visitor's address, for the rate limit. In production every connection comes from Caddy on this machine,
 * which puts the visitor's address in X-Forwarded-For. Anyone can send that header, so it is believed only when
 * the connection comes from this machine. The last entry is the one Caddy added.
 */
export function clientIp(remoteAddress: string | undefined, forwardedFor: string | undefined): string {
  const direct = remoteAddress ?? 'unknown';
  if (!LOOPBACK.includes(direct)) return direct;
  return forwardedFor?.split(',').at(-1)?.trim() || direct;
}
