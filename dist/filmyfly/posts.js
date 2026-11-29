const BASE_URL = "https://filmyfly.haus";
const SEARCH_API = "https://webfind.filmyflydla.space";

function cleanPosterUrl(rawUrl) {
  if (!rawUrl) return "";
  let url = String(rawUrl).trim();
  if (url.startsWith("/")) url = BASE_URL + url;

  const proxyMatch = url.match(/webp\.iwebp\.store\/[^/]+\/[^/]+-(img\.iwebp\.store\/.+)/i);
  if (proxyMatch) {
    url = "https://" + proxyMatch[1].split("?")[0];
  }
  return url;
}

function normUrl(link) {
  return String(link || "").trim().replace(/\/+$/, "").toLowerCase();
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

function makeSlug(title) {
  let s = String(title || "")
    .replace(/[()]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "");
  s = s.replace(/\s+/g, "-").replace(/^-+|-+$/g, "");
  return s !== "" ? s : "item";
}

function parsePosts(html) {
  const posts = [];
  const seen = new Set();
  const blocks = String(html || "").split('<div class="A10">').slice(1);

  for (const block of blocks) {
    const linkMatch = block.match(/href="(?:https?:\/\/[^"/]+)?(\/movie\/[^"]+)"/i);
    const titleMatch = block.match(/<div class="row-title"[^>]*>([\s\S]*?)<\/div>/i);
    const imgMatch = block.match(/<img[^>]+src="([^"]+)"/i);

    if (linkMatch && titleMatch) {
      const fullLink = BASE_URL + linkMatch[1];
      const key = normUrl(fullLink);
      if (seen.has(key)) continue;
      seen.add(key);

      const title = decodeHtml(titleMatch[1].replace(/<[^>]+>/g, ""));
      const image = imgMatch ? cleanPosterUrl(imgMatch[1]) : "";
      if (title) {
        posts.push({ title, link: fullLink, image });
      }
    }
  }

  return posts;
}

async function runSearch(params) {
  const { searchQuery, query, page, signal } = params || {};
  const q = String(searchQuery || query || "").trim();
  if (!q) return [];

  const p = Number(page || 1);
  const url = `${SEARCH_API}/search?q=${encodeURIComponent(q)}&page=${p}&per_page=20`;

  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal,
    });

    if (res.status === 404 || !res.ok) return [];

    const data = await res.json();
    const totalPages = Number(data && data.total_pages ? data.total_pages : 1);
    if (p > totalPages) return [];

    const rows = (data && Array.isArray(data.results)) ? data.results : [];
    const posts = [];
    const seen = new Set();

    for (const item of rows) {
      if (!item || !item.filmyfly) continue;
      const title = String(item.title || "Untitled").trim();
      const link = `${BASE_URL}/movie/${encodeURIComponent(item.filmyfly)}/${encodeURIComponent(makeSlug(title))}.html`;
      const key = normUrl(link);
      if (seen.has(key)) continue;
      seen.add(key);

      posts.push({
        title,
        link,
        image: cleanPosterUrl(item.poster || ""),
      });
    }

    return posts;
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
    const baseUrl = filter ? `${BASE_URL}${filter}` : `${BASE_URL}/`;
    const pageUrl = (n) =>
      n > 1 ? `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}page=${n}` : baseUrl;

    const res = await fetch(pageUrl(p), { signal });
    const html = await res.text();
    const items = parsePosts(html);

    if (p > 1) {
      const p1Res = await fetch(pageUrl(1), { signal });
      const p1Items = parsePosts(await p1Res.text());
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
