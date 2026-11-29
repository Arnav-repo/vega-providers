const BASE_URL = "https://filmyfly.haus";
const DEBUG = false; // true karoge to console me parsed titles dikhenge

// ---------- Helpers ----------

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

function normUrl(link) {
  return String(link || "").trim().replace(/\/+$/, "").toLowerCase();
}

// Year rakha hai taaki Housefull 2010 / Housefull 2012 alag rahein
function getBaseMovieKey(title) {
  const norm = normalizeText(title);
  const year = (norm.match(/\b(19|20)\d{2}\b/) || [""])[0];
  const clean = norm
    .replace(/\b(19|20)\d{2}\b/g, " ")
    .replace(
      /\b(bollywood|hollywood|south|hindi|tamil|telugu|malayalam|kannada|punjabi|bhojpuri|dubbed|movie|movies|film|web|series|hd|esub|predvd|pre|dvd|dvdscr|cam|hqcam|webrip|bluray|brrip|480p|720p|1080p|2160p|4k|uncut)\b/g,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();
  return ((clean || norm) + " " + year).trim();
}

function dedupePosts(items, collapseVariants = false) {
  const out = [];
  const seenUrls = new Set();
  const seenKeys = new Set();

  for (const item of items || []) {
    if (!item || !item.link || !item.title) continue;
    const u = normUrl(item.link);
    const key = collapseVariants ? getBaseMovieKey(item.title) : normalizeText(item.title);

    if (!key || seenUrls.has(u) || seenKeys.has(key)) continue;

    seenUrls.add(u);
    seenKeys.add(key);
    out.push({
      title: item.title.replace(/\s+/g, " ").trim(),
      link: item.link.trim(),
      image: item.image || "",
    });
  }
  return out;
}

// Pehle aaye hue links hata deta hai (pagination repeat rokne ke liye)
function removeSeen(current, ...previousLists) {
  const seen = new Set(previousLists.flat().map((i) => normUrl(i.link)));
  return (current || []).filter((i) => !seen.has(normUrl(i.link)));
}

// ---------- Parsing ----------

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

// ---------- Search filtering ----------

const STOP = new Set(["the", "of", "a", "an", "and", "in", "full", "download"]);

function filterByQuery(posts, query) {
  const normQuery = normalizeText(query);
  if (!normQuery) return [];

  let words = normQuery.split(" ").filter((w) => w.length > 1 && !STOP.has(w));
  if (!words.length) words = [normQuery];
  const need = words.length <= 2 ? words.length : Math.ceil(words.length * 0.6);

  const scored = [];
  for (const post of dedupePosts(posts, false)) {
    const t = normalizeText(post.title);
    const phrase = t.includes(normQuery);
    let matched = 0;
    for (const w of words) if (t.includes(w)) matched++;

    if (!phrase && matched < need) continue;
    scored.push({ post, score: (phrase ? 100 : 0) + matched * 20 });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.post);
}

// ---------- Network ----------

async function fetchHtml(url, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error("HTTP " + res.status + " for " + url);
  return await res.text();
}

// ---------- Search ----------

async function runSearch(params) {
  const { searchQuery, query, page, signal } = params || {};
  const q = String(searchQuery || query || "").trim();
  if (!q) return [];
  const p = Number(page || 1);

  const fetchSearchPage = async (pg) => {
    const html = await fetchHtml(
      `${BASE_URL}/search.html?search=${encodeURIComponent(q)}&page=${pg}`,
      signal
    );
    const parsed = parsePosts(html, false);
    if (DEBUG) console.log("[search]", q, "page", pg, parsed.map((x) => x.title));
    return filterByQuery(parsed, q);
  };

  try {
    let results = await fetchSearchPage(p);

    // Fallback sirf page 1 par, aur sirf filtered results (unfiltered kabhi nahi)
    if (p === 1 && results.length === 0) {
      const pages = [
        `${BASE_URL}/`,
        `${BASE_URL}/movie-category/1/Bollywood-Hindi-Movies.html`,
        `${BASE_URL}/movie-category/21/South-Hindi-Dubbed-Movie.html`,
        `${BASE_URL}/movie-category/4/Hollywood-Hindi-Movies.html`,
        `${BASE_URL}/movie-category/42/Web-Series.html`,
      ];
      const htmls = await Promise.all(
        pages.map((u) => fetchHtml(u, signal).catch(() => ""))
      );
      results = filterByQuery(htmls.flatMap((h) => parsePosts(h, false)), q);
    }

    // Page 1 aur previous page se repeat hatao
    if (p > 1) {
      const [first, prev] = await Promise.all([
        fetchSearchPage(1).catch(() => []),
        p > 2 ? fetchSearchPage(p - 1).catch(() => []) : Promise.resolve([]),
      ]);
      results = removeSeen(results, first, prev);
    }

    return results;
  } catch (e) {
    if (DEBUG) console.log("[search error]", e);
    return [];
  }
}

// ---------- Exports ----------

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

    const items = parsePosts(await fetchHtml(pageUrl(p), signal), false);

    if (p > 1) {
      const [first, prev] = await Promise.all([
        fetchHtml(pageUrl(1), signal).then((h) => parsePosts(h, false)).catch(() => []),
        p > 2
          ? fetchHtml(pageUrl(p - 1), signal).then((h) => parsePosts(h, false)).catch(() => [])
          : Promise.resolve([]),
      ]);
      return removeSeen(items, first, prev);
    }

    return items;
  } catch (e) {
    if (DEBUG) console.log("[getPosts error]", e);
    return [];
  }
};

exports.getSearchPosts = runSearch;
exports.searchPosts = runSearch;
