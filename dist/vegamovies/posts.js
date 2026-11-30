const BASE_URL = "https://vegamovies21.co.in";
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  Referer: BASE_URL + "/",
};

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

function fixUrl(url) {
  if (!url) return "";
  const u = String(url).trim();
  if (u.startsWith("http")) return u;
  if (u.startsWith("//")) return "https:" + u;
  return BASE_URL + (u.startsWith("/") ? u : "/" + u);
}

function normUrl(link) {
  return String(link || "").trim().replace(/\/+$/, "").toLowerCase();
}

function parsePosts(html) {
  const posts = [];
  const seen = new Set();
  const blocks = String(html || "").split('<article class="post-item').slice(1);

  for (const block of blocks) {
    const linkMatch =
      block.match(/<h3[^>]*class="[^"]*entry-title[^"]*"[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"/i) ||
      block.match(/<a[^>]+class="[^"]*blog-img[^"]*"[^>]+href="([^"]+)"/i);

    const titleMatch =
      block.match(/<h3[^>]*class="[^"]*entry-title[^"]*"[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i) ||
      block.match(/<a[^>]+title="([^"]+)"/i);

    const imgMatch =
      block.match(/<img[^>]+data-src="([^"]+)"/i) ||
      block.match(/<img[^>]+src="([^"]+)"/i);

    if (linkMatch && titleMatch) {
      const link = fixUrl(linkMatch[1]);
      const key = normUrl(link);
      if (seen.has(key)) continue;
      seen.add(key);

      const title = decodeHtml(titleMatch[1].replace(/<[^>]+>/g, ""));
      const image = imgMatch ? fixUrl(imgMatch[1]) : "";
      if (title) {
        posts.push({ title, link, image });
      }
    }
  }

  return posts;
}

async function fetchSearchPage(q, page, signal) {
  const p = Number(page || 1);
  const body = new URLSearchParams({
    do: "search",
    subaction: "search",
    story: q,
    search_start: String(p),
    full_search: "0",
    result_from: String((p - 1) * 20 + 1),
  }).toString();

  const res = await fetch(`${BASE_URL}/index.php?do=search`, {
    method: "POST",
    headers: {
      ...HEADERS,
      "Content-Type": "application/x-www-form-urlencoded",
      Origin: BASE_URL,
    },
    body,
    signal,
  });

  if (!res.ok) return [];
  const html = await res.text();
  return parsePosts(html);
}

async function runSearch(params) {
  const { searchQuery, query, page, signal } = params || {};
  const q = String(searchQuery || query || "").trim();
  if (!q) return [];

  const p = Number(page || 1);

  try {
    const items = await fetchSearchPage(q, p, signal);
    if (p === 1) return items;
    if (!items.length) return [];

    // Page 2+ par repeat rokne ke liye page 1 se compare karo
    const p1Items = await fetchSearchPage(q, 1, signal);
    const seen = new Set(p1Items.map((i) => normUrl(i.link)));
    return items.filter((i) => !seen.has(normUrl(i.link)));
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
    let path = filter || "/";
    if (!path.startsWith("/")) path = "/" + path;
    if (!path.endsWith("/")) path += "/";

    const url = p > 1 ? `${BASE_URL}${path}page/${p}/` : `${BASE_URL}${path}`;
    const res = await fetch(url, { headers: HEADERS, signal });
    if (!res.ok) return [];
    const html = await res.text();
    const items = parsePosts(html);

    if (p > 1) {
      const p1Res = await fetch(`${BASE_URL}${path}`, { headers: HEADERS, signal });
      const p1Items = p1Res.ok ? parsePosts(await p1Res.text()) : [];
      const seen = new Set(p1Items.map((i) => normUrl(i.link)));
      return items.filter((i) => !seen.has(normUrl(i.link)));
    }

    return items;
  } catch (e) {
    return [];
  }
};

exports.getSearchPosts = runSearch;
exports.searchPosts = runSearch;
