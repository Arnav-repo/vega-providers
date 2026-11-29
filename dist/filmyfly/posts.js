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

function normalizeText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Movie ke naam se print/quality/language tags hata kar unique key banata hai
function getBaseMovieKey(title) {
  let clean = normalizeText(title)
    .replace(/\b(19|20)\d{2}\b/g, " ")
    .replace(
      /\b(bollywood|hollywood|south|hindi|tamil|telugu|malayalam|kannada|punjabi|bhojpuri|dubbed|movie|movies|film|web|series|hd|esub|predvd|pre|dvd|dvdscr|cam|hqcam|webrip|bluray|brrip|480p|720p|1080p|2160p|4k|uncut)\b/g,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();
  return clean || normalizeText(title);
}

function dedupePosts(items, collapseVariants = false) {
  const out = [];
  const seenUrls = new Set();
  const seenKeys = new Set();

  for (const item of items || []) {
    if (!item || !item.link || !item.title) continue;
    const normUrl = item.link.replace(/\/+$/, "").toLowerCase();
    const key = collapseVariants ? getBaseMovieKey(item.title) : normalizeText(item.title);

    if (!key || seenUrls.has(normUrl) || seenKeys.has(key)) continue;

    seenUrls.add(normUrl);
    seenKeys.add(key);
    out.push({
      title: item.title.replace(/\s+/g, " ").trim(),
      link: item.link.trim(),
      image: item.image || "",
    });
  }
  return out;
}

function parsePosts(html, collapseVariants = false) {
  const raw = [];
  const blocks = String(html || "").split('<div class="A10">').slice(1);

  for (const block of blocks) {
    const linkMatch = block.match(/href="(\/movie\/[^"]+)"/);
    const titleMatch = block.match(/<div class="row-title"[^>]*>([\s\S]*?)<\/div>/);
    const imgMatch = block.match(/<img[^>]+src="([^"]+)"/);

    if (linkMatch && titleMatch) {
      const cleanTitle = titleMatch[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      const image = imgMatch ? cleanPosterUrl(imgMatch[1]) : "";
      raw.push({
        title: cleanTitle,
        link: BASE_URL + linkMatch[1],
        image,
      });
    }
  }

  return dedupePosts(raw, collapseVariants);
}

function filterByQuery(posts, query) {
  const normQuery = normalizeText(query);
  const words = normQuery.split(" ").filter((w) => w.length > 1);
  if (!normQuery) return [];

  const scored = [];
  for (const post of dedupePosts(posts, true)) {
    const normTitle = normalizeText(post.title);
    let score = 0;

    if (normTitle.includes(normQuery)) {
      score += 100;
    }

    let matchedWords = 0;
    for (const w of words) {
      if (normTitle.includes(w)) {
        matchedWords += 1;
        score += 20;
      }
    }

    if (words.length > 0 && matchedWords === 0 && !normTitle.includes(normQuery)) {
      continue;
    }

    if (score > 0) {
      scored.push({ post, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.post);
}

async function runSearch(params) {
  const { searchQuery, query, page, signal } = params || {};
  const q = String(searchQuery || query || "").trim();
  if (!q) return [];

  try {
    const p = page || 1;
    const searchUrl = `${BASE_URL}/search.html?search=${encodeURIComponent(q)}&page=${p}`;
    const res = await fetch(searchUrl, { signal });
    const html = await res.text();
    const directParsed = parsePosts(html, true);

    if (directParsed.length > 0) {
      const filtered = filterByQuery(directParsed, q);
      return filtered.length > 0 ? filtered : directParsed;
    }

    const pages = [
      `${BASE_URL}/`,
      `${BASE_URL}/?page=2`,
      `${BASE_URL}/movie-category/1/Bollywood-Hindi-Movies.html`,
      `${BASE_URL}/movie-category/21/South-Hindi-Dubbed-Movie.html`,
      `${BASE_URL}/movie-category/4/Hollywood-Hindi-Movies.html`,
      `${BASE_URL}/movie-category/42/Web-Series.html`,
    ];

    const pool = [];
    for (const url of pages) {
      const r = await fetch(url, { signal });
      const h = await r.text();
      pool.push(...parsePosts(h, true));
    }

    return filterByQuery(pool, q);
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
    let url = filter ? `${BASE_URL}${filter}` : `${BASE_URL}/`;
    if (page && page > 1) {
      url += (url.includes("?") ? "&" : "?") + `page=${page}`;
    }
    const res = await fetch(url, { signal });
    const html = await res.text();
    return parsePosts(html, false);
  } catch (e) {
    return [];
  }
};

exports.getSearchPosts = runSearch;
exports.searchPosts = runSearch;
