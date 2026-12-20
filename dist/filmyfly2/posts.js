function parsePostsFromHtml(html, baseUrl, isSearch) {
  const posts = [];
  const seen = new Set();
  const baseOrigin = getOrigin(baseUrl);
  const rawHtml = String(html || "");

  const isBadLink = (link) => {
    if (!link || link === baseOrigin || link === `${baseOrigin}/`) return true;
    // Movie detail page (to-fid=) allow karo, baaki site-*.html aur category/info pages skip karo
    if (/\/site-\d+\.html/i.test(link) && !/[?&]to-fid=/i.test(link)) return true;
    return /\/page-cat\/|login\.html|policy\.html|privacy|disclaimer|terms|dmca\.html|contact\.html|how-to|t\.me|telegram|whatsapp|instagram|facebook|youtube|twitter|javascript:|#$/i.test(
      link
    );
  };

  const isNavTitle = (t) =>
    /^(home|next|prev|previous|back|top|more|menu|search|categories|bollywood|hollywood|south|web\s*series|animated|latest|telegram|join|how\s*to\s*download|go\s*to\s*homepage|filmyfly)$/i.test(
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

    // Agar same link pehle bina image ke add hua ho aur ab image mil gayi ho toh update karo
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

  // Method 1: Poster <img> aur movie title <a> aas-paas hon (FilmyFly A2 / table / fl layout)
  const pairRegex =
    /<img\b[^>]+(?:data-src|data-original|src)=["']([^"']+)["'][^>]*>[\s\S]{0,450}?<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of rawHtml.matchAll(pairRegex)) {
    const imgUrl = m[1];
    if (/logo|icon|banner|telegram|facebook|twitter|whatsapp|star|rating/i.test(imgUrl)) continue;
    addPost(m[2], m[3], imgUrl);
  }

  // Method 2: <a> tag ke andar hi <img> ho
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

  // Method 3: Text-only movie links (search results mein agar poster missing ho)
  if (isSearch || posts.length === 0) {
    const plainAnchor = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    for (const m of rawHtml.matchAll(plainAnchor)) {
      const href = m[1];
      const fullLink = resolveUrl(href, baseOrigin);
      const looksLikeMovieUrl =
        /\/page-download\/|[?&]to-fid=|-\d{4}\b|\/[a-z0-9]+-[a-z0-9]+-[a-z0-9]+\.html/i.test(
          fullLink
        );
      if (!looksLikeMovieUrl) continue;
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

async function runSearch(arg1, arg2, arg3, arg4) {
  const { searchQuery, page, signal } = normalizeSearchArgs(arg1, arg2, arg3, arg4);
  const q = String(searchQuery || "").trim();
  if (!q) return [];
  const p = Math.max(1, parseInt(page, 10) || 1);

  try {
    const enc = encodeURIComponent(q);
    const plusEnc = enc.replace(/%20/g, "+");

    const searchPaths = [
      p === 1 ? `/site-1.html?to-search=${enc}` : `/site-1.html?to-search=${enc}&to-page=${p}`,
    ];
    if (plusEnc !== enc) {
      searchPaths.push(
        p === 1
          ? `/site-1.html?to-search=${plusEnc}`
          : `/site-1.html?to-search=${plusEnc}&to-page=${p}`
      );
    }
    searchPaths.push(p === 1 ? `/?s=${plusEnc}` : `/?s=${plusEnc}&paged=${p}`);

    let items = [];
    let matchedPathIdx = 0;

    for (let i = 0; i < searchPaths.length; i++) {
      const { html, baseUrl } = await fetchHtml(searchPaths[i], signal);
      const parsed = parsePostsFromHtml(html, baseUrl, true);
      if (parsed.length > 0) {
        items = parsed;
        matchedPathIdx = i;
        break;
      }
    }

    if (p > 1 && items.length > 0) {
      const p1Path =
        matchedPathIdx === 2
          ? `/?s=${plusEnc}`
          : `/site-1.html?to-search=${matchedPathIdx === 1 ? plusEnc : enc}`;
      const p1 = await fetchHtml(p1Path, signal);
      const p1Links = new Set(
        parsePostsFromHtml(p1.html, p1.baseUrl, true).map((x) => x.link.toLowerCase())
      );
      items = items.filter((x) => !p1Links.has(x.link.toLowerCase()));
    }

    const ql = q.toLowerCase();
    const words = ql.split(/\s+/).filter((w) => w.length >= 2);

    // Search query se match karne wale titles ko upar lao
    items.sort((a, b) => {
      const score = (title) => {
        const tl = title.toLowerCase();
        if (tl.startsWith(ql)) return 0;
        if (tl.includes(ql)) return 1;
        if (words.length > 0 && words.every((w) => tl.includes(w))) return 2;
        return 3;
      };
      return score(a.title) - score(b.title);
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
    let items = parsePostsFromHtml(html, baseUrl, false);

    if (p > 1 && items.length > 0) {
      const p1 = await fetchHtml(buildPagePath(filter, 1), signal);
      const p1Links = new Set(
        parsePostsFromHtml(p1.html, p1.baseUrl, false).map((x) => x.link.toLowerCase())
      );
      items = items.filter((x) => !p1Links.has(x.link.toLowerCase()));
    }

    return items;
  } catch (e) {
    return [];
  }
};

exports.getSearchPosts = runSearch;
exports.searchPosts = runSearch;
