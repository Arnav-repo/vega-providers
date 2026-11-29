const BASE_URL = "https://filmyfly.haus";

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

function normalizeText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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
  const text = String(html || "");

  const blocks = text.split('<div class="A10">').slice(1);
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
      if (title) posts.push({ title, link: fullLink, image });
    }
  }

  // Fallback for search pages that use a different card tag than <div class="A10">
  if (posts.length === 0) {
    const matches = [
      ...text.matchAll(/<a[^>]+href="(?:https?:\/\/[^"/]+)?(\/movie\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi),
    ];
    for (const m of matches) {
      const fullLink = BASE_URL + m[1];
      const key = normUrl(fullLink);
      if (seen.has(key)) continue;

      const inner = m[2];
      const imgMatch = inner.match(/<img[^>]+src="([^"]+)"/i);
      const altMatch = inner.match(/alt="([^"]+)"/i);
      const rawText = decodeHtml(inner.replace(/<[^>]+>/g, " "));
      const title = rawText.length > 2 ? rawText : altMatch ? decodeHtml(altMatch[1]) : "";

      if (title && title.length > 2) {
        seen.add(key);
        posts.push({
          title,
          link: fullLink,
          image: imgMatch ? cleanPosterUrl(imgMatch[1]) : "",
        });
      }
    }
  }

  return posts;
}

function filterByQuery(posts, query) {
  const normQuery = normalizeText(query);
  if (!normQuery) return [];
  const words = normQuery.split(" ").filter((w) => w.length > 1);

  const scored = [];
  for (const post of posts) {
    const t = normalizeText(post.title);
    let score = 0;
    if (t.includes(normQuery)) score += 100;

    let matched = 0;
    for (const w of words) {
      if (t.includes(w)) {
        matched++;
        score += 20;
      }
    }

    if (words.length > 0 && matched === 0 && !t.includes(normQuery)) continue;
    if (score > 0) scored.push({ post, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.post);
}

async function fetchHtml(url, signal) {
  try {
    const res = await fetch(url, { signal });
    return await res.text();
  } catch (e) {
    return "";
  }
}

async function fetchDirectSearch(q, page, signal) {
  const p = Number(page || 1);
  const enc = encodeURIComponent(q);
  const urls = [
    p > 1 ? `${BASE_URL}/search.html?search=${enc}&page=${p}` : `${BASE_URL}/search.html?search=${enc}`,
    p > 1 ? `${BASE_URL}/site-1.html?to-search=${enc}&page=${p}` : `${BASE_URL}/site-1.html?to-search=${enc}`,
  ];

  for (const u of urls) {
    const html = await fetchHtml(u, signal);
    const parsed = parsePosts(html);
    if (parsed.length > 0) return parsed;
  }
  return [];
}

async function runSearch(params) {
  const { searchQuery, query, page, signal } = params || {};
  const q = String(searchQuery || query || "").trim();
  if (!q) return [];

  const p = Number(page || 1);

  try {
    const direct = await fetchDirectSearch(q, p, signal);

    if (p === 1) {
      if (direct.length > 0) return direct;

      // Run fallback only on page 1 so page 2+ never loops the same results
      const sources = [
        `${BASE_URL}/`,
        `${BASE_URL}/?page=2`,
        `${BASE_URL}/movie-category/1/Bollywood-Hindi-Movies.html`,
        `${BASE_URL}/movie-category/21/South-Hindi-Dubbed-Movie.html`,
        `${BASE_URL}/movie-category/4/Hollywood-Hindi-Movies.html`,
        `${BASE_URL}/movie-category/42/Web-Series.html`,
      ];
      const htmls = await Promise.all(sources.map((u) => fetchHtml(u, signal)));
      const seen = new Set();
      const pool = [];
      for (const h of htmls) {
        for (const item of parsePosts(h)) {
          const k = normUrl(item.link);
          if (!seen.has(k)) {
            seen.add(k);
            pool.push(item);
          }
        }
      }
      return filterByQuery(pool, q);
    }

    if (direct.length === 0) return [];
    const p1 = await fetchDirectSearch(q, 1, signal);
    const seen = new Set(p1.map((i) => normUrl(i.link)));
    return direct.filter((i) => !seen.has(normUrl(i.link)));
  } catch (e) {
    return [];
  }
}

exports.getPosts = async function (params) {
  const { filter, page, signal, searchQuery, query } = params || {};
  if (searchQuery || query) return runSearch(params);

  try {
    const p = Number(page || 1);
    const baseUrl = filter ? `${BASE_URL}${filter}` : `${BASE_URL}/`;
    const pageUrl = (n) =>
      n > 1 ? `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}page=${n}` : baseUrl;

    const curItems = parsePosts(await fetchHtml(pageUrl(p), signal));
    if (p === 1) return curItems;

    const p1Items = parsePosts(await fetchHtml(pageUrl(1), signal));
    const seen = new Set(p1Items.map((i) => normUrl(i.link)));
    return curItems.filter((i) => !seen.has(normUrl(i.link)));
  } catch (e) {
    return [];
  }
};

exports.getSearchPosts = runSearch;
exports.searchPosts = runSearch;
