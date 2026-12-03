import crypto from "crypto";
import dns from "dns";
import net from "net";
import { prisma } from "@/app/lib/db";

const TRUSTED_HOSTS = new Set([
  "fastcaption.app",
  "www.fastcaption.app",
  "localhost",
  "127.0.0.1",
]);

/**
 * Sanitize a relative redirect target to prevent open redirects.
 * Allows only relative paths starting with a single `/`.
 */
export function sanitizeRedirectPath(
  raw: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (/[\x00-\x1f\x7f\\@]/.test(trimmed)) return fallback;
  try {
    const parsed = new URL(trimmed, "https://fastcaption.internal");
    if (parsed.origin !== "https://fastcaption.internal") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Resolve a trusted application origin for checkout redirects and webhook callbacks.
 * Never trusts the client-controlled `Origin` request header.
 */
export function getTrustedOrigin(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      const u = new URL(configured);
      if (u.protocol === "https:" || u.protocol === "http:") {
        return u.origin;
      }
    } catch {
      // Fall through to request.url host allowlist
    }
  }

  try {
    const reqUrl = new URL(request.url);
    const host = reqUrl.hostname.toLowerCase();
    if (TRUSTED_HOSTS.has(host) || host.endsWith(".fastcaption.app")) {
      return reqUrl.origin;
    }
  } catch {
    // Fall through
  }

  return "https://fastcaption.app";
}

/**
 * Validate a Supabase Storage object path against an allowlist of tenant-scoped prefixes.
 * Rejects traversal segments, backslashes, control characters, and leading slashes.
 */
export function validateStoragePath(
  storagePath: string | null | undefined,
  allowedPrefixes: string[]
): boolean {
  if (!storagePath || typeof storagePath !== "string") return false;
  if (storagePath.length > 512) return false;
  if (
    storagePath.startsWith("/") ||
    storagePath.includes("\\") ||
    /[\x00-\x1f\x7f]/.test(storagePath)
  ) {
    return false;
  }
  const segments = storagePath.split("/");
  if (segments.some((s) => !s || s === "." || s === "..")) {
    return false;
  }
  return allowedPrefixes.some((prefix) => storagePath.startsWith(prefix));
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10/8, 127/8
  if (a === 169 && b === 254) return true; // link-local / cloud metadata 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isBlockedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return isBlockedIpv4(ip);
  if (family === 6) {
    const lower = ip.toLowerCase();
    if (lower === "::" || lower === "::1") return true;
    if (lower.startsWith("fe80:") || lower.startsWith("fc") || lower.startsWith("fd")) {
      return true;
    }
    if (lower.startsWith("::ffff:")) {
      const mapped = lower.slice(7);
      if (net.isIP(mapped) === 4) return isBlockedIpv4(mapped);
      return true;
    }
    if (lower.startsWith("ff")) return true; // multicast
    return false;
  }
  return true;
}

/**
 * Validate a user-supplied external audio URL against SSRF.
 * Requires HTTPS, rejects credentials/localhost/internal hostnames, and
 * verifies all DNS-resolved IPs are public.
 */
export async function validatePublicAudioUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid audioUrl");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Only HTTPS audioUrl is allowed");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Credentials in audioUrl are not allowed");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("Private or internal audioUrl host is not allowed");
  }

  if (net.isIP(host)) {
    if (isBlockedIp(host)) {
      throw new Error("Private or reserved IP in audioUrl is not allowed");
    }
    return parsed;
  }

  const records = await dns.promises.lookup(host, { all: true });
  if (!records.length) {
    throw new Error("Unable to resolve audioUrl host");
  }
  for (const rec of records) {
    if (isBlockedIp(rec.address)) {
      throw new Error("audioUrl resolves to a private or reserved IP");
    }
  }

  return parsed;
}

/**
 * Build an RFC 5987 safe Content-Disposition header with an ASCII fallback
 * so non-ASCII (e.g., Thai) filenames never throw ByteString errors or inject headers.
 */
export function safeContentDisposition(baseName: string, ext: string): string {
  const cleanExt = ext.replace(/[^a-zA-Z0-9]/g, "") || "txt";
  const cleanBase = (baseName || "subtitle")
    .replace(/[\r\n\0"\\;/]/g, "_")
    .trim() || "subtitle";
  const asciiBase =
    cleanBase
      .replace(/[^\x20-\x7e]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "") || "subtitle";
  const encoded = encodeURIComponent(`${cleanBase}.${cleanExt}`);
  return `attachment; filename="${asciiBase}.${cleanExt}"; filename*=UTF-8''${encoded}`;
}

/**
 * Hash an API key with SHA-256 for storage and constant-prefix indexing.
 */
export function hashApiKey(rawKey: string): string {
  return "sha256:" + crypto.createHash("sha256").update(rawKey).digest("hex");
}

/**
 * Authenticate a Bearer API key from `Authorization: Bearer <key>`.
 * Supports hashed keys (`sha256:...`) and legacy plaintext keys during transition.
 */
export async function authenticateApiKey(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken || rawToken.length > 256) {
    return null;
  }

  const hashed = hashApiKey(rawToken);
  const apiKey = await prisma.apiKey.findFirst({
    where: {
      OR: [{ key: hashed }, { key: rawToken }],
    },
    include: { user: true },
  });

  if (!apiKey) return null;

  // Fire-and-forget lastUsed update
  prisma.apiKey
    .update({
      where: { id: apiKey.id },
      data: { lastUsed: new Date() },
    })
    .catch(() => {});

  return apiKey;
}

/** Sanitize ASS style strings to prevent section/event injection via commas or newlines. */
export function sanitizeAssString(
  val: string | undefined,
  fallback: string,
  maxLen = 64
): string {
  if (!val || typeof val !== "string") return fallback;
  const cleaned = val
    .replace(/[\r\n\0,{}]/g, "")
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

/** Validate an ASS BGR hex color (`&HAABBGGRR` or `&HBBGGRR`). */
export function validateAssColor(
  val: string | undefined,
  fallback: string
): string {
  if (!val || typeof val !== "string") return fallback;
  const trimmed = val.trim();
  return /^&H[0-9A-Fa-f]{6,8}$/.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

/** Safely serialize JSON-LD for `<script type="application/ld+json">` tags. */
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
