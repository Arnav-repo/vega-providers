const BASE_URL = "https://xprimehub.pics";
const SEARCH_API = `${BASE_URL}/search.php`;
const UA =
  "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

function normUrl(link) {
  return String(link || "").trim().replace(/\/+$/, "").toLowerCase();
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/&#8211;|&ndash;/g, "-")
    .replace(/&#8217;|&rsquo;/g, "'")
    .replace(/&#038;|&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanUrl(rawUrl) {
  if (!rawUrl) return "";
  let url = String(rawUrl).trim().replace(/&amp;/g, "&");
  if (url.startsWith("//")) url = "https:" + url;
  else if (url.startsWith("/")) url = BASE_URL + url;
  return url;
}

function parsePosts(html) {
  const posts = [];
  const seen = new Set();
  const text = String(html || "");

  const blocks = text.split(/<article\b[^>]*>/i).slice(1);

  for (const block of blocks) {
    const titleLinkMatch =
      block.match(
        /<h2[^>]*class="[^"]*entry-title[^"]*"[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i
      ) ||
      block.match(
        /<a[^>]+href="([^"]+)"[^>]*rel="bookmark"[^>]*>([\s\S]*?)<\/a>/i
      );

    if (!titleLinkMatch) continue;

    const fullLink = cleanUrl(titleLinkMatch[1]);
    const key = normUrl(fullLink);
    if (!fullLink || seen.has(key)) continue;

    let title = decodeHtml(titleLinkMatch[2]);
    title = title.replace(/\|\s*Free Download$/i, "").trim();
    if (!title) continue;

    const imgMatch = block.match(
      /<img[^>]+(?:data-src|data-lazy-src|src)="([^"]+)"/i
    );
    const image = imgMatch ? cleanUrl(imgMatch[1]) : "";

    seen.add(key);
    posts.push({ title, link: fullLink, image });
  }

  return posts;
}

async function runSearch(params) {
  const { searchQuery, query, page, signal } = params || {};
  const q = String(searchQuery || query || "").trim();
  if (!q) return [];

  const p = Math.max(1, Number(page || 1));
  const url = `${SEARCH_API}?q=${encodeURIComponent(q)}&page=${p}`;

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": UA,
        Accept: "application/json, text/plain, */*",
        Referer: `${BASE_URL}/search.php?q=${encodeURIComponent(q)}`,
      },
      signal,
    });
    if (!res.ok) return [];

    const data = await res.json();
    const hits = data && Array.isArray(data.hits) ? data.hits : [];
    const posts = [];
    const seen = new Set();

    for (const hit of hits) {
      const doc = hit && hit.document ? hit.document : null;
      if (!doc) continue;

      const fullLink = cleanUrl(doc.permalink || doc.url || doc.link || "");
      const key = normUrl(fullLink);
      if (!fullLink || seen.has(key)) continue;

      let title = decodeHtml(doc.post_title || doc.title || "");
      title = title.replace(/\|\s*Free Download$/i, "").trim();
      if (!title) continue;

      const rawThumb =
        doc.post_thumbnail ||
        doc.thumbnail ||
        doc.poster ||
        "/wp-content/themes/xprimehub/images/default-poster.jpg";
      const image = cleanUrl(rawThumb);

      seen.add(key);
      posts.push({ title, link: fullLink, image });
    }

    return posts;
  } catch (e) {
    return [];
  }
}

exports.getPosts = async function (params) {
  const { filter, page, signal, searchQuery, query } = params || {};
  if (searchQuery || query) return runSearch(params);

  try {
    const p = Math.max(1, Number(page || 1));
    let path = String(filter || "/").trim();
    if (!path.startsWith("/")) path = "/" + path;
    if (!path.endsWith("/")) path += "/";

    const pageUrl = p > 1 ? `${BASE_URL}${path}page/${p}/` : `${BASE_URL}${path}`;
    const res = await fetch(pageUrl, {
      headers: { "User-Agent": UA, Referer: BASE_URL + "/" },
      signal,
    });
    if (!res.ok) return [];

    return parsePosts(await res.text());
  } catch (e) {
    return [];
  }
};

exports.getSearchPosts = runSearch;
exports.searchPosts = runSearch;
