import { ProviderContext } from "../types";

const STOCK_CERT_SHA256 =
  "03d4b741632d136bc23e2de4c6adcdb7712f1980b619c183221801730bbd0410";
const BUILD_TAG_SALT = "oneroom";
const CLIENT_VERSION_NAME = "4.0.03.0930.03";
const CLIENT_VERSION_CODE = 50020132;
const SIGN_KEY_B64 = "76iRl07s0xSN9jqmEWAt79EBJZulIQIsV64FZr2O";

export const API_HOST_OPTIONS = [
  "apig.inmoviebox.com",
  "apii.inmoviebox.com",
  "api7.aoneroom.com",
  "api6.aoneroom.com",
  "api5.aoneroom.com",
  "api4.aoneroom.com",
  "api4sg.aoneroom.com",
  "api3.aoneroom.com",
];

export const HOST_POOL = [
  "https://apig.inmoviebox.com",
  "https://apii.inmoviebox.com",
  "https://api7.aoneroom.com",
  "https://api6.aoneroom.com",
  "https://api5.aoneroom.com",
  "https://api4.aoneroom.com",
  "https://api4sg.aoneroom.com",
  "https://api3.aoneroom.com",
  "https://api6sg.aoneroom.com",
  "https://api.inmoviebox.com",
];

const TV_HOST_POOL = [
  "https://tv.aoneroom.com",
  "https://api6.aoneroom.com",
  "https://api4sg.aoneroom.com",
  "https://api.inmoviebox.com",
];

const B64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/=]/g, "");
  const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  const len = padded.length;
  let pad = 0;
  if (len >= 2) {
    if (padded[len - 1] === "=") pad++;
    if (padded[len - 2] === "=") pad++;
  }
  const outLen = Math.max(0, (len * 3) / 4 - pad);
  const out = new Uint8Array(outLen);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const c1 = B64_CHARS.indexOf(padded[i]);
    const c2 = B64_CHARS.indexOf(padded[i + 1]);
    const c3 = padded[i + 2] === "=" ? 0 : B64_CHARS.indexOf(padded[i + 2]);
    const c4 = padded[i + 3] === "=" ? 0 : B64_CHARS.indexOf(padded[i + 3]);
    if (c1 < 0 || c2 < 0) break;
    const n = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;
    if (p < outLen) out[p++] = (n >> 16) & 0xff;
    if (p < outLen) out[p++] = (n >> 8) & 0xff;
    if (p < outLen) out[p++] = n & 0xff;
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out += B64_CHARS[(n >> 18) & 0x3f];
    out += B64_CHARS[(n >> 12) & 0x3f];
    out += i + 1 < bytes.length ? B64_CHARS[(n >> 6) & 0x3f] : "=";
    out += i + 2 < bytes.length ? B64_CHARS[n & 0x3f] : "=";
  }
  return out;
}

export function utf8ToBytes(str: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(str);
  }
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c < 0x80) {
      bytes.push(c);
    } else if (c < 0x800) {
      bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    } else if (c < 0xd800 || c >= 0xe000) {
      bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    } else {
      i++;
      c = 0x10000 + (((c & 0x3ff) << 10) | (str.charCodeAt(i) & 0x3ff));
      bytes.push(
        0xf0 | (c >> 18),
        0x80 | ((c >> 12) & 0x3f),
        0x80 | ((c >> 6) & 0x3f),
        0x80 | (c & 0x3f)
      );
    }
  }
  return new Uint8Array(bytes);
}

export function decodeBase64String(b64: string): string {
  const bytes = base64ToBytes(b64);
  if (typeof TextDecoder !== "undefined") {
    return new TextDecoder().decode(bytes);
  }
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

// Pure-JS MD5
const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];
const MD5_K = new Uint32Array(64);
for (let i = 0; i < 64; i++) {
  MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
}

function md5Bytes(input: Uint8Array): Uint8Array {
  const len = input.length;
  const bitLen = len * 8;
  const padLen = ((len + 8) >> 6) * 64 + 64;
  const buf = new Uint8Array(padLen);
  buf.set(input);
  buf[len] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(padLen - 8, bitLen >>> 0, true);
  dv.setUint32(padLen - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let off = 0; off < padLen; off += 64) {
    const M = new Uint32Array(16);
    for (let j = 0; j < 16; j++) {
      M[j] = dv.getUint32(off + j * 4, true);
    }
    let A = a0,
      B = b0,
      C = c0,
      D = d0;
    for (let i = 0; i < 64; i++) {
      let F = 0,
        g = 0;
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
      F = (F + A + MD5_K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      const s = MD5_S[i];
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const odv = new DataView(out.buffer);
  odv.setUint32(0, a0, true);
  odv.setUint32(4, b0, true);
  odv.setUint32(8, c0, true);
  odv.setUint32(12, d0, true);
  return out;
}

export function md5Hex(str: string): string {
  const bytes = md5Bytes(utf8ToBytes(str));
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function md5BytesHex(bytes: Uint8Array): string {
  const digest = md5Bytes(bytes);
  let hex = "";
  for (let i = 0; i < digest.length; i++) {
    hex += digest[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function hmacMd5(key: Uint8Array, data: Uint8Array): Uint8Array {
  let k = key;
  if (k.length > 64) k = md5Bytes(k);
  const ipad = new Uint8Array(64);
  const opad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    const kb = i < k.length ? k[i] : 0;
    ipad[i] = kb ^ 0x36;
    opad[i] = kb ^ 0x5c;
  }
  const inner = new Uint8Array(64 + data.length);
  inner.set(ipad, 0);
  inner.set(data, 64);
  const innerHash = md5Bytes(inner);

  const outer = new Uint8Array(64 + 16);
  outer.set(opad, 0);
  outer.set(innerHash, 64);
  return md5Bytes(outer);
}

function randomHex32(): string {
  let s = "";
  for (let i = 0; i < 32; i++) {
    s += Math.floor(Math.random() * 16).toString(16);
  }
  return s;
}

let cachedDeviceId = randomHex32();
let cachedGaid = `${randomHex32().slice(0, 8)}-${randomHex32().slice(0, 4)}-4${randomHex32().slice(0, 3)}-a${randomHex32().slice(0, 3)}-${randomHex32().slice(0, 12)}`;
let cachedMobileToken = "";
let cachedTvToken = "";
let activeHostIdx = 0;
let activeTvHostIdx = 0;

function generateXClientBuild(nowMs: number): string {
  const randPart = Math.floor(Math.random() * 1000);
  const sec = Math.floor(nowMs / 1000);
  const ms = String(nowMs % 1000).padStart(3, "0");
  const stamp = `${sec}${ms}000${randPart}`;
  const tagHash = md5Hex(`${STOCK_CERT_SHA256}${BUILD_TAG_SALT}${stamp}`);
  return `${stamp}.${tagHash}`;
}

function isTokenExpired(jwt: string): boolean {
  if (!jwt) return true;
  try {
    const parts = jwt.split(".");
    if (parts.length < 2) return true;
    const bytes = base64ToBytes(parts[1]);
    let str = "";
    for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
    const payload = JSON.parse(str);
    if (payload.exp) {
      return payload.exp * 1000 <= Date.now() + 60000;
    }
    return false;
  } catch {
    return true;
  }
}

async function bootstrapToken(
  providerContext: ProviderContext,
  isTv: boolean
): Promise<string> {
  const existing = isTv ? cachedTvToken : cachedMobileToken;
  if (existing && !isTokenExpired(existing)) return existing;

  const endpoint = isTv
    ? "/wefeed-tv-bff/user/visitor-login"
    : "/wefeed-mobile-bff/user-api/visitor-login";
  const resp = await rawMovieBoxRequest(
    providerContext,
    "POST",
    endpoint,
    {},
    { device_id: cachedDeviceId, deviceId: cachedDeviceId },
    undefined,
    true
  );
  const token = resp?.data?.token || "";
  if (token) {
    if (isTv) cachedTvToken = token;
    else cachedMobileToken = token;
  }
  return token;
}

function parsePathAndQuery(pathAndQuery: string): {
  endpoint: string;
  queryParams: Record<string, string>;
} {
  const qIdx = pathAndQuery.indexOf("?");
  if (qIdx === -1) {
    return { endpoint: pathAndQuery, queryParams: {} };
  }
  const endpoint = pathAndQuery.slice(0, qIdx);
  const rawQuery = pathAndQuery.slice(qIdx + 1);
  const queryParams: Record<string, string> = {};
  for (const part of rawQuery.split("&")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    if (eq === -1) {
      queryParams[decodeURIComponent(part)] = "";
    } else {
      queryParams[decodeURIComponent(part.slice(0, eq))] = decodeURIComponent(
        part.slice(eq + 1)
      );
    }
  }
  return { endpoint, queryParams };
}

async function rawMovieBoxRequest(
  providerContext: ProviderContext,
  method: "GET" | "POST",
  endpoint: string,
  queryParams: Record<string, string> = {},
  bodyObj?: Record<string, any>,
  signal?: AbortSignal,
  skipAuthBootstrap = false
): Promise<any> {
  const { axios, kvStore } = providerContext;
  const isTv = endpoint.startsWith("/wefeed-tv-bff/");
  let token = isTv ? cachedTvToken : cachedMobileToken;

  if (!skipAuthBootstrap && (!token || isTokenExpired(token))) {
    token = await bootstrapToken(providerContext, isTv);
  }

  let region = "IN";
  let selectedHost = "";
  try {
    if (kvStore) {
      region = (await kvStore.get<string>("region")) || "IN";
      selectedHost = (await kvStore.get<string>("apiHost")) || "";
    }
  } catch {
    // optional kvStore
  }

  const nowMs = Date.now();
  const timestamp = String(nowMs);
  const reversed = timestamp.split("").reverse().join("");
  const clientToken = `${timestamp},${md5Hex(reversed)}`;
  const clientBuild = generateXClientBuild(nowMs);

  const bodyString = method === "POST" ? JSON.stringify(bodyObj ?? {}) : "";
  let actualBodyLength = "";
  let bodyHash = "";
  if (bodyString.length > 0) {
    const bytes = utf8ToBytes(bodyString);
    actualBodyLength = String(bytes.length);
    const sub = bytes.subarray(0, Math.min(bytes.length, 102400));
    bodyHash = md5BytesHex(sub);
  }

  const accept = "application/json";
  const contentType = "application/json;charset=UTF-8";
  const userAgent = `com.community.oneroom/${CLIENT_VERSION_CODE} (Linux; U; Android 14; en_US; Pixel 8; Build/UP1A.231005.007; Cronet/135.0.7012.3)`;

  const clientInfoJson = JSON.stringify({
    package_name: "com.community.oneroom",
    version_name: CLIENT_VERSION_NAME,
    version_code: CLIENT_VERSION_CODE,
    os: "android",
    os_version: "14",
    install_ch: "ps",
    device_id: cachedDeviceId,
    install_store: "ps",
    gaid: cachedGaid,
    brand: "Google",
    model: "Pixel 8",
    system_language: "en",
    net: "NETWORK_WIFI",
    region,
    timezone: region === "US" ? "America/New_York" : "Asia/Kolkata",
    sp_code: region === "US" ? "310" : "404",
    "X-Play-Mode": "2",
    "X-Client-Build": clientBuild,
  });

  let pool = isTv ? TV_HOST_POOL : HOST_POOL;
  if (!isTv && selectedHost) {
    const normalized = selectedHost.startsWith("http")
      ? selectedHost.replace(/\/+$/, "")
      : `https://${selectedHost.replace(/\/+$/, "")}`;
    pool = [normalized, ...HOST_POOL.filter((h) => h !== normalized)];
  }

  const startIdx = !isTv && selectedHost ? 0 : isTv ? activeTvHostIdx : activeHostIdx;
  const retryCodes = new Set([403, 404, 406, 407, 429, 500, 502, 503, 504]);
  const signKeyBytes = base64ToBytes(SIGN_KEY_B64);

  for (let offset = 0; offset < pool.length; offset++) {
    const hostIdx = (startIdx + offset) % pool.length;
    const baseUrl = pool[hostIdx];
    const hostNetloc = baseUrl.replace(/^https?:\/\//, "");

    const allQuery: Record<string, string> = {
      ...queryParams,
    };
    if (!allQuery.host) {
      allQuery.host = hostNetloc;
    }

    const sortedKeys = Object.keys(allQuery).sort();
    const sortedQuery = sortedKeys
      .map((k) => `${k}=${allQuery[k]}`)
      .join("&");
    const encodedQuery = sortedKeys
      .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(allQuery[k])}`)
      .join("&");

    const canonicalPathAndQuery =
      endpoint + (sortedQuery ? `?${sortedQuery}` : "");
    const canonicalString = `${method}\n${accept}\n${contentType}\n${actualBodyLength}\n${timestamp}\n${bodyHash}\n${canonicalPathAndQuery}`;

    const sigDigest = hmacMd5(signKeyBytes, utf8ToBytes(canonicalString));
    const signatureHeader = `${timestamp}|2|${bytesToBase64(sigDigest)}`;

    const headers: Record<string, string> = {
      "User-Agent": userAgent,
      Accept: accept,
      "Accept-Language": "en-IN,hi-IN;q=0.9,en;q=0.8",
      "Content-Type": contentType,
      "X-M-Version": CLIENT_VERSION_NAME,
      "X-Sign-Version": "2.0",
      appid: "4U01pxRu278GqCZKY9",
      region,
      lang: "en",
      os: "android",
      "X-Timestamp": timestamp,
      Referer: `${baseUrl}/`,
      "X-Client-Token": clientToken,
      "X-Client-Build": clientBuild,
      "x-tr-signature": signatureHeader,
      "X-Play-Mode": "2",
      "X-Family-Mode": "0",
      "X-Idle-Data": "1",
      "X-Client-Info": clientInfoJson,
      "X-Client-Status": token ? "0" : "1",
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const url = `${baseUrl}${endpoint}${encodedQuery ? `?${encodedQuery}` : ""}`;
    try {
      const res =
        method === "POST"
          ? await axios.post(url, bodyString, { headers, signal, timeout: 12000 })
          : await axios.get(url, { headers, signal, timeout: 12000 });

      const data =
        typeof res.data === "string" ? JSON.parse(res.data) : res.data;

      if (res.status === 401 || data?.code === 401 || data?.code === 441) {
        if (!skipAuthBootstrap) {
          if (isTv) cachedTvToken = "";
          else cachedMobileToken = "";
          token = await bootstrapToken(providerContext, isTv);
          if (token) {
            headers.Authorization = `Bearer ${token}`;
            headers["X-Client-Status"] = "0";
            const retryRes =
              method === "POST"
                ? await axios.post(url, bodyString, { headers, signal, timeout: 12000 })
                : await axios.get(url, { headers, signal, timeout: 12000 });
            return typeof retryRes.data === "string"
              ? JSON.parse(retryRes.data)
              : retryRes.data;
          }
        }
      }

      if (!retryCodes.has(res.status)) {
        if (isTv) activeTvHostIdx = hostIdx;
        else if (!selectedHost) activeHostIdx = hostIdx;
        return data;
      }
    } catch {
      // try next host
    }
  }
  return null;
}

export async function mobileRequest<T = any>(
  providerContext: ProviderContext,
  method: "GET" | "POST",
  pathAndQuery: string,
  body?: Record<string, any>,
  signal?: AbortSignal
): Promise<T> {
  const { endpoint, queryParams } = parsePathAndQuery(pathAndQuery);
  return rawMovieBoxRequest(
    providerContext,
    method,
    endpoint,
    queryParams,
    body,
    signal,
    false
  );
}
