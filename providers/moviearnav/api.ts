import { ProviderContext } from "../types";

export const MOBILE_HOSTS = [
  "https://api6.aoneroom.com",
  "https://apig.inmoviebox.com",
  "https://api.inmoviebox.com",
  "https://api5.aoneroom.com",
];

export const WEB_DOMAINS = [
  "https://123moviesfree.club",
  "https://movie-box.co",
  "https://movieboxonline.net",
  "https://h5-api.aoneroom.com",
  "https://movieboxhd.net",
];

const GATEWAY_SECRET_B64 = "76iRl07s0xSN9jqmEWAt79EBJZulIQIsV64FZr2O";
const TOKEN_KV_KEY = "moviebox_guest_token";
const TOKEN_TS_KV_KEY = "moviebox_guest_token_ts";
const TOKEN_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

// Pure-JS Base64 & UTF-8 helpers (sandbox has no Buffer or Node crypto)
const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function utf8ToBytes(str: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      const cp = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
      bytes.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return bytes;
}

export function base64ToBytes(b64: string): number[] {
  const clean = b64.replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/]/g, "");
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = B64_CHARS.indexOf(clean[i]);
    const c2 = B64_CHARS.indexOf(clean[i + 1]);
    const c3 = i + 2 < clean.length ? B64_CHARS.indexOf(clean[i + 2]) : -1;
    const c4 = i + 3 < clean.length ? B64_CHARS.indexOf(clean[i + 3]) : -1;
    if (c1 < 0 || c2 < 0) break;
    out.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) out.push(((c2 & 15) << 4) | (c3 >> 2));
    if (c4 >= 0) out.push(((c3 & 3) << 6) | c4);
  }
  return out;
}

export function bytesToBase64(bytes: number[]): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b3 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const has2 = i + 1 < bytes.length;
    const has3 = i + 2 < bytes.length;
    out += B64_CHARS[b1 >> 2];
    out += B64_CHARS[((b1 & 3) << 4) | (b2 >> 4)];
    out += has2 ? B64_CHARS[((b2 & 15) << 2) | (b3 >> 6)] : "=";
    out += has3 ? B64_CHARS[b3 & 63] : "=";
  }
  return out;
}

export function decodeBase64String(b64: string): string {
  const bytes = base64ToBytes(b64);
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i++];
    if (b < 0x80) {
      out += String.fromCharCode(b);
    } else if ((b & 0xe0) === 0xc0 && i < bytes.length) {
      out += String.fromCharCode(((b & 0x1f) << 6) | (bytes[i++] & 0x3f));
    } else if ((b & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      out += String.fromCharCode(((b & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f));
    } else if ((b & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const cp =
        ((b & 0x07) << 18) |
        ((bytes[i++] & 0x3f) << 12) |
        ((bytes[i++] & 0x3f) << 6) |
        (bytes[i++] & 0x3f);
      const offset = cp - 0x10000;
      out += String.fromCharCode(0xd800 + (offset >> 10), 0xdc00 + (offset & 0x3ff));
    }
  }
  return out;
}

// Pure-JS MD5 implementation
function md5Raw(bytes: number[]): number[] {
  const len = bytes.length;
  const padded = bytes.slice();
  padded.push(0x80);
  while (padded.length % 64 !== 56) {
    padded.push(0);
  }
  const bitLen = len * 8;
  const lowBits = bitLen >>> 0;
  const highBits = Math.floor(bitLen / 0x100000000) >>> 0;
  for (let i = 0; i < 4; i++) {
    padded.push((lowBits >>> (i * 8)) & 0xff);
  }
  for (let i = 0; i < 4; i++) {
    padded.push((highBits >>> (i * 8)) & 0xff);
  }

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const K: number[] = [];
  for (let i = 0; i < 64; i++) {
    K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
  }

  for (let offset = 0; offset < padded.length; offset += 64) {
    const M: number[] = [];
    for (let j = 0; j < 16; j++) {
      const idx = offset + j * 4;
      M[j] =
        (padded[idx] |
          (padded[idx + 1] << 8) |
          (padded[idx + 2] << 16) |
          (padded[idx + 3] << 24)) >>>
        0;
    }

    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;

    for (let i = 0; i < 64; i++) {
      let F = 0;
      let g = 0;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      const shift = s[i];
      B = (B + ((F << shift) | (F >>> (32 - shift)))) >>> 0;
    }

    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out: number[] = [];
  for (const word of [a0, b0, c0, d0]) {
    out.push(word & 0xff, (word >>> 8) & 0xff, (word >>> 16) & 0xff, (word >>> 24) & 0xff);
  }
  return out;
}

export function md5Hex(input: string): string {
  const digest = md5Raw(utf8ToBytes(input));
  return digest.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function hmacMd5Base64(keyBytes: number[], message: string): string {
  let k = keyBytes.slice();
  if (k.length > 64) k = md5Raw(k);
  while (k.length < 64) k.push(0);

  const oKeyPad = k.map((b) => b ^ 0x5c);
  const iKeyPad = k.map((b) => b ^ 0x36);

  const inner = md5Raw(iKeyPad.concat(utf8ToBytes(message)));
  const outer = md5Raw(oKeyPad.concat(inner));
  return bytesToBase64(outer);
}

function buildSortedQuery(queryStr: string): string {
  if (!queryStr) return "";
  const pairs = queryStr
    .split("&")
    .filter(Boolean)
    .map((part) => {
      const eq = part.indexOf("=");
      if (eq === -1) return [decodeURIComponent(part), ""];
      return [decodeURIComponent(part.slice(0, eq)), decodeURIComponent(part.slice(eq + 1))];
    });
  pairs.sort((a, b) => a[0].localeCompare(b[0]));
  return pairs.map(([k, v]) => `${k}=${v}`).join("&");
}

export function buildSignedHeaders(
  method: string,
  pathAndQuery: string,
  bodyStr?: string,
  token?: string,
  region: string = "US"
): Record<string, string> {
  const qIdx = pathAndQuery.indexOf("?");
  const pathname = qIdx === -1 ? pathAndQuery : pathAndQuery.slice(0, qIdx);
  const rawQuery = qIdx === -1 ? "" : pathAndQuery.slice(qIdx + 1);
  const sortedQuery = buildSortedQuery(rawQuery);
  const canonicalPath = sortedQuery ? `${pathname}?${sortedQuery}` : pathname;

  const ts = String(Date.now());
  const accept = "application/json";
  const contentType = "application/json;charset=UTF-8";
  const hasBody = Boolean(bodyStr && bodyStr.length > 0);
  const bodyBytes = hasBody ? utf8ToBytes(bodyStr!) : [];
  const bodyLen = hasBody ? String(bodyBytes.length) : "";
  const bodyMd5 = hasBody
    ? md5Raw(bodyBytes.slice(0, 102400))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
    : "";
  const canonical = `${method.toUpperCase()}\n${accept}\n${hasBody ? contentType : ""}\n${bodyLen}\n${ts}\n${bodyMd5}\n${canonicalPath}`;

  const secretKey = base64ToBytes(GATEWAY_SECRET_B64);
  const sig = hmacMd5Base64(secretKey, canonical);
  const revTs = ts.split("").reverse().join("");

  const headers: Record<string, string> = {
    "x-tr-signature": `${ts}|2|${sig}`,
    "X-Client-Token": `${ts},${md5Hex(revTs)}`,
    "User-Agent": "MovieBox/4.0.03.0930.03 (Android 14; Pixel 8)",
    "X-M-Version": "4.0.03.0930.03",
    Accept: accept,
    "X-Client-Info": JSON.stringify({
      package_name: "com.community.oneroom",
      version_name: "4.0.03.0930.03",
      version_code: 50020132,
      os: "android",
      os_version: "14",
      device_id: "0123456789abcdef0123456789abcdef",
      brand: "Redmi",
      model: "2201117TG",
      system_language: "en",
      net: "NETWORK_WIFI",
      region,
      timezone: region === "IN" ? "Asia/Kolkata" : "America/New_York",
      "X-Play-Mode": "2",
    }),
    "X-Client-Status": "0",
    "X-Play-Mode": "2",
  };

  if (hasBody) {
    headers["Content-Type"] = contentType;
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

export async function getGuestToken(
  providerContext: ProviderContext,
  forceRefresh = false,
  signal?: AbortSignal
): Promise<string> {
  const { axios, kvStore } = providerContext;
  if (!forceRefresh) {
    const cached = await kvStore.get<string>(TOKEN_KV_KEY);
    const cachedTs = await kvStore.get<number>(TOKEN_TS_KV_KEY);
    if (cached && cachedTs && Date.now() - cachedTs < TOKEN_TTL_MS) {
      return cached;
    }
  }

  for (const host of MOBILE_HOSTS) {
    try {
      const hostDomain = host.replace(/^https?:\/\//, "");
      const path = `/wefeed-mobile-bff/tab-operating?host=${hostDomain}&page=1&pageSize=5&tabId=1`;
      const headers = buildSignedHeaders("GET", path);
      const res = await axios.get(`${host}${path}`, { headers, signal, timeout: 10000 });
      const xUser = res.headers?.["x-user"] || res.headers?.["X-User"];
      if (xUser) {
        const parsed = typeof xUser === "string" ? JSON.parse(xUser) : xUser;
        if (parsed?.token) {
          await kvStore.set(TOKEN_KV_KEY, parsed.token);
          await kvStore.set(TOKEN_TS_KV_KEY, Date.now());
          return parsed.token;
        }
      }
    } catch {
      // try next host
    }
  }
  return "";
}

export async function mobileRequest<T = any>(
  providerContext: ProviderContext,
  method: "GET" | "POST",
  pathAndQuery: string,
  body?: unknown,
  signal?: AbortSignal
): Promise<T> {
  const { axios, kvStore } = providerContext;
  const region = (await kvStore.get<string>("region")) || "US";
  let token = await getGuestToken(providerContext, false, signal);

  const hasBody = method === "POST" && body !== undefined;
  const bodyStr = hasBody ? JSON.stringify(body) : undefined;

  for (const host of MOBILE_HOSTS) {
    try {
      const headers = buildSignedHeaders(method, pathAndQuery, bodyStr, token, region);
      const url = `${host}${pathAndQuery}`;
      const res =
        method === "POST"
          ? await axios.post(url, bodyStr, { headers, signal, timeout: 12000 })
          : await axios.get(url, { headers, signal, timeout: 12000 });

      if (res.data?.code === 441 || res.status === 401) {
        token = await getGuestToken(providerContext, true, signal);
        const retryHeaders = buildSignedHeaders(method, pathAndQuery, bodyStr, token, region);
        const retryRes =
          method === "POST"
            ? await axios.post(url, bodyStr, { headers: retryHeaders, signal, timeout: 12000 })
            : await axios.get(url, { headers: retryHeaders, signal, timeout: 12000 });
        return retryRes.data;
      }
      return res.data;
    } catch (err: any) {
      if (err?.response?.status === 401 || err?.response?.data?.code === 441) {
        token = await getGuestToken(providerContext, true, signal);
        try {
          const retryHeaders = buildSignedHeaders(method, pathAndQuery, bodyStr, token, region);
          const url = `${host}${pathAndQuery}`;
          const retryRes =
            method === "POST"
              ? await axios.post(url, bodyStr, { headers: retryHeaders, signal, timeout: 12000 })
              : await axios.get(url, { headers: retryHeaders, signal, timeout: 12000 });
          return retryRes.data;
        } catch {
          // try next host
        }
      }
    }
  }
  throw new Error(`MovieBox mobileRequest failed for ${pathAndQuery}`);
}
