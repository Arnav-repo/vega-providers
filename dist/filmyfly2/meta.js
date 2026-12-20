const DOMAINS_URL =
  "https://raw.githubusercontent.com/alokpriyanka9947-lgtm/vega-providers/main/domains.json";
const DEFAULT_BASE = "https://filmyfly.ml";

let activeBase = DEFAULT_BASE;
let lastDomainCheck = 0;

const UA =
  "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

const SBOX = [
  99,124,119,123,242,107,111,197,48,1,103,43,254,215,171,118,202,130,201,125,250,89,71,240,173,212,162,175,156,164,114,192,
  183,253,147,38,54,63,247,204,52,165,229,241,113,216,49,21,4,199,35,195,24,150,5,154,7,18,128,226,235,39,178,117,
  9,131,44,26,27,110,90,160,82,59,214,179,41,227,47,132,83,209,0,237,32,252,177,91,106,203,190,57,74,76,88,207,
  208,239,170,251,67,77,51,133,69,249,2,127,80,60,159,168,81,163,64,143,146,157,56,245,188,182,218,33,16,255,243,210,
  205,12,19,236,95,151,68,23,196,167,126,61,100,93,25,115,96,129,79,220,34,42,144,136,70,238,184,20,222,94,11,219,
  224,50,58,10,73,6,36,92,194,211,172,98,145,149,228,121,231,200,55,109,141,213,78,169,108,86,244,234,101,122,174,8,
  186,120,37,46,28,166,180,198,232,221,116,31,75,189,139,138,112,62,181,102,72,3,246,14,97,53,87,185,134,193,29,158,
  225,248,152,17,105,217,142,148,155,30,135,233,206,85,40,223,140,161,137,13,191,230,66,104,65,153,45,15,176,84,187,22
];
const INV_SBOX = new Array(256);
for (let i = 0; i < 256; i++) INV_SBOX[SBOX[i]] = i;
const RCON = [0,1,2,4,8,16,32,64,128,27,54];

function xtime(a) { return ((a << 1) ^ ((a & 0x80) ? 0x1b : 0)) & 0xff; }
function mul(a, b) {
  let r = 0;
  for (let i = 0; i < 8; i++) {
    if (b & 1) r ^= a;
    a = xtime(a);
    b >>= 1;
  }
  return r;
}

function decryptAES128CBC(cipherHex, keyHex, ivHex) {
  const toBytes = (h) => h.match(/../g).map((x) => parseInt(x, 16));
  const key = toBytes(keyHex);
  const iv = toBytes(ivHex);
  const ct = toBytes(cipherHex);

  const w = new Array(176);
  for (let i = 0; i < 16; i++) w[i] = key[i];
  for (let i = 16; i < 176; i += 4) {
    let t = [w[i - 4], w[i - 3], w[i - 2], w[i - 1]];
    if (i % 16 === 0) {
      t = [SBOX[t[1]] ^ RCON[i / 16], SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]];
    }
    for (let j = 0; j < 4; j++) w[i + j] = w[i - 16 + j] ^ t[j];
  }

  let prev = iv;
  const out = [];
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

async function resolveDynamicBase(parentSignal) {
  if (Date.now() - lastDomainCheck < 120000) return activeBase;

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => { try { controller.abort(); } catch (e) {} }, 1500) : null;

  try {
    const bust = Math.floor(Date.now() / 60000);
    const res = await fetch(`${DOMAINS_URL}?t=${bust}`, {
      signal: controller ? controller.signal : parentSignal,
      credentials: "omit",
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.filmyfly) {
        const clean = String(data.filmyfly)
          .trim()
          .replace(/^http:\/\//i, "https://")
          .replace(/\/+$/, "");
        if (/^https:\/\//i.test(clean)) {
          activeBase = clean;
          lastDomainCheck = Date.now();
        }
      }
    }
  } catch (e) {
  } finally {
    if (timer) clearTimeout(timer);
  }
  return activeBase;
}

function resolveUrl(href, base) {
  try {
    return new URL(href, base || activeBase).toString().replace(/^http:\/\//i, "https://");
  } catch (e) {
    return String(href || "").replace(/^http:\/\//i, "https://");
  }
}

function normalizeFilmyFlyUrl(rawUrl, currentBase) {
  const full = resolveUrl(rawUrl, currentBase);
  try {
    const u = new URL(full);
    if (/filmyfly\.[a-z]+/i.test(u.hostname)) {
      return `${currentBase}${u.pathname}${u.search}`;
    }
  } catch (e) {}
  return full;
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return code < 0x10000 ? String.fromCharCode(code) : "";
    })
    .replace(/&#(\d+);/g, (_, num) => {
      const code = parseInt(num, 10);
      return code < 0x10000 ? String.fromCharCode(code) : "";
    })
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanPosterUrl(rawUrl, base) {
  if (!rawUrl) return "";
  let url = resolveUrl(rawUrl.trim(), base || activeBase);
  const proxyMatch = url.match(/webp\.iwebp\.store\/[^/]+\/[^/]+-(img\.iwebp\.store\/.+)/i);
  if (proxyMatch) {
    url = "https://" + proxyMatch[1].split("?")[0];
  }
  return url;
}

function isBannerTitle(t) {
  return /filmyfly\s*official|go\s*to\s*homepage|join\s*telegram|how\s*to\s*download|^home$|^filmyfly$/i.test(
    String(t || "").trim()
  );
}

function cleanMovieNameOnly(raw) {
  let s = decodeHtml(String(raw || "").replace(/<[^>]+>/g, " "));
  if (!s) return "";

  const yearBracket = s.match(/\s*[\(\[\{]\s*(?:19|20)\d{2}(?:\s*[-–]\s*(?:19|20)?\d{2})?\s*[\)\]\}]?/);
  if (yearBracket && yearBracket.index >= 2) {
    s = s.slice(0, yearBracket.index);
  }

  s = s.replace(/\s*\{[^}]*\}.*$/g, "");
  s = s.replace(/\s*\[[^\]]*\].*$/g, "");
  s = s.replace(
    /\s*\([^)]*(?:hindi|english|tamil|telugu|malayalam|kannada|punjabi|marathi|bhojpuri|bengali|gujarati|korean|japanese|chinese|dual|multi|audio|dubbed|uncut|org|esub|hc|hd|480p|720p|1080p|4k|season|ep)[^)]*\).*$/i,
    ""
  );

  const cutRe =
    /\s+(?:bollywood|hollywood|tollywood|kollywood|south\s+hindi|south\s+indian|hindi\s+dubbed|hindi\s+movie|full\s+movie|dual\s+audio|multi\s+audio|uncut|web\s*series|hdrip|web-?dl|webrip|bluray|brrip|hdtc|hdts|camrip|predvd|esub|hc-esub|480p|720p|1080p|2160p|4k|hevc|x264|x265|download|free\s+download|filmyfly(?:\.[a-z]+)?)\b.*$/i;
  const cutMatch = s.match(cutRe);
  if (cutMatch && cutMatch.index >= 2) {
    s = s.slice(0, cutMatch.index);
  }

  const plainYear = s.match(/\s+(?:19|20)\d{2}\b.*$/);
  if (plainYear && plainYear.index >= 2) {
    s = s.slice(0, plainYear.index);
  }

  s = s
    .replace(/\s+\b(?:hd|hq|movie|movies|hindi|dubbed|official|full)\b$/gi, "")
    .replace(/\s*[-|:/]+\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  return s || decodeHtml(String(raw || "").replace(/<[^>]+>/g, " "));
}

function toPremiumBold(str) {
  let out = "";
  for (const ch of String(str || "")) {
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      out += String.fromCodePoint(0x1d5d4 + (code - 65));
    } else if (code >= 97 && code <= 122) {
      out += String.fromCodePoint(0x1d5ee + (code - 97));
    } else if (code >= 48 && code <= 57) {
      out += String.fromCodePoint(0x1d7ec + (code - 48));
    } else {
      out += ch;
    }
  }
  return out;
}

function extractRawMovieTitle(html) {
  const candidates = [];
  const push = (val) => {
    const cleaned = decodeHtml(String(val || "").replace(/<[^>]+>/g, " "))
      .replace(/\s*[-|:]+\s*filmyfly(?:\.[a-z]+)?.*$/i, "")
      .trim();
    if (cleaned && cleaned.length >= 2 && !isBannerTitle(cleaned)) {
      candidates.push(cleaned);
    }
  };

  const nameField = html.match(/<(?:strong|b)>\s*(?:Movie\s*)?Name\s*:?\s*<\/(?:strong|b)>\s*(?:<span[^>]*>)?([\s\S]*?)(?:<\/span>|<br|<\/div|<\/p)/i);
  if (nameField) push(nameField[1]);

  const classTitle = html.match(/class="[^"]*(?:movie-title|fname|f-name|post-title|entry-title)[^"]*"[^>]*>([\s\S]*?)<\/(?:div|h1|h2|h3|span|p)/i);
  if (classTitle) push(classTitle[1]);

  const ogTitle =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
  if (ogTitle) push(ogTitle[1]);

  const pageTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (pageTitle) push(pageTitle[1]);

  for (const m of String(html || "").matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)) {
    push(m[1]);
  }

  return candidates[0] || "";
}

async function fetchWithVddos(url, referer, signal, updateBase) {
  const headers = { "User-Agent": UA };
  if (referer) headers.Referer = referer;

  let currentUrl = resolveUrl(url, activeBase);

  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(currentUrl, {
      headers,
      signal,
      credentials: "omit",
      redirect: "follow",
    });
    const finalUrl = (res.url || currentUrl).replace(/^http:\/\//i, "https://");
    const html = await res.text();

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

    const metaRedir = html.match(/<meta[^>]+http-equiv=["']refresh["'][^>]+content=["'][^"']*url=([^"';\s>]+)/i);
    if (metaRedir && metaRedir[1]) {
      const nextUrl = resolveUrl(metaRedir[1].replace(/&amp;/g, "&"), finalUrl);
      if (nextUrl && nextUrl !== finalUrl) {
        headers.Referer = finalUrl;
        currentUrl = nextUrl;
        continue;
      }
    }

    if (updateBase) {
      try {
        const origin = new URL(finalUrl).origin.replace(/^http:\/\//i, "https://");
        if (/filmyfly/i.test(origin)) activeBase = origin;
      } catch (e) {}
    }

    return { html, finalUrl };
  }

  return { html: "", finalUrl: currentUrl };
}

function isPrimaryFileHost(href) {
  return /filesdl|hubcloud|gdflix|filepress|vcloud|hubdrive|gdtot|pixeldrain|gofile|buzzheavier|fastdl|r2\.|workers\.dev|hubcdn|gpdl|filebee|droplink|\.(?:mp4|mkv|m3u8)(\?|$)/i.test(
    String(href || "")
  );
}

function isIntermediatePage(href) {
  return /linkmake\.in\/view\/|filmyflydla|webfind|nexdrive|\/view\/|\/links?\//i.test(String(href || ""));
}

function isCombinedWrapperText(text) {
  const resMatches = String(text || "").match(/\b(?:360p|480p|720p|1080p|2160p|4k)\b/gi) || [];
  const uniqueRes = new Set(resMatches.map((r) => r.toLowerCase()));
  return uniqueRes.size >= 2;
}

function isIgnoredHref(href, currentUrl) {
  return (
    !href ||
    href === currentUrl ||
    /^javascript:|^mailto:|^tel:|#$/i.test(href) ||
    /fffast\.filesdl\.in|zdownload\.php|t\.me|telegram|whatsapp|instagram|facebook|youtube|twitter|login\.html|policy\.html|dmca\.html|contact\.html|how-to|\/page-cat\/|\/site-\d+\.html/i.test(href) ||
    /\.(?:css|js|png|jpe?g|gif|webp|svg|ico)(\?|$)/i.test(href)
  );
}

function parseSizeMB(text) {
  const m = String(text || "").match(/(\d+(?:\.\d+)?)\s*(MB|GB)/i);
  if (!m) return 999999;
  const val = parseFloat(m[1]);
  return m[2].toUpperCase() === "GB" ? val * 1024 : val;
}

function qualitySortWeight(label) {
  const s = String(label || "").toLowerCase();
  if (s.includes("360p")) return 10;
  if (s.includes("480p")) return 20;
  if (s.includes("720p")) {
    if (s.includes("hevc") || s.includes("x265")) return 30;
    if (s.includes("x264")) return 31;
    return 32;
  }
  if (s.includes("1080p")) {
    if (s.includes("hevc") || s.includes("x265")) return 40;
    if (s.includes("x264")) return 41;
    if (s.includes("multi") || s.includes("web-dl") || s.includes("bluray")) return 42;
    return 43;
  }
  if (s.includes("2160p") || s.includes("4k")) return 50;
  return 60;
}

function getHostBadge(href) {
  const u = String(href || "").toLowerCase();
  if (u.includes("hubcloud")) return "HubCloud";
  if (u.includes("filesdl")) return "FilesDL";
  if (u.includes("gdflix")) return "GDFlix";
  if (u.includes("filepress")) return "FilePress";
  if (u.includes("vcloud")) return "VCloud";
  if (u.includes("pixeldrain")) return "Pixeldrain";
  return "";
}

function formatQualityLabel(rawText, href, index) {
  const cleaned = decodeHtml(rawText)
    .replace(/[{}]/g, " ")
    .replace(/\b(download\s*(?:now|link|file|here|movie)?|click\s*here|watch\s*online|fast\s*server|direct\s*link|filmyfly(?:\.[a-z]+)?)\b/gi, " ")
    .replace(/(\d{3,4}p|4k)-([a-z0-9]+)/gi, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();

  const sizeMatch = cleaned.match(/[\[\(]?\s*(\d+(?:\.\d+)?\s*(?:MB|GB))\s*[\]\)]?/i);
  const cleanSize = sizeMatch ? sizeMatch[1].replace(/\s+/g, "").toUpperCase() : "";
  const noSize = sizeMatch ? cleaned.replace(sizeMatch[0], " ").replace(/\s+/g, " ").trim() : cleaned;

  const resMatch = noSize.match(/\b(2160p|4k|1080p|720p|480p|360p)\b/i);
  let res = resMatch ? resMatch[1].toLowerCase() : "";
  if (res === "2160p" || res === "4k") res = "4K";

  const tags = [];
  const addTag = (re, label) => {
    if (re.test(noSize) && !tags.includes(label)) tags.push(label);
  };

  if (res === "4K") addTag(/\b2160p\b/i, "2160p");
  addTag(/\b10bit\b/i, "10bit");
  addTag(/\b(?:hevc|h\.?265|x265)\b/i, "HEVC");
  addTag(/\b(?:x264|h\.?264|avc)\b/i, "x264");
  addTag(/\bhdr10\+?\b|\bhdr\b/i, "HDR");
  addTag(/\bsdr\b/i, "SDR");
  addTag(/\b(?:dv|dolby\s*vision)\b/i, "DV");
  addTag(/\bmulti(?:\s*audio)?\b/i, "MULTi");
  addTag(/\bdual(?:\s*audio)?\b/i, "Dual Audio");
  addTag(/\bweb-?dl\b/i, "WEB-DL");
  addTag(/\bwebrip\b/i, "WEBRip");
  addTag(/\bbluray\b|\bbrrip\b/i, "BluRay");
  addTag(/\bhdrip\b/i, "HDRip");
  addTag(/\b(?:hdtc|hdts|camrip|cam)\b/i, "HDTC");
  addTag(/\b60\s*fps\b/i, "60fps");
  addTag(/\buncut\b/i, "UnCut");

  if (res === "4K") {
    const inner = [...tags, cleanSize].filter(Boolean).join(" – ");
    return inner ? `4K [${inner}]` : "4K UHD";
  }

  if (res) {
    const prefix = [res, ...tags].join(" ");
    return cleanSize ? `${prefix} [${cleanSize}]` : prefix;
  }

  const fallback = noSize.replace(/[\[\]()]/g, "").replace(/^[-|:\s]+|[-|:\s]+$/g, "").trim();
  if (fallback) {
    return cleanSize ? `${fallback} [${cleanSize}]` : fallback;
  }

  const host = getHostBadge(href) || `Stream ${index + 1}`;
  return cleanSize ? `${host} [${cleanSize}]` : host;
}

function dedupeFormattedLabels(list) {
  const counts = new Map();
  for (const item of list) {
    counts.set(item.label, (counts.get(item.label) || 0) + 1);
  }

  const used = new Map();
  return list.map((item) => {
    if ((counts.get(item.label) || 0) <= 1) return item;

    const host = getHostBadge(item.href);
    let candidate = host ? `${item.label} · ${host}` : item.label;
    const n = (used.get(candidate) || 0) + 1;
    used.set(candidate, n);
    if (n > 1) candidate = `${candidate} ${n}`;
    return { ...item, label: candidate };
  });
}

function extractDownloadEntryLinks(html, movieUrl) {
  const found = [];
  const add = (rawHref) => {
    const u = resolveUrl(String(rawHref || "").replace(/&amp;/g, "&").trim(), movieUrl);
    if (!isIgnoredHref(u, movieUrl) && !found.includes(u)) {
      found.push(u);
    }
  };

  for (const m of String(html || "").matchAll(/<div[^>]+class=["'][^"']*dlbtn[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi)) {
    const a = m[1].match(/<a[^>]+href=["']([^"']+)["']/i);
    if (a) add(a[1]);
  }

  for (const m of String(html || "").matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = m[1];
    const text = decodeHtml(m[2].replace(/<[^>]+>/g, " "));
    if (
      isIntermediatePage(href) ||
      isCombinedWrapperText(text) ||
      /\b(download\s*(now|links?|file|movie|here)|get\s*download|watch\s*online)\b/i.test(text)
    ) {
      add(href);
    }
  }

  return found;
}

function extractLinksFromPage(html, currentUrl, allowGenericQualityLinks) {
  const rawHtml = String(html || "");
  const anchorRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  const fileItems = [];
  const nextIntermediates = [];
  const seen = new Set();

  let currentHost = "";
  try { currentHost = new URL(currentUrl).hostname.toLowerCase(); } catch (e) {}

  for (const m of rawHtml.matchAll(anchorRegex)) {
    const href = resolveUrl(m[1].replace(/&amp;/g, "&").trim(), currentUrl);
    let text = decodeHtml(m[2].replace(/<[^>]+>/g, " "));

    if (isIgnoredHref(href, currentUrl) || seen.has(href)) continue;
    if (/filmyfly\.[a-z]+\/?$/i.test(href)) continue;

    const hasQualityOrSize = /\b(360p|480p|720p|1080p|2160p|4k)\b|\d+(?:\.\d+)?\s*(?:MB|GB)/i.test(text);
    if (!hasQualityOrSize && typeof m.index === "number") {
      const beforeChunk = rawHtml.slice(Math.max(0, m.index - 220), m.index);
      const afterLastClose = beforeChunk.split(/<\/a>/i).pop() || "";
      const nearbyText = decodeHtml(afterLastClose.replace(/<[^>]+>/g, " "));
      if (/\b(360p|480p|720p|1080p|2160p|4k)\b|\d+(?:\.\d+)?\s*(?:MB|GB)/i.test(nearbyText)) {
        text = `${nearbyText} ${text}`.trim();
      }
    }

    if (isPrimaryFileHost(href)) {
      seen.add(href);
      fileItems.push({ href, rawText: text });
    } else if (isIntermediatePage(href) || isCombinedWrapperText(text)) {
      seen.add(href);
      nextIntermediates.push({ href, rawText: text });
    } else if (
      allowGenericQualityLinks &&
      !href.toLowerCase().includes(currentHost) &&
      /\b(360p|480p|720p|1080p|2160p|4k)\b|\d+(?:\.\d+)?\s*(?:MB|GB)/i.test(text)
    ) {
      seen.add(href);
      fileItems.push({ href, rawText: text });
    }
  }

  return { fileItems, nextIntermediates };
}

exports.getMeta = async function ({ link, signal }) {
  try {
    const currentBase = await resolveDynamicBase(signal);
    const initialUrl = normalizeFilmyFlyUrl(link, currentBase);
    const { html, finalUrl: movieUrl } = await fetchWithVddos(initialUrl, `${currentBase}/`, signal, true);

    const rawTitle = extractRawMovieTitle(html);
    const isSeries = /\b(s\d{1,2}|season\s*\d+|web\s*series|episodes?)\b/i.test(rawTitle);
    const title = toPremiumBold(cleanMovieNameOnly(rawTitle));

    const imgMatch =
      html.match(/class="movie-cover"[^>]+src="([^"]+)"/i) ||
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    const descMatch =
      html.match(/<strong>Description:<\/strong>\s*<span[^>]*>([\s\S]*?)<\/span>/i) ||
      html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);

    const image = imgMatch ? cleanPosterUrl(imgMatch[1], movieUrl) : "";
    const synopsis = descMatch ? decodeHtml(descMatch[1].replace(/<[^>]+>/g, " ")) : "";

    const linkList = [];

    const movieScan = extractLinksFromPage(html, movieUrl, false);
    let items = movieScan.fileItems;
    let refererForItems = movieUrl;

    const dlCandidates = [
      ...extractDownloadEntryLinks(html, movieUrl),
      ...movieScan.nextIntermediates.map((x) => x.href),
    ].filter((u, i, arr) => arr.indexOf(u) === i);

    const firstDlLink = dlCandidates[0] || "";

    if (items.length === 0 && dlCandidates.length > 0) {
      for (const dlLink of dlCandidates.slice(0, 3)) {
        const hop1 = await fetchWithVddos(dlLink, movieUrl, signal, false);
        const scan1 = extractLinksFromPage(hop1.html, hop1.finalUrl, true);

        if (scan1.fileItems.length > 0) {
          items = scan1.fileItems;
          refererForItems = hop1.finalUrl;
          break;
        }

        for (const sub of scan1.nextIntermediates.slice(0, 2)) {
          const hop2 = await fetchWithVddos(sub.href, hop1.finalUrl, signal, false);
          const scan2 = extractLinksFromPage(hop2.html, hop2.finalUrl, true);
          if (scan2.fileItems.length > 0) {
            items = scan2.fileItems;
            refererForItems = hop2.finalUrl;
            break;
          }
        }
        if (items.length > 0) break;
      }
    }

    const buildSortedQualities = (rawList) => {
      const mapped = rawList
        .map((item, idx) => ({
          label: formatQualityLabel(item.rawText, item.href, idx),
          sizeMB: parseSizeMB(item.rawText),
          href: item.href,
        }))
        .sort((a, b) => {
          const wDiff = qualitySortWeight(a.label) - qualitySortWeight(b.label);
          if (wDiff !== 0) return wDiff;
          return a.sizeMB - b.sizeMB;
        });
      return dedupeFormattedLabels(mapped);
    };

    if (items.length > 0) {
      const epRegex = /\b(?:ep(?:isode)?|e)\s*0*(\d{1,3})\b/i;
      const epItems = items.filter((it) => epRegex.test(it.rawText));

      if (isSeries && epItems.length >= 2) {
        const grouped = new Map();
        for (const it of items) {
          const m = it.rawText.match(epRegex);
          const epKey = m ? `Episode ${parseInt(m[1], 10)}` : "Complete Pack";
          if (!grouped.has(epKey)) grouped.set(epKey, []);
          grouped.get(epKey).push(it);
        }

        for (const [epTitle, epList] of grouped.entries()) {
          const formatted = buildSortedQualities(epList);
          const packed = formatted
            .slice(0, 6)
            .map((x) => `${x.href}::${x.label}`)
            .join(";;");

          linkList.push({
            title: epTitle,
            directLinks: [
              { title: "Auto ⚡", link: `auto|${refererForItems}|${packed}` },
              ...formatted.map((x) => ({
                title: x.label,
                link: `${x.href}|${refererForItems}|${x.label}`,
              })),
            ],
          });
        }
      } else {
        const formatted = buildSortedQualities(items);
        const packed = formatted
          .slice(0, 6)
          .map((x) => `${x.href}::${x.label}`)
          .join(";;");

        linkList.push({
          title: "Select Quality",
          directLinks: [
            { title: "Auto ⚡", link: `auto|${refererForItems}|${packed}` },
            ...formatted.map((x) => ({
              title: x.label,
              link: `${x.href}|${refererForItems}|${x.label}`,
            })),
          ],
        });
      }
    } else if (firstDlLink) {
      linkList.push({
        title: "Select Quality",
        directLinks: [{ title: "Auto ⚡", link: `auto|${movieUrl}|${firstDlLink}` }],
      });
    }

    return {
      title,
      synopsis,
      image,
      type: isSeries ? "series" : "movie",
      linkList,
    };
  } catch (e) {
    return { title: "", synopsis: "", image: "", type: "movie", linkList: [] };
  }
};
