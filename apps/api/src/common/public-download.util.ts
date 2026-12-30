import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import type { IncomingMessage } from "node:http";
import { get } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

/** Everything that isn't the public internet: this host, its network, the cloud's metadata. */
const PRIVATE = new BlockList();

for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  PRIVATE.addSubnet(net, prefix, "ipv4");
}

/** The global unicast range, less what is carved out of it to reach an IPv4 or for documents. */
const PUBLIC_V6 = new BlockList();
PUBLIC_V6.addSubnet("2000::", 3, "ipv6");
const RESERVED_V6 = new BlockList();

for (const [net, prefix] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
] as const) {
  RESERVED_V6.addSubnet(net, prefix, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  switch (isIP(address)) {
    case 4:
      return !PRIVATE.check(address, "ipv4");
    case 6:
      return (
        PUBLIC_V6.check(address, "ipv6") && !RESERVED_V6.check(address, "ipv6")
      );
    default:
      return false;
  }
}

/**
 * Resolves a name for the connection itself, so that the address checked is
 * the address reached: a name can't answer twice differently.
 */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, found) => {
    if (err) return callback(err, "", 0);
    const addresses = found as LookupAddress[];

    if (
      addresses.length === 0 ||
      !addresses.every(({ address }) => isPublicAddress(address))
    ) {
      return callback(new Error(`${hostname} is not a public host`), "", 0);
    }

    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

/** Https on its own port, without credentials: null for anything else. */
export function publicHttpsUrl(value: string): URL | null {
  const url = URL.parse(value);

  if (
    url?.protocol !== "https:" ||
    url.port !== "" ||
    url.username ||
    url.password
  ) {
    return null;
  }

  // An address written in the URL never goes through the lookup.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  return isIP(host) && !isPublicAddress(host) ? null : url;
}

const MAX_REDIRECTS = 4;

interface DownloadLimits {
  maxBytes: number;
  timeoutMs: number;
  userAgent: string;
}

/**
 * Downloads a file from an address someone else chose. It only ever reaches
 * the public internet, redirects included, and gives up past a size or a time.
 */
export async function downloadPublicFile(
  address: string,
  { maxBytes, timeoutMs, userAgent }: DownloadLimits,
): Promise<Buffer> {
  const signal = AbortSignal.timeout(timeoutMs);
  let next = address;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = publicHttpsUrl(next);
    if (!url) throw new Error("Not a public https address");
    const response = await request(url, signal, userAgent);
    const { statusCode = 0, headers } = response;

    if (statusCode >= 300 && statusCode < 400 && headers.location) {
      response.destroy();
      next = new URL(headers.location, url).href;
      continue;
    }

    if (statusCode !== 200) {
      response.destroy();
      throw new Error(`Answered ${statusCode}`);
    }

    return readUpTo(response, maxBytes);
  }

  throw new Error("Too many redirects");
}

const request = (url: URL, signal: AbortSignal, userAgent: string) =>
  new Promise<IncomingMessage>((resolve, reject) => {
    get(
      url,
      {
        signal,
        lookup: publicLookup,
        headers: { "User-Agent": userAgent, Accept: "image/*" },
      },
      resolve,
    ).on("error", reject);
  });

async function readUpTo(
  response: AsyncIterable<Buffer> & { destroy: () => unknown },
  maxBytes: number,
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of response) {
    size += chunk.length;

    if (size > maxBytes) {
      response.destroy();
      throw new Error(`Larger than ${maxBytes} bytes`);
    }

    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
}
