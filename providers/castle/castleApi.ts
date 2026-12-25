import { ProviderContext } from "../types";

const BASE_URLS = [
  "https://api.hwnou.com",
  "https://api.flucn.com",
  "https://api.fszcxy.com",
  "https://api.castlemov.in",
];

const CHANNEL = "IndiaA";
const CLIENT_TYPE = "1";
const LANG = "en-US";
const PACKAGE_NAME = "com.external.castle";
export const APK_SIGN_KEY = "ED0955EB04E67A1D9F3305B95454FED485261475";
const JNI_SUFFIX = [0x54, 0x21, 0x42, 0x67, 0x4a, 0x42]; // "T!BgJB"

// Pure-JS Base64 & UTF-8 helpers (sandbox-safe, no Node Buffer required)
const B64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, "");
  const len = clean.length;
  let pad = 0;
  if (len >= 2) {
    if (clean[len - 1] === "=") pad++;
    if (clean[len - 2] === "=") pad++;
  }
  const outLen = (len * 3) / 4 - pad;
  const out = new Uint8Array(outLen);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const c1 = B64_CHARS.indexOf(clean[i]);
    const c2 = B64_CHARS.indexOf(clean[i + 1]);
    const c3 = clean[i + 2] === "=" ? 0 : B64_CHARS.indexOf(clean[i + 2]);
    const c4 = clean[i + 3] === "=" ? 0 : B64_CHARS.indexOf(clean[i + 3]);
    const n = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;
    if (p < outLen) out[p++] = (n >> 16) & 0xff;
    if (p < outLen) out[p++] = (n >> 8) & 0xff;
    if (p < outLen) out[p++] = n & 0xff;
  }
  return out;
}

function bytesToUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== "undefined") {
    return new TextDecoder("utf-8").decode(bytes);
  }
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const c = bytes[i++];
    if (c < 0x80) {
      out += String.fromCharCode(c);
    } else if (c >= 0xc0 && c < 0xe0) {
      const c2 = bytes[i++];
      out += String.fromCharCode(((c & 0x1f) << 6) | (c2 & 0x3f));
    } else if (c >= 0xe0 && c < 0xf0) {
      const c2 = bytes[i++];
      const c3 = bytes[i++];
      out += String.fromCharCode(
        ((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f)
      );
    } else {
      const c2 = bytes[i++];
      const c3 = bytes[i++];
      const c4 = bytes[i++];
      const cp =
        (((c & 0x07) << 18) |
          ((c2 & 0x3f) << 12) |
          ((c3 & 0x3f) << 6) |
          (c4 & 0x3f)) -
        0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

// Pure-JS AES-128-CBC Decryptor
const SBOX = new Uint8Array([
  0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
  0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
  0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
  0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
  0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
  0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
  0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
  0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
  0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
  0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
  0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
  0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
  0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
  0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
  0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
  0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16,
]);

const INV_SBOX = new Uint8Array(256);
for (let i = 0; i < 256; i++) INV_SBOX[SBOX[i]] = i;

const RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

function xtime(a: number): number {
  return ((a << 1) ^ (((a >> 7) & 1) * 0x1b)) & 0xff;
}

function mul(a: number, b: number): number {
  let p = 0;
  for (let i = 0; i < 8; i++) {
    if (b & 1) p ^= a;
    a = xtime(a);
    b >>= 1;
  }
  return p;
}

function keyExpansion128(key: Uint8Array): Uint8Array {
  const w = new Uint8Array(176);
  w.set(key.subarray(0, 16), 0);
  for (let i = 4; i < 44; i++) {
    let t0 = w[(i - 1) * 4];
    let t1 = w[(i - 1) * 4 + 1];
    let t2 = w[(i - 1) * 4 + 2];
    let t3 = w[(i - 1) * 4 + 3];
    if (i % 4 === 0) {
      const tmp = t0;
      t0 = SBOX[t1] ^ RCON[i / 4 - 1];
      t1 = SBOX[t2];
      t2 = SBOX[t3];
      t3 = SBOX[tmp];
    }
    w[i * 4] = w[(i - 4) * 4] ^ t0;
    w[i * 4 + 1] = w[(i - 4) * 4 + 1] ^ t1;
    w[i * 4 + 2] = w[(i - 4) * 4 + 2] ^ t2;
    w[i * 4 + 3] = w[(i - 4) * 4 + 3] ^ t3;
  }
  return w;
}

function decryptBlock128(block: Uint8Array, rk: Uint8Array): Uint8Array {
  const s = new Uint8Array(block);
  const addRoundKey = (round: number) => {
    const off = round * 16;
    for (let i = 0; i < 16; i++) s[i] ^= rk[off + i];
  };
  const invShiftRows = () => {
    let t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
    t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;
  };
  const invSubBytes = () => {
    for (let i = 0; i < 16; i++) s[i] = INV_SBOX[s[i]];
  };
  const invMixColumns = () => {
    for (let c = 0; c < 4; c++) {
      const i = c * 4;
      const a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
      s[i] = mul(a0, 14) ^ mul(a1, 11) ^ mul(a2, 13) ^ mul(a3, 9);
      s[i + 1] = mul(a0, 9) ^ mul(a1, 14) ^ mul(a2, 11) ^ mul(a3, 13);
      s[i + 2] = mul(a0, 13) ^ mul(a1, 9) ^ mul(a2, 14) ^ mul(a3, 11);
      s[i + 3] = mul(a0, 11) ^ mul(a1, 13) ^ mul(a2, 9) ^ mul(a3, 14);
    }
  };

  addRoundKey(10);
  for (let round = 9; round >= 1; round--) {
    invShiftRows();
    invSubBytes();
    addRoundKey(round);
    invMixColumns();
  }
  invShiftRows();
  invSubBytes();
  addRoundKey(0);
  return s;
}

function aes128CbcDecrypt(ciphertext: Uint8Array, key: Uint8Array, iv: Uint8Array): Uint8Array {
  const rk = keyExpansion128(key);
  const out = new Uint8Array(ciphertext.length);
  let prev = iv;
  for (let i = 0; i < ciphertext.length; i += 16) {
    const block = ciphertext.subarray(i, i + 16);
    const dec = decryptBlock128(block, rk);
    for (let j = 0; j < 16; j++) {
      out[i + j] = dec[j] ^ prev[j];
    }
    prev = block;
  }
  const pad = out[out.length - 1];
  if (pad > 0 && pad <= 16) {
    return out.subarray(0, out.length - pad);
  }
  return out;
}

let cachedBaseUrl: string | null = null;
let cachedAesKey: Uint8Array | null = null;

export async function ensureCastleSession(
  providerContext: ProviderContext
): Promise<{ baseUrl: string; aesKey: Uint8Array }> {
  if (cachedBaseUrl && cachedAesKey) {
    return { baseUrl: cachedBaseUrl, aesKey: cachedAesKey };
  }
  const { axios } = providerContext;
  for (const host of BASE_URLS) {
    try {
      const res = await axios.get(
        `${host}/v0.1/system/getSecurityKey/1?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&lang=${LANG}`,
        { headers: { "User-Agent": "okhttp/4.9.0" } }
      );
      const data = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
      if (data?.code === 200 && data?.data) {
        const rawKey = base64ToBytes(data.data);
        const derived = new Uint8Array(16);
        const combined = new Uint8Array(rawKey.length + JNI_SUFFIX.length);
        combined.set(rawKey, 0);
        combined.set(JNI_SUFFIX, rawKey.length);
        derived.set(combined.subarray(0, Math.min(16, combined.length)), 0);
        cachedBaseUrl = host;
        cachedAesKey = derived;
        return { baseUrl: host, aesKey: derived };
      }
    } catch {
      // try next host
    }
  }
  throw new Error("Unable to initialize Castle security key");
}

function decryptPayload(raw: any, aesKey: Uint8Array): any {
  if (raw && typeof raw === "object") return raw;
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    return JSON.parse(trimmed);
  }
  const ct = base64ToBytes(trimmed);
  const pt = aes128CbcDecrypt(ct, aesKey, aesKey);
  return JSON.parse(bytesToUtf8(pt));
}

function buildQueryUrl(
  baseUrl: string,
  endpoint: string,
  params: Record<string, string>
): string {
  const allParams: Record<string, string> = {
    ...params,
    channel: CHANNEL,
    clientType: CLIENT_TYPE,
    lang: LANG,
    packageName: PACKAGE_NAME,
  };
  const qs = Object.entries(allParams)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
  return `${baseUrl}/${endpoint}?${qs}`;
}

export async function castleGet(
  providerContext: ProviderContext,
  endpoint: string,
  params: Record<string, string> = {},
  signal?: AbortSignal
): Promise<any> {
  const { axios } = providerContext;
  const { baseUrl, aesKey } = await ensureCastleSession(providerContext);
  const url = buildQueryUrl(baseUrl, endpoint, params);
  const res = await axios.get(url, {
    headers: { "User-Agent": "okhttp/4.9.0" },
    responseType: "text",
    signal,
  });
  return decryptPayload(res.data, aesKey);
}

export async function castlePost(
  providerContext: ProviderContext,
  endpoint: string,
  body: Record<string, any>,
  params: Record<string, string> = {},
  signal?: AbortSignal
): Promise<any> {
  const { axios } = providerContext;
  const { baseUrl, aesKey } = await ensureCastleSession(providerContext);
  const url = buildQueryUrl(baseUrl, endpoint, params);
  const res = await axios.post(url, body, {
    headers: {
      "User-Agent": "okhttp/4.9.0",
      "Content-Type": "application/json; charset=utf-8",
    },
    responseType: "text",
    signal,
  });
  return decryptPayload(res.data, aesKey);
}
