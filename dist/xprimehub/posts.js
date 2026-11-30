const BASE_URL = "https://xprimehub.pics";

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
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanUrl(rawUrl) {
  if (!rawUrl) return "";
  let url = String(rawUrl).trim();
  if (url.startsWith("//")) url = "https:" + url;
  else if (url.startsWith("/")) url = BASE_URL + url;
  return url;
}

function parsePosts(html) {
  const posts = [];
  const seen = new Set();
  const text = String(html || "");

  // <article ...> blocks split karke nikalna
  const blocks = text.split(/<article\b[^>]*>/i).slice(1);

  for (const block of blocks) {
    const titleLinkMatch =
      block.match(/<h2[^>]*class="[^"]*entry-title[^"]*"[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i) ||
      block.match(/<a[^>]+href="([^"]+)"[^>]*rel="bookmark"[^>]*>([\s\S]*?)<\/a>/i);

    if (!titleLinkMatch) continue;

    const fullLink = cleanUrl(titleLinkMatch[1]);
    const key = normUrl(fullLink);
    if (!fullLink || seen.has(key)) continue;

    let title = decodeHtml(titleLinkMatch[2].replace(/<[^>]+>/g, ""));
    title = title.replace(/\|\s*Free Download$/i, "").trim();
    if (!title) continue;

    const imgMatch =
      block.match(/<img[^>]+(?:data-src|data-lazy-src|src)="([^"]+)"/i);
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

  const p = Number(page || 1);
  const encoded = encodeURIComponent(q);
  const url =
    p > 1
      ? `${BASE_URL}/page/${p}/?s=${encoded}`
      : `${BASE_URL}/?s=${encoded}`;

  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const html = await res.text();
    return parsePosts(html);
  } catch (e) {
    return [];
  }
}

exports.getPosts = async function (params) {
  const { filter, page, signal, searchQuery, query } = params || {};
  if (searchQuery || query) {
    return runSearch(params);
  }

  try {
    const p = Number(page || 1);
    let path = String(filter || "/").trim();
    if (!path.startsWith("/")) path = "/" + path;
    if (!path.endsWith("/")) path += "/";

    const baseUrl = `${BASE_URL}${path}`;
    const pageUrl = p > 1 ? `${baseUrl}page/${p}/` : baseUrl;

    const res = await fetch(pageUrl, { signal });
    if (!res.ok) return [];

    const html = await res.text();
    return parsePosts(html);
  } catch (e) {
    return [];
  }
};

exports.getSearchPosts = runSearch;
exports.searchPosts = runSearch;
