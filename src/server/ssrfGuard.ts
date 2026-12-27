import dns from 'node:dns/promises';
import net from 'node:net';

export function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b, c] = parts;
  if (a === 0) return true; // 0.0.0.0/8 current network
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 IETF protocol
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 TEST-NET-3
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function expandIpv6ToHextets(raw: string): number[] | null {
  const ip = raw.toLowerCase().split('%')[0];
  if (ip.includes('.')) {
    // Handle IPv4-embedded IPv6 such as ::ffff:127.0.0.1 or 64:ff9b::127.0.0.1
    const lastColon = ip.lastIndexOf(':');
    if (lastColon === -1) return null;
    const v4Part = ip.slice(lastColon + 1);
    const octets = v4Part.split('.').map((n) => Number.parseInt(n, 10));
    if (octets.length !== 4 || octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return null;
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    return expandIpv6ToHextets(`${ip.slice(0, lastColon + 1)}${hi}:${lo}`);
  }
  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves[1] ? halves[1].split(':') : [];
  const missing = 8 - (left.length + right.length);
  if ((halves.length === 1 && left.length !== 8) || (halves.length === 2 && missing < 0)) return null;
  const full = halves.length === 2 ? [...left, ...Array<string>(missing).fill('0'), ...right] : left;
  const parsed = full.map((h) => Number.parseInt(h, 16));
  if (parsed.length !== 8 || parsed.some((n) => Number.isNaN(n) || n < 0 || n > 0xffff)) return null;
  return parsed;
}

export function isPrivateOrReservedIpv6(ip: string): boolean {
  const hextets = expandIpv6ToHextets(ip);
  if (!hextets) return true; // fail closed
  const [h0, h1, h2, h3, h4, h5, h6, h7] = hextets;

  // :: unspecified or ::1 loopback
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0 && h6 === 0 && (h7 === 0 || h7 === 1)) {
    return true;
  }
  // ::/96 IPv4-compatible or ::ffff:0:0/96 IPv4-mapped
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && (h5 === 0 || h5 === 0xffff)) {
    const v4 = `${h6 >> 8}.${h6 & 0xff}.${h7 >> 8}.${h7 & 0xff}`;
    return isPrivateOrReservedIpv4(v4);
  }
  // 64:ff9b::/96 & 64:ff9b:1::/48 NAT64
  if (h0 === 0x0064 && h1 === 0xff9b) {
    if (h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) {
      const v4 = `${h6 >> 8}.${h6 & 0xff}.${h7 >> 8}.${h7 & 0xff}`;
      return isPrivateOrReservedIpv4(v4);
    }
    return true;
  }
  // 2002::/16 6to4
  if (h0 === 0x2002) {
    const v4 = `${h1 >> 8}.${h1 & 0xff}.${h2 >> 8}.${h2 & 0xff}`;
    return isPrivateOrReservedIpv4(v4);
  }
  // 2001::/32 Teredo (block transition space conservatively)
  if (h0 === 0x2001 && h1 === 0x0000) return true;
  // 2001:db8::/32 documentation
  if (h0 === 0x2001 && h1 === 0x0db8) return true;
  // fc00::/7 unique local
  if ((h0 & 0xfe00) === 0xfc00) return true;
  // fe80::/10 link-local
  if ((h0 & 0xffc0) === 0xfe80) return true;
  // fec0::/10 site-local deprecated
  if ((h0 & 0xffc0) === 0xfec0) return true;
  // ff00::/8 multicast
  if ((h0 & 0xff00) === 0xff00) return true;
  return false;
}

export function isBlockedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateOrReservedIpv4(ip);
  if (version === 6) return isPrivateOrReservedIpv6(ip);
  return true;
}

export function validateOutboundUrlSyntax(
  rawUrl: string,
  options?: { allowHttp?: boolean }
): { ok: true; url: string; hostname: string } | { ok: false; error: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return { ok: false, error: 'URL is empty.' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'URL is not valid.' };
  }
  const allowHttp = options?.allowHttp ?? process.env.NODE_ENV !== 'production';
  if (parsed.protocol !== 'https:' && !(allowHttp && parsed.protocol === 'http:')) {
    return {
      ok: false,
      error: allowHttp
        ? 'URL must use http:// or https://.'
        : 'Production outbound URLs must use https://.',
    };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URL must not embed credentials.' };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa') ||
    host === 'metadata.google.internal' ||
    host === 'metadata'
  ) {
    return { ok: false, error: 'Blocked private or internal host.' };
  }
  const ipVersion = net.isIP(host);
  if (ipVersion !== 0 && isBlockedIp(host)) {
    return { ok: false, error: 'Blocked private or reserved IP address.' };
  }
  return { ok: true, url: parsed.toString(), hostname: host };
}

export async function validateOutboundUrlWithDns(
  rawUrl: string,
  options?: { allowHttp?: boolean; allowLoopbackForTest?: boolean }
): Promise<{ ok: true; url: string; resolvedIps: string[] } | { ok: false; error: string }> {
  if (options?.allowLoopbackForTest && process.env.NODE_ENV !== 'production') {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return { ok: true, url: parsed.toString(), resolvedIps: ['127.0.0.1'] };
      }
    } catch {
      return { ok: false, error: 'URL is not valid.' };
    }
  }
  const syntax = validateOutboundUrlSyntax(rawUrl, options);
  if (!syntax.ok) return syntax;

  if (net.isIP(syntax.hostname) !== 0) {
    return { ok: true, url: syntax.url, resolvedIps: [syntax.hostname] };
  }

  try {
    const records = await dns.lookup(syntax.hostname, { all: true, verbatim: true });
    if (!records || records.length === 0) {
      return { ok: false, error: 'Target hostname could not be resolved.' };
    }
    for (const rec of records) {
      if (isBlockedIp(rec.address)) {
        return { ok: false, error: 'Target hostname resolves to a blocked private or reserved IP.' };
      }
    }
    return { ok: true, url: syntax.url, resolvedIps: records.map((r) => r.address) };
  } catch {
    return { ok: false, error: 'DNS resolution failed for target host.' };
  }
}

export async function safeFetchOutbound(
  rawUrl: string,
  init: RequestInit & { timeoutMs?: number; maxRedirects?: number; allowHttp?: boolean } = {}
): Promise<Response> {
  const { timeoutMs = 10_000, maxRedirects = 0, allowHttp, ...fetchInit } = init;
  let currentUrl = rawUrl;
  let hops = 0;

  while (true) {
    const check = await validateOutboundUrlWithDns(currentUrl, { allowHttp });
    if (!check.ok) {
      throw new Error(`SSRF_BLOCKED: ${check.error}`);
    }

    const res = await fetch(check.url, {
      ...fetchInit,
      redirect: 'manual',
      signal: AbortSignal.timeout(Math.min(Math.max(timeoutMs, 1000), 30_000)),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location || hops >= maxRedirects) {
        throw new Error(`SSRF_BLOCKED: Outbound redirects are disabled (HTTP ${res.status}).`);
      }
      currentUrl = new URL(location, check.url).toString();
      hops += 1;
      continue;
    }
    return res;
  }
}
