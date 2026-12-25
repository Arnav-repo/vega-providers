import { ProviderContext } from "../types";

export const BASE_URL = "https://manoda.co";
const API_KEY = "picashow-api-secret-key";
const BUILD_VER = "2611111";

// Pure-JS SHA-256 + HMAC-SHA256 (sandbox-safe)
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function utf8Bytes(str: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(str);
  const arr: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c < 0x80) arr.push(c);
    else if (c < 0x800) arr.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else arr.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  return new Uint8Array(arr);
}

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256(data: Uint8Array): Uint8Array {
  const len = data.length;
  const bitLen = len * 8;
  const padLen = Math.ceil((len + 9) / 64) * 64;
  const buf = new Uint8Array(padLen);
  buf.set(data);
  buf[len] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(padLen - 4, bitLen >>> 0, false);
  dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000) >>> 0, false);

  let h0 = 0x6a09e667,
    h1 = 0xbb67ae85,
    h2 = 0x3c6ef372,
    h3 = 0xa54ff53a,
    h4 = 0x510e527f,
    h5 = 0x9b05688c,
    h6 = 0x1f83d9ab,
    h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0,
      b = h1,
      c = h2,
      d = h3,
      e = h4,
      f = h5,
      g = h6,
      h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const odv = new DataView(out.buffer);
  [h0, h1, h2, h3, h4, h5, h6, h7].forEach((v, i) =>
    odv.setUint32(i * 4, v, false)
  );
  return out;
}

function hmacSha256Hex(keyStr: string, msgStr: string): string {
  let key = utf8Bytes(keyStr);
  if (key.length > 64) key = sha256(key);
  const ipad = new Uint8Array(64);
  const opad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    const kb = i < key.length ? key[i] : 0;
    ipad[i] = kb ^ 0x36;
    opad[i] = kb ^ 0x5c;
  }
  const msg = utf8Bytes(msgStr);
  const inner = new Uint8Array(64 + msg.length);
  inner.set(ipad, 0);
  inner.set(msg, 64);
  const innerHash = sha256(inner);

  const outer = new Uint8Array(64 + 32);
  outer.set(opad, 0);
  outer.set(innerHash, 64);
  const digest = sha256(outer);

  let hex = "";
  for (let i = 0; i < digest.length; i++) {
    hex += digest[i].toString(16).padStart(2, "0");
  }
  return hex;
}

const UUID_CONST = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
const GAID_CONST = "12345678-90ab-4cde-8f01-23456789abcd";

export function buildV1Headers(
  method: string,
  path: string
): Record<string, string> {
  const ts = String(Math.floor(Date.now() / 1000));
  const canonical = `${method.toUpperCase()}\n${path}\n${ts}\n`;
  const sig = hmacSha256Hex(API_KEY, canonical);
  const ua = `Pikashow/${BUILD_VER} (Android 13; sdk_gphone_x86_64; Channel/pikashow; gaid/${GAID_CONST}); Uuid/${UUID_CONST}`;
  return {
    "User-Agent": ua,
    "X-API-Key": API_KEY,
    "X-Timestamp": ts,
    "X-Signature": sig,
  };
}

let reportedInit = false;

export async function fetchSectionRaw(
  providerContext: ProviderContext,
  section: string,
  signal?: AbortSignal
): Promise<any[]> {
  const { axios } = providerContext;
  if (!reportedInit) {
    reportedInit = true;
    try {
      const rPath = "/v1/api/report";
      await axios.get(
        `${BASE_URL}${rPath}?event=init&uuid=${UUID_CONST}&gaid=${GAID_CONST}&version=${BUILD_VER}&channel=pikashow`,
        { headers: buildV1Headers("GET", rPath), signal }
      );
    } catch {
      // ignore report init error
    }
  }

  const path = "/v1/api/videos";
  const res = await axios.get(
    `${BASE_URL}${path}?type=${encodeURIComponent(section)}&channel=pikashow`,
    { headers: buildV1Headers("GET", path), signal }
  );
  const data = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
  const arr = data?.series || data?.records || [];
  return Array.isArray(arr) ? arr : [];
}

export function decodeLayerA(
  encrypted: string
): Array<{ label: string; url: string }> {
  const xorKey = [12425, 12327];
  let decoded = "";
  for (let i = 0; i < encrypted.length; i++) {
    decoded += String.fromCharCode(encrypted.charCodeAt(i) ^ xorKey[i % 2]);
  }
  const idx = decoded.indexOf("/v/");
  if (idx >= 0) {
    decoded = decoded.slice(0, idx) + "/e/" + decoded.slice(idx + 3);
  }
  const parts = decoded
    .split("$")
    .map((p) => p.trim().replace(/\n/g, ""))
    .filter(Boolean);

  const result: Array<{ label: string; url: string }> = [];
  let server1Found = false;
  let serverIdx = 2;
  for (const u of parts) {
    if (!server1Found && u.includes("pikachu.app&?sinku")) {
      result.push({ label: "Server1", url: u });
      server1Found = true;
    } else {
      result.push({ label: `Server${serverIdx}`, url: u });
      serverIdx++;
    }
  }
  return result.length > 1
    ? result.filter((r) => !r.url.includes("/watch/"))
    : result;
}

export function extractRawLinks(
  node: any,
  isTvShow: boolean
): Array<{ label: string; url: string }> {
  if (!node) return [];
  const rawLinks: Array<{ label: string; url: string }> = [];
  const seen = new Set<string>();

  if (Array.isArray(node.clientUrls)) {
    node.clientUrls.forEach((item: any, idx: number) => {
      const u = item?.url;
      const label = item?.label || `Server ${idx + 1}`;
      if (u && !seen.has(u)) {
        seen.add(u);
        rawLinks.push({ label, url: u });
      }
    });
  }

  const encU = node.encU || node.encUrl || "";
  if (encU) {
    for (const { label, url } of decodeLayerA(encU)) {
      if (url && !seen.has(url)) {
        seen.add(url);
        const uniqueLabel = rawLinks.some(
          (r) => r.label.toLowerCase() === label.toLowerCase()
        )
          ? `Server${rawLinks.length + 1}`
          : label;
        rawLinks.push({ label: uniqueLabel, url });
      }
    }
  }

  if (rawLinks.length === 0 && !isTvShow && Array.isArray(node.detail)) {
    node.detail.forEach((d: any, idx: number) => {
      const u = d?.url;
      if (u && !seen.has(u)) {
        seen.add(u);
        rawLinks.push({ label: `Server ${idx + 1}`, url: u });
      }
    });
  }

  return rawLinks;
}
