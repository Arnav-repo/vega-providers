export const BASE_URL = "https://filmyfly.ml";
export const SEARCH_API = "https://webfind.filmyflydla.space";
export const UA =
  "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

const SBOX = [
  99, 124, 119, 123, 242, 107, 111, 197, 48, 1, 103, 43, 254, 215, 171, 118,
  202, 130, 201, 125, 250, 89, 71, 240, 173, 212, 162, 175, 156, 164, 114, 192,
  183, 253, 147, 38, 54, 63, 247, 204, 52, 165, 229, 241, 113, 216, 49, 21, 4,
  199, 35, 195, 24, 150, 5, 154, 7, 18, 128, 226, 235, 39, 178, 117, 9, 131, 44,
  26, 27, 110, 90, 160, 82, 59, 214, 179, 41, 227, 47, 132, 83, 209, 0, 237, 32,
  252, 177, 91, 106, 203, 190, 57, 74, 76, 88, 207, 208, 239, 170, 251, 67, 77,
  51, 133, 69, 249, 2, 127, 80, 60, 159, 168, 81, 163, 64, 143, 146, 157, 56,
  245, 188, 182, 218, 33, 16, 255, 243, 210, 205, 12, 19, 236, 95, 151, 68, 23,
  196, 167, 126, 61, 100, 93, 25, 115, 96, 129, 79, 220, 34, 42, 144, 136, 70,
  238, 184, 20, 222, 94, 11, 219, 224, 50, 58, 10, 73, 6, 36, 92, 194, 211, 172,
  98, 145, 149, 228, 121, 231, 200, 55, 109, 141, 213, 78, 169, 108, 86, 244,
  234, 101, 122, 174, 8, 186, 120, 37, 46, 28, 166, 180, 198, 232, 221, 116, 31,
  75, 189, 139, 138, 112, 62, 181, 102, 72, 3, 246, 14, 97, 53, 87, 185, 134,
  193, 29, 158, 225, 248, 152, 17, 105, 217, 142, 148, 155, 30, 135, 233, 206,
  85, 40, 223, 140, 161, 137, 13, 191, 230, 66, 104, 65, 153, 45, 15, 176, 84,
  187, 22,
];

const INV_SBOX = new Array<number>(256);
for (let i = 0; i < 256; i++) INV_SBOX[SBOX[i]] = i;
const RCON = [0, 1, 2, 4, 8, 16, 32, 64, 128, 27, 54];

function xtime(a: number): number {
  return ((a << 1) ^ (a & 0x80 ? 0x1b : 0)) & 0xff;
}

function mul(a: number, b: number): number {
  let r = 0;
  for (let i = 0; i < 8; i++) {
    if (b & 1) r ^= a;
    a = xtime(a);
    b >>= 1;
  }
  return r;
}

export function decryptAES128CBC(
  cipherHex: string,
  keyHex: string,
  ivHex: string,
): string {
  const toBytes = (h: string) =>
    (h.match(/../g) || []).map((x) => parseInt(x, 16));
  const key = toBytes(keyHex);
  const iv = toBytes(ivHex);
  const ct = toBytes(cipherHex);

  const w = new Array<number>(176);
  for (let i = 0; i < 16; i++) w[i] = key[i];
  for (let i = 16; i < 176; i += 4) {
    let t = [w[i - 4], w[i - 3], w[i - 2], w[i - 1]];
    if (i % 16 === 0) {
      t = [SBOX[t[1]] ^ RCON[i / 16], SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]];
    }
    for (let j = 0; j < 4; j++) w[i + j] = w[i - 16 + j] ^ t[j];
  }

  let prev = iv;
  const out: number[] = [];
  for (let b = 0; b < ct.length; b += 16) {
    const block = ct.slice(b, b + 16);
    const s = block.slice();
    for (let i = 0; i < 16; i++) s[i] ^= w[160 + i];
    for (let round = 9; round >= 0; round--) {
      [s[1], s[5], s[9], s[13]] = [s[13], s[1], s[5], s[9]];
      [s[2], s[6], s[10], s[14]] = [s[10], s[14], s[2], s[6]];
      [s[3], s[7], s[11], s[15]] = [s[7], s[11], s[15], s[3]];
      for (let i = 0; i < 16; i++) s[i] = INV_SBOX[s[i]];
      for (let i = 0; i < 16; i++) s[i] ^= w[round * 16 + i];
      if (round > 0) {
        for (let c = 0; c < 4; c++) {
          const i = c * 4;
          const [s0, s1, s2, s3] = [s[i], s[i + 1], s[i + 2], s[i + 3]];
          s[i] = mul(s0, 14) ^ mul(s1, 11) ^ mul(s2, 13) ^ mul(s3, 9);
          s[i + 1] = mul(s0, 9) ^ mul(s1, 14) ^ mul(s2, 11) ^ mul(s3, 13);
          s[i + 2] = mul(s0, 13) ^ mul(s1, 9) ^ mul(s2, 14) ^ mul(s3, 11);
          s[i + 3] = mul(s0, 11) ^ mul(s1, 13) ^ mul(s2, 9) ^ mul(s3, 14);
        }
      }
    }
    for (let i = 0; i < 16; i++) out.push(s[i] ^ prev[i]);
    prev = block;
  }
  return out.map((x) => (x < 16 ? "0" : "") + x.toString(16)).join("");
}

export function resolveUrl(href: string, base: string = BASE_URL): string {
  const raw = String(href || "").trim();
  if (!raw) return "";
  try {
    return new URL(raw, base).toString().replace(/^http:\/\//i, "https://");
  } catch {
    if (/^https?:\/\//i.test(raw)) {
      return raw.replace(/^http:\/\//i, "https://");
    }
    const baseClean = String(base || BASE_URL).replace(/^http:\/\//i, "https://");
    const originMatch = baseClean.match(/^(https:\/\/[^/]+)/i);
    const origin = originMatch ? originMatch[1] : BASE_URL;
    if (raw.startsWith("//")) return `https:${raw}`;
    if (raw.startsWith("/")) return `${origin}${raw}`;
    const dir = baseClean.replace(/[?#].*$/, "").replace(/\/[^/]*$/, "/");
    return `${dir}${raw}`;
  }
}

export function decodeHtml(str: string): string {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanPosterUrl(rawUrl: string): string {
  if (!rawUrl) return "";
  let url = resolveUrl(rawUrl.trim(), BASE_URL);
  const proxyMatch = url.match(
    /webp\.iwebp\.(?:store|top)\/[^/]+\/[^/]+-(img\.iwebp\.(?:store|top)\/.+)/i,
  );
  if (proxyMatch) {
    url = "https://" + proxyMatch[1].split("?")[0];
  }
  return url;
}

export function isMediaContentType(ct: string): boolean {
  return /video\/|application\/octet-stream|application\/vnd\.apple\.mpegurl|application\/x-mpegurl/i.test(
    String(ct || ""),
  );
}

export interface AxiosLike {
  get: (url: string, config?: Record<string, any>) => Promise<any>;
}

function getHeaderValue(headers: any, name: string): string {
  if (!headers) return "";
  if (typeof headers.get === "function") {
    return String(headers.get(name) || "");
  }
  const lower = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lower) {
      const val = headers[key];
      return Array.isArray(val) ? val.join("; ") : String(val || "");
    }
  }
  return "";
}

export async function fetchWithVddos(
  url: string,
  referer?: string,
  signal?: AbortSignal,
  axiosInstance?: AxiosLike,
): Promise<{
  html: string;
  finalUrl: string;
  isDirectMedia: boolean;
  cookie: string;
}> {
  const headers: Record<string, string> = { "User-Agent": UA };
  if (referer) headers.Referer = referer;

  let currentUrl = resolveUrl(url, BASE_URL);

  for (let attempt = 0; attempt < 4; attempt++) {
    let status = 0;
    let ct = "";
    let finalUrl = currentUrl;
    let html = "";

    if (axiosInstance && typeof axiosInstance.get === "function") {
      const res = await axiosInstance.get(currentUrl, {
        headers,
        signal,
        responseType: "text",
        validateStatus: () => true,
      });
      status = Number(res?.status || 0);
      ct = getHeaderValue(res?.headers, "content-type");
      finalUrl = String(
        res?.request?.res?.responseUrl ||
          res?.request?.responseURL ||
          res?.config?.url ||
          currentUrl,
      ).replace(/^http:\/\//i, "https://");

      if (isMediaContentType(ct)) {
        return {
          html: "",
          finalUrl,
          isDirectMedia: true,
          cookie: headers.Cookie || "",
        };
      }

      if (status < 200 || status >= 300) {
        return {
          html: "",
          finalUrl,
          isDirectMedia: false,
          cookie: headers.Cookie || "",
        };
      }

      html =
        typeof res?.data === "string"
          ? res.data
          : res?.data != null
            ? String(res.data)
            : "";
    } else {
      const res = await fetch(currentUrl, {
        headers,
        signal,
        credentials: "omit",
        redirect: "follow",
      });
      ct = res.headers.get("content-type") || "";
      finalUrl = (res.url || currentUrl).replace(/^http:\/\//i, "https://");

      if (isMediaContentType(ct)) {
        return {
          html: "",
          finalUrl,
          isDirectMedia: true,
          cookie: headers.Cookie || "",
        };
      }

      if (!res.ok) {
        return {
          html: "",
          finalUrl,
          isDirectMedia: false,
          cookie: headers.Cookie || "",
        };
      }

      html = await res.text();
    }

    const aMatch = html.match(/a=toNumbers\("([0-9a-f]+)"\)/i);
    const bMatch = html.match(/b=toNumbers\("([0-9a-f]+)"\)/i);
    const cMatch = html.match(/c=toNumbers\("([0-9a-f]+)"\)/i);
    const cookieNameMatch = html.match(/document\.cookie="([^=]+)=/);
    const redirMatch = html.match(/location\.href="([^"]+)"/);

    if (aMatch && bMatch && cMatch && cookieNameMatch) {
      const cookieVal = decryptAES128CBC(cMatch[1], aMatch[1], bMatch[1]);
      headers.Cookie = `${cookieNameMatch[1]}=${cookieVal}`;
      headers.Referer = finalUrl;
      currentUrl = resolveUrl(redirMatch ? redirMatch[1] : finalUrl, finalUrl);
      continue;
    }

    return {
      html,
      finalUrl,
      isDirectMedia: false,
      cookie: headers.Cookie || "",
    };
  }

  return {
    html: "",
    finalUrl: currentUrl,
    isDirectMedia: false,
    cookie: headers.Cookie || "",
  };
}

export interface QualityItem {
  href: string;
  rawText: string;
  episode?: number;
}

export function qualitySortWeight(label: string): number {
  const s = String(label || "").toLowerCase();
  if (s.includes("360p")) return 10;
  if (s.includes("480p")) return 20;
  if (s.includes("720p")) return 30 + (s.includes("hevc") ? 0 : 1);
  if (s.includes("1080p")) return 40 + (s.includes("hevc") ? 0 : 1);
  if (s.includes("2160p") || s.includes("4k")) return 50;
  return 60;
}

export function formatQualityLabel(
  rawText: string,
  href: string,
  index: number,
): string {
  let label = decodeHtml(rawText)
    .replace(/[{}]/g, "")
    .replace(/download\s*(now|link|file|here)?/gi, "")
    .replace(/(\d{3,4}p|4k)-([a-z0-9]+)/gi, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();

  const sizeMatch = label.match(
    /[\[\(]?\s*(\d+(?:\.\d+)?\s*(?:MB|GB))\s*[\]\)]?/i,
  );
  if (sizeMatch) {
    const cleanSize = sizeMatch[1].replace(/\s+/g, "").toUpperCase();
    label = label.replace(sizeMatch[0], "").replace(/\s+/g, " ").trim();
    label = label
      ? `${label} [${cleanSize}]`
      : `Stream ${index + 1} [${cleanSize}]`;
  }

  if (!label) {
    label = /hubcloud/i.test(href)
      ? `HubCloud ${index + 1}`
      : `Stream ${index + 1}`;
  }
  return label;
}

export function getQualityGroupName(rawText: string, href: string): string {
  const clean = decodeHtml(rawText)
    .replace(/[{}]/g, "")
    .replace(/download\s*(now|link|file|here)?/gi, "")
    .replace(/[\[\(]?\s*\d+(?:\.\d+)?\s*(?:MB|GB)\s*[\]\)]?/gi, "")
    .replace(/(\d{3,4}p|4k)-([a-z0-9]+)/gi, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
  if (clean) return clean;
  return /hubcloud/i.test(href) ? "HubCloud" : "HD";
}

export function extractQualityItems(
  html: string,
  currentUrl: string,
): QualityItem[] {
  const src = String(html || "");
  const anchorRe = /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const epRegex = /\b(?:ep(?:isode)?|e)\s*[-:.]?\s*0*(\d{1,3})\b/i;

  const primary: QualityItem[] = [];
  const secondary: QualityItem[] = [];
  const seen = new Set<string>();

  let lastEnd = 0;
  let currentEpisode: number | undefined;
  let m: RegExpExecArray | null;

  while ((m = anchorRe.exec(src)) !== null) {
    const between = src
      .slice(lastEnd, m.index)
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
    lastEnd = anchorRe.lastIndex;

    const betweenEp = between.match(epRegex);
    if (betweenEp) {
      currentEpisode = parseInt(betweenEp[1], 10);
    }

    const href = m[1].replace(/&amp;/g, "&").trim();
    const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

    if (
      !href ||
      seen.has(href) ||
      href === currentUrl ||
      /fffast\.filesdl\.in|zdownload\.php|fast_auto_dl\.php|t\.me|telegram|whatsapp|instagram|facebook|youtube|twitter|login\.html|policy\.html|dmca\.html|contact\.html/i.test(
        href,
      )
    ) {
      continue;
    }

    const textEp = text.match(epRegex);
    const episode = textEp ? parseInt(textEp[1], 10) : currentEpisode;

    if (/filesdl|hubcloud/i.test(href)) {
      seen.add(href);
      primary.push({ href, rawText: text, episode });
    } else if (
      /linkmake\.in\/view\//i.test(href) ||
      /drive|gdflix|filepress/i.test(href)
    ) {
      seen.add(href);
      secondary.push({ href, rawText: text, episode });
    }
  }

  return [...primary, ...secondary];
}
