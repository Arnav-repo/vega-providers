const BASE_URL = "https://filmyfly.haus";
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  Referer: BASE_URL + "/",
};

function cleanPosterUrl(rawUrl) {
  if (!rawUrl) return "";
  let url = rawUrl.trim();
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

function parsePosts(html) {
  const posts = [];
  const seen = new Set();
  const blocks = String(html || "").split('<div class="A10">').slice(1);

  for (const block of blocks) {
    const linkMatch = block.match(/href="(\/movie\/[^"]+)"/i);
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

async function fetchHtml(url, signal) {
  const res = await fetch(url, { headers: HEADERS, signal });
  if (!res.ok) return "";
  return await res.text();
}

// Website jaisa exact search (bina extra filtering ke)
async function runSearch(params) {
  const { searchQuery, query, page, signal } = params || {};
  const q = String(searchQuery || query || "").trim();
  if (!q) return [];

  const p = Number(page || 1);
  const encodedQ = encodeURIComponent(q).replace(/%20/g, "+");
  const searchUrl = (n) =>
    n > 1
      ? `${BASE_URL}/search.html?search=${encodedQ}&page=${n}`
      : `${BASE_URL}/search.html?search=${encodedQ}`;

  try {
    if (p === 1) {
      return parsePosts(await fetchHtml(searchUrl(1), signal));
    }

    const reqs = [
      fetchHtml(searchUrl(1), signal),
      fetchHtml(searchUrl(p), signal),
    ];
    if (p > 2) reqs.push(fetchHtml(searchUrl(p - 1), signal));

    const [p1Html, curHtml, prevHtml = ""] = await Promise.all(reqs);
    const seen = new Set([
      ...parsePosts(p1Html).map((i) => normUrl(i.link)),
      ...parsePosts(prevHtml).map((i) => normUrl(i.link)),
    ]);

    return parsePosts(curHtml).filter((i) => !seen.has(normUrl(i.link)));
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

    if (p === 1) {
      return parsePosts(await fetchHtml(pageUrl(1), signal));
    }

    const reqs = [
      fetchHtml(pageUrl(1), signal),
      fetchHtml(pageUrl(p), signal),
    ];
    if (p > 2) reqs.push(fetchHtml(pageUrl(p - 1), signal));

    const [p1Html, curHtml, prevHtml = ""] = await Promise.all(reqs);
    const seen = new Set([
      ...parsePosts(p1Html).map((i) => normUrl(i.link)),
      ...parsePosts(prevHtml).map((i) => normUrl(i.link)),
    ]);

    return parsePosts(curHtml).filter((i) => !seen.has(normUrl(i.link)));
  } catch (e) {
    return [];
  }
};

exports.getSearchPosts = runSearch;
exports.searchPosts = runSearch;
