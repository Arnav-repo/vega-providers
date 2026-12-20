const USE_BOLD_FONT = true;

const DOMAINS_URL =
  "https://raw.githubusercontent.com/alokpriyanka9947-lgtm/vega-providers/main/domains.json";
const DEFAULT_MIRRORS = [
  "https://filmyfly.ml",
  "https://filmyfly.free",
  "https://filmyfly.haus",
];
const DEFAULT_SEARCH_API = "https://webfind.filmyflydla.space";

let activeBase = DEFAULT_MIRRORS[0];
let activeSearchApi = DEFAULT_SEARCH_API;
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
  const timer = controller
    ? setTimeout(() => {
        try {
          controller.abort();
        } catch (e) {}
      }, 1500)
    : null;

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
      if (data && data.filmyfly_search_api) {
        const api = cleanBase(data.filmyfly_search_api);
        if (/^https:\/\//i.test(api)) activeSearchApi = api;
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

function normalizeMovieLink(rawUrl, baseOrigin) {
  const full = resolveUrl(rawUrl, baseOrigin);
  try {
    const u = new URL(full);
    if (/filmyfly\.[a-z]+/i.test(u.hostname)) {
      return `${baseOrigin}${u.pathname}${u.search}`;
    }
  } catch (e) {}
  return full;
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
  let url = resolveUrl(String(rawUrl).trim(), base || activeBase);
  const proxyMatch = url.match(/webp\.iwebp\.store\/[^/]+\/[^/]+-(img\.iwebp\.store\/.+)/i);
  if (proxyMatch) {
    url = "https://" + proxyMatch[1].split("?")[0];
  }
  return url;
}

function toBoldFont(str) {
  if (!USE_BOLD_FONT) return str;
  let out = "";
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      out += String.fromCodePoint(0x1d5d4 + (code - 65));
    } else if (code >= 97 && code <= 122) {
      out += String.fromCodePoint(0x1d5ee + (code - 97));
    } else if (code >= 48 && code <= 57) {
      out += String.fromCodePoint(0x1d7ec + (code - 48));
    } else {
      out += str[i];
    }
  }
  return out;
}

function cleanTitle(raw) {
  let t = decodeHtml(String(raw || "").replace(/<[^>]+>/g, " "));
  if (!t) return "";

  // 1. Year bracket (2025) / [2025] aur uske baad ka saara extra text hatao
  const yearCut = t.replace(/\s*[\(\[]\s*(?:19|20)\d{2}\s*[\)\]][\s\S]*$/i, "").trim();
  const hadYear = yearCut !== t && yearCut.length >= 1;
  if (hadYear) {
    t = yearCut;
  }

  // 2. Language / Audio brackets jaise (Hindi + Telugu) ya {Hindi + Malayalam} hatao
  const langCut = t
    .replace(
      /\s*[\(\{\[]\s*(?:hindi|english|tamil|telugu|malayalam|kannada|punjabi|bengali|marathi|bhojpuri|korean|japanese|dual\s*audio|multi\s*audio|uncut|org|esub|hd)[\s\S]*$/i,
      ""
    )
    .trim();
  if (langCut.length >= 1) t = langCut;

  // 3. Agar year nahi tha, toh Bollywood/South/Dubbed/Movie/HD tags aur uske baad ka text hatao
  if (!hadYear) {
    const tagCut = t
      .replace(
        /\s+\b(?:bollywood|hollywood|south\s+hindi|south\s+indian|punjabi\s+movie|bhojpuri\s+movie|marathi\s+movie|hindi\s+dubbed|hindi\s+movie|dual\s+audio|multi\s+audio|uncut|full\s+movie|web\s+series|hd\s*480p|480p|720p|1080p|2160p|4k|esub|hc-esub|web-dl|webrip|hdrip|bluray|hdtc|hdts|camrip|hevc|x264|x265|10bit|download|free\s+download|filmyfly(?:\.[a-z]+)?)\b[\s\S]*$/i,
        ""
      )
      .replace(/\s+\b(?:hindi|dubbed|movie|hd)\b\s*$/gi, "")
      .trim();
    if (tagCut.length >= 1) t = tagCut;
  }

  t = t
    .replace(/[\[\]{}]/g, " ")
    .replace(/\(\s*\)/g, "")
    .replace(/\s*[-|:]+\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  return t || decodeHtml(String(raw || "").replace(/<[^>]+>/g, " "));
}

function makeSlug(str) {
  return decodeHtml(String(str || ""))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function formatOutputPosts(items) {
  return items.map((item) => ({
    title: toBoldFont(item.title),
    link: item.link,
    image: item.image,
  }));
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

function parsePostsFromHtml(html, baseUrl, isSearch) {
  const posts = [];
  const seen = new Set();
  const baseOrigin = getOrigin(baseUrl);
  const rawHtml = String(html || "");

  const isBadLink = (link) => {
    if (!link || link === baseOrigin || link === `${baseOrigin}/`) return true;
    if (/\/site-\d+\.html/i.test(link) && !/[?&]to-fid=/i.test(link)) return true;
    return /\/page-cat\/|search\.html|login\.html|policy|privacy|disclaimer|terms|dmca|contact|about-us|about\.html|sitemap|request|report|how-to|t\.me|telegram|whatsapp|instagram|facebook|youtube|twitter|javascript:|#$/i.test(
      link
    );
  };

  const isNavTitle = (t) =>
    /^(home|next|prev|previous|back|top|more|menu|search|categories|bollywood|hollywood|south|web\s*series|animated|latest|telegram|join|contact\s*us|about\s*us|privacy\s*policy|dmca|disclaimer|terms|request|report|how\s*to\s*download|go\s*to\s*homepage|filmyfly)$/i.test(
      String(t || "").trim()
    );

  const addPost = (rawLink, rawTitle, rawImg) => {
    const link = resolveUrl(rawLink, baseOrigin);
    if (isBadLink(link)) return;
    if (!link.startsWith(baseOrigin) && !/filmyfly\.[a-z]+/i.test(link)) return;

    const key = link.toLowerCase();
    const title = cleanTitle(rawTitle);
    const image = cleanPosterUrl(rawImg, baseOrigin);

    if (!title || title.length < 2 || isNavTitle(title)) return;

    if (seen.has(key)) {
      if (image) {
        const existing = posts.find((p) => p.link.toLowerCase() === key);
        if (existing && !existing.image) existing.image = image;
      }
      return;
    }

    seen.add(key);
    posts.push({ title, link, image });
  };

  const pairRegex =
    /<img\b[^>]+(?:data-src|data-original|src)=["']([^"']+)["'][^>]*>[\s\S]{0,450}?<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of rawHtml.matchAll(pairRegex)) {
    const imgUrl = m[1];
    if (/logo|icon|banner|telegram|facebook|twitter|whatsapp|star|rating/i.test(imgUrl)) continue;
    addPost(m[2], m[3], imgUrl);
  }

  const anchorWithImg = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of rawHtml.matchAll(anchorWithImg)) {
    const href = m[1];
    const inner = m[2];
    const imgMatch = inner.match(/<img\b[^>]+(?:data-src|data-original|src)=["']([^"']+)["']/i);
    if (!imgMatch) continue;

    const imgUrl = imgMatch[1];
    if (/logo|icon|banner|telegram|facebook|twitter|whatsapp/i.test(imgUrl)) continue;

    const altMatch = inner.match(/\balt=["']([^"']+)["']/i);
    const textContent = inner.replace(/<[^>]+>/g, " ").trim();
    const rawTitle = textContent.length >= 2 ? textContent : altMatch ? altMatch[1] : "";

    addPost(href, rawTitle, imgUrl);
  }

  if (isSearch || posts.length === 0) {
    const plainAnchor = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    for (const m of rawHtml.matchAll(plainAnchor)) {
      const href = m[1];
      const fullLink = resolveUrl(href, baseOrigin);
      if (!/\/page-download\/|[?&]to-fid=/i.test(fullLink)) continue;
      addPost(href, m[2], "");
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

function normalizeSearchArgs(arg1, arg2, arg3, arg4) {
  if (typeof arg1 === "string") {
    const sig =
      arg4 && typeof arg4 === "object"
        ? arg4
        : arg3 && typeof arg3 === "object"
          ? arg3
          : undefined;
    return { searchQuery: arg1, page: arg2, signal: sig };
  }
  const obj = arg1 || {};
  return {
    searchQuery: obj.searchQuery || obj.query || obj.search || "",
    page: obj.page,
    signal: obj.signal,
  };
}

function parseSearchApiResults(data, baseOrigin, requestedPage) {
  if (!data || typeof data !== "object") return null;

  const totalPages = parseInt(data.total_pages, 10);
  if (!isNaN(totalPages) && requestedPage > totalPages) {
    return [];
  }

  const list = Array.isArray(data)
    ? data
    : data.results || data.data || data.items || data.movies || data.posts || data.hits;

  if (!Array.isArray(list)) return null;

  const posts = [];
  const seen = new Set();

  for (const item of list) {
    if (!item || typeof item !== "object") continue;

    const rawTitle =
      item.title || item.name || item.movie_name || item.post_title || "";
    const title = cleanTitle(rawTitle);
    if (!title || title.length < 1) continue;

    const rawUrl = item.url || item.link || item.permalink || item.href || "";
    const id =
      item.filmyfly ||
      item.id ||
      item.fid ||
      item.post_id ||
      item.movie_id ||
      "";
    const slug = item.slug || makeSlug(rawTitle || title);

    let link = "";
    if (rawUrl) {
      link = normalizeMovieLink(rawUrl, baseOrigin);
    } else if (id) {
      link = `${baseOrigin}/page-download/${id}/${slug || "movie"}.html`;
    } else if (slug) {
      link = `${baseOrigin}/${String(slug).replace(/^\/+/, "")}`;
    }

    if (!link) continue;
    const key = link.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const rawImg =
      item.poster ||
      item.image ||
      item.thumb ||
      item.thumbnail ||
      item.img ||
      item.cover ||
      item.photo ||
      "";

    posts.push({
      title,
      link,
      image: cleanPosterUrl(rawImg, baseOrigin),
    });
  }

  return posts;
}

async function fetchJsonSearch(apiBase, q, page, baseOrigin, signal) {
  const endpoint = `${cleanBase(apiBase)}/search?q=${encodeURIComponent(q)}&page=${page}&per_page=20`;
  const res = await fetch(endpoint, {
    headers: {
      "User-Agent": UA,
      Accept: "application/json, text/plain, */*",
      Referer: `${baseOrigin}/`,
      Origin: baseOrigin,
    },
    signal,
    credentials: "omit",
  });

  if (!res.ok) return null;
  const data = await res.json();
  return parseSearchApiResults(data, baseOrigin, page);
}

async function runSearch(arg1, arg2, arg3, arg4) {
  const { searchQuery, page, signal } = normalizeSearchArgs(arg1, arg2, arg3, arg4);
  const q = String(searchQuery || "").trim();
  if (!q) return [];
  const p = Math.max(1, parseInt(page, 10) || 1);

  try {
    await resolveDynamicMirrors(signal);
    const baseOrigin = getOrigin(activeBase);

    // 1. Primary: webfind.filmyflydla.space JSON Search API
    let apiItems = null;
    try {
      apiItems = await fetchJsonSearch(activeSearchApi, q, p, baseOrigin, signal);
    } catch (e) {}

    if (Array.isArray(apiItems)) {
      const ql = q.toLowerCase();
      const words = ql.split(/\s+/).filter((w) => w.length >= 2);
      apiItems.sort((a, b) => {
        const score = (title) => {
          const tl = title.toLowerCase();
          if (tl.startsWith(ql)) return 0;
          if (tl.includes(ql)) return 1;
          if (words.length > 0 && words.every((w) => tl.includes(w))) return 2;
          return 3;
        };
        return score(a.title) - score(b.title);
      });
      return formatOutputPosts(apiItems);
    }

    // 2. Fallback: sirf tab jab JSON API unreachable ho
    let items = [];
    if (p === 1) {
      try {
        const { html, baseUrl } = await fetchHtml(`/search.html?search=${encodeURIComponent(q)}`, signal);
        const discoveredApi = html.match(/https?:\/\/[a-z0-9.-]+\/search\b/i);
        if (discoveredApi) {
          const newApiBase = cleanBase(discoveredApi[0].replace(/\/search$/i, ""));
          if (newApiBase !== cleanBase(activeSearchApi)) {
            activeSearchApi = newApiBase;
            const retryItems = await fetchJsonSearch(activeSearchApi, q, p, getOrigin(baseUrl), signal);
            if (Array.isArray(retryItems)) return formatOutputPosts(retryItems);
          }
        }
        items = parsePostsFromHtml(html, baseUrl, true);
      } catch (e) {}
    }

    if (items.length === 0) {
      const legacyPath =
        p === 1
          ? `/site-1.html?to-search=${encodeURIComponent(q)}`
          : `/site-1.html?to-search=${encodeURIComponent(q)}&to-page=${p}`;
      const { html, baseUrl } = await fetchHtml(legacyPath, signal);
      items = parsePostsFromHtml(html, baseUrl, true);
    }

    return formatOutputPosts(items);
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
    let items = parsePostsFromHtml(html, baseUrl, false);

    if (p > 1 && items.length > 0) {
      const p1 = await fetchHtml(buildPagePath(filter, 1), signal);
      const p1Links = new Set(
        parsePostsFromHtml(p1.html, p1.baseUrl, false).map((x) => x.link.toLowerCase())
      );
      items = items.filter((x) => !p1Links.has(x.link.toLowerCase()));
    }

    return formatOutputPosts(items);
  } catch (e) {
    return [];
  }
};

exports.getSearchPosts = runSearch;
exports.searchPosts = runSearch;
