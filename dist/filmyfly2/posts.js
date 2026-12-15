const DOMAINS_URL =
  "https://raw.githubusercontent.com/alokpriyanka9947-lgtm/vega-providers/main/domains.json";
const DEFAULT_MIRRORS = ["https://filmyfly.free", "https://filmyfly.haus"];

let activeBase = DEFAULT_MIRRORS[0];
let cachedMirrors = [...DEFAULT_MIRRORS];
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

function cleanBase(u) {
  return String(u || "")
    .trim()
    .replace(/^http:\/\//i, "https://")
    .replace(/\/+$/, "");
}

async function resolveDynamicMirrors(parentSignal) {
  if (Date.now() - lastDomainCheck < 120000 && cachedMirrors.length > 0) {
    return [activeBase, ...cachedMirrors.filter((m) => m !== activeBase)];
  }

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
      const list = [];
      if (data && data.filmyfly) {
        const primary = cleanBase(data.filmyfly);
        if (/^https:\/\//i.test(primary)) {
          list.push(primary);
          activeBase = primary;
        }
      }
      if (data && Array.isArray(data.filmyfly_mirrors)) {
        for (const m of data.filmyfly_mirrors) {
          const cm = cleanBase(m);
          if (/^https:\/\//i.test(cm) && !list.includes(cm)) list.push(cm);
        }
      }
      for (const d of DEFAULT_MIRRORS) {
        if (!list.includes(d)) list.push(d);
      }
      cachedMirrors = list;
      lastDomainCheck = Date.now();
    }
  } catch (e) {
  } finally {
    if (timer) clearTimeout(timer);
  }

  return [activeBase, ...cachedMirrors.filter((m) => m !== activeBase)];
}

function resolveUrl(href, base) {
  try {
    return new URL(href, base || activeBase).toString().replace(/^http:\/\//i, "https://");
  } catch (e) {
    return String(href || "").replace(/^http:\/\//i, "https://");
  }
}

function getOrigin(url) {
  try {
    return new URL(url).origin.replace(/^http:\/\//i, "https://");
  } catch (e) {
    return activeBase;
  }
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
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

function cleanTitle(raw) {
  return decodeHtml(String(raw || "").replace(/<[^>]+>/g, " "))
    .replace(/\b(download|free\s+download|full\s+movie|filmyfly(?:\.[a-z]+)?|hd\s*480p|480p|720p|1080p|2160p|esub|hc-esub|web-dl|hdrip|bluray|hevc|x264|x265)\b/gi, "")
    .replace(/[\[\]{}]/g, " ")
    .replace(/\(\s*\)/g, "")
    .replace(/\s*[-|:]\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchSingleMirror(targetUrl, signal) {
  const origin = getOrigin(targetUrl);
  const headers = { "User-Agent": UA, Referer: `${origin}/` };
  let currentUrl = targetUrl;

  for (let attempt = 0; attempt < 3; attempt++) {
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

    if (!res.ok || !html) return null;

    const finalOrigin = getOrigin(finalUrl);
    if (finalOrigin && /^https:\/\//i.test(finalOrigin)) {
      activeBase = finalOrigin;
    }
    return { html, baseUrl: activeBase };
  }
  return null;
}

async function fetchHtml(pathOrUrl, signal) {
  let relPath = String(pathOrUrl || "/").trim();
  if (/^https?:\/\//i.test(relPath)) {
    try {
      const u = new URL(relPath);
      relPath = u.pathname + u.search;
    } catch (e) {}
  }
  if (!relPath.startsWith("/")) relPath = "/" + relPath;

  const candidates = await resolveDynamicMirrors(signal);
  for (const base of candidates) {
    try {
      const result = await fetchSingleMirror(`${base}${relPath}`, signal);
      if (result && result.html) return result;
    } catch (e) {}
  }
  return { html: "", baseUrl: activeBase };
}

function parsePostsFromHtml(html, baseUrl) {
  const posts = [];
  const seen = new Set();
  const baseOrigin = getOrigin(baseUrl);

  const isBadLink = (link) =>
    !link ||
    link === baseOrigin ||
    link === `${baseOrigin}/` ||
    /\/page-cat\/|\/site-\d+\.html|login\.html|policy\.html|dmca\.html|contact\.html|t\.me|telegram|whatsapp|javascript:|#$/i.test(link);

  const addPost = (rawLink, rawTitle, rawImg) => {
    const link = resolveUrl(rawLink, baseOrigin);
    if (isBadLink(link) || seen.has(link.toLowerCase())) return;
    if (!link.startsWith(baseOrigin) && !/filmyfly\.[a-z]+/i.test(link)) return;

    const title = cleanTitle(rawTitle);
    if (!title || title.length < 2) return;

    seen.add(link.toLowerCase());
    posts.push({
      title,
      link,
      image: cleanPosterUrl(rawImg, baseOrigin),
    });
  };

  const anchorWithImg = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of String(html || "").matchAll(anchorWithImg)) {
    const href = m[1];
    const inner = m[2];
    const imgMatch = inner.match(/<img\b[^>]+(?:data-src|src)=["']([^"']+)["']/i);
    if (!imgMatch) continue;

    const imgUrl = imgMatch[1];
    if (/logo|icon|banner|telegram|facebook|twitter/i.test(imgUrl)) continue;

    const altMatch = inner.match(/\balt=["']([^"']+)["']/i);
    const textContent = inner.replace(/<[^>]+>/g, " ").trim();
    const rawTitle = textContent.length >= 2 ? textContent : altMatch ? altMatch[1] : "";

    addPost(href, rawTitle, imgUrl);
  }

  if (posts.length === 0) {
    const pairRegex = /<img\b[^>]+(?:data-src|src)=["']([^"']+)["'][^>]*>[\s\S]{0,400}?<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    for (const m of String(html || "").matchAll(pairRegex)) {
      const imgUrl = m[1];
      if (/logo|icon|banner|telegram/i.test(imgUrl)) continue;
      addPost(m[2], m[3], imgUrl);
    }
  }

  return posts;
}

function buildPagePath(filter, page) {
  const p = Math.max(1, parseInt(page, 10) || 1);
  let path = String(filter || "/").trim();
  if (/^https?:\/\//i.test(path)) {
    try {
      const u = new URL(path);
      path = u.pathname + u.search;
    } catch (e) {}
  }
  if (!path.startsWith("/")) path = "/" + path;

  if (p === 1) return path;
  if (path === "/" || path === "/index.html") {
    return `/site-1.html?to-page=${p}`;
  }
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}to-page=${p}`;
}

async function runSearch({ searchQuery, query, page, signal }) {
  const q = String(searchQuery || query || "").trim();
  if (!q) return [];
  const p = Math.max(1, parseInt(page, 10) || 1);

  try {
    const searchPath = `/site-1.html?to-search=${encodeURIComponent(q)}&to-page=${p}`;
    const { html, baseUrl } = await fetchHtml(searchPath, signal);
    let items = parsePostsFromHtml(html, baseUrl);

    if (p > 1 && items.length > 0) {
      const p1 = await fetchHtml(`/site-1.html?to-search=${encodeURIComponent(q)}`, signal);
      const p1Links = new Set(parsePostsFromHtml(p1.html, p1.baseUrl).map((x) => x.link.toLowerCase()));
      items = items.filter((x) => !p1Links.has(x.link.toLowerCase()));
    }

    const ql = q.toLowerCase();
    items.sort((a, b) => {
      const aStarts = a.title.toLowerCase().startsWith(ql) ? 0 : a.title.toLowerCase().includes(ql) ? 1 : 2;
      const bStarts = b.title.toLowerCase().startsWith(ql) ? 0 : b.title.toLowerCase().includes(ql) ? 1 : 2;
      return aStarts - bStarts;
    });

    return items;
  } catch (e) {
    return [];
  }
}

exports.getPosts = async function (params) {
  const { filter, page, signal, searchQuery, query } = params || {};
  if (searchQuery || query) return runSearch(params);

  try {
    const p = Math.max(1, parseInt(page, 10) || 1);
    const { html, baseUrl } = await fetchHtml(buildPagePath(filter, p), signal);
    let items = parsePostsFromHtml(html, baseUrl);

    if (p > 1 && items.length > 0) {
      const p1 = await fetchHtml(buildPagePath(filter, 1), signal);
      const p1Links = new Set(parsePostsFromHtml(p1.html, p1.baseUrl).map((x) => x.link.toLowerCase()));
      items = items.filter((x) => !p1Links.has(x.link.toLowerCase()));
    }

    return items;
  } catch (e) {
    return [];
  }
};

exports.getSearchPosts = runSearch;
exports.searchPosts = runSearch;
