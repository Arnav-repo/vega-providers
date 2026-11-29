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

function parsePosts(html) {
  const posts = [];
  const seenLinks = new Set();
  const seenTitles = new Set();
  const blocks = html.split('<div class="A10">').slice(1);

  for (const block of blocks) {
    const linkMatch = block.match(/href="(\/movie\/[^"]+)"/);
    const titleMatch = block.match(/<div class="row-title"[^>]*>([\s\S]*?)<\/div>/);
    const imgMatch = block.match(/<img[^>]+src="([^"]+)"/);

    if (linkMatch && titleMatch) {
      const cleanTitle = titleMatch[1].replace(/<[^>]+>/g, "").trim();
      const fullLink = BASE_URL + linkMatch[1];
      const titleKey = cleanTitle.toLowerCase();

      if (seenLinks.has(fullLink) || seenTitles.has(titleKey)) continue;
      seenLinks.add(fullLink);
      seenTitles.add(titleKey);

      const image = imgMatch ? cleanPosterUrl(imgMatch[1]) : "";

      posts.push({
        title: cleanTitle,
        link: fullLink,
        image,
      });
    }
  }

  if (posts.length === 0) {
    const linkMatches = [...html.matchAll(/href="(\/movie\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
    for (const m of linkMatches) {
      const href = m[1];
      const fullLink = BASE_URL + href;
      const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      const titleKey = text.toLowerCase();

      if (text && text.length > 2 && !seenLinks.has(fullLink) && !seenTitles.has(titleKey)) {
        seenLinks.add(fullLink);
        seenTitles.add(titleKey);
        posts.push({
          title: text,
          link: fullLink,
          image: "",
        });
      }
    }
  }

  return posts;
}

function filterByQuery(posts, query) {
  const words = String(query || "")
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return posts;

  return posts.filter((p) => {
    const hay = (p.title || "").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

async function runSearch(params) {
  const { searchQuery, query, page, signal } = params || {};
  const q = String(searchQuery || query || "").trim();
  if (!q) return [];

  try {
    const p = page || 1;
    const urls = [
      `${BASE_URL}/search.html?search=${encodeURIComponent(q)}&page=${p}`,
      `${BASE_URL}/search.html?q=${encodeURIComponent(q)}&page=${p}`,
    ];

    for (const url of urls) {
      const res = await fetch(url, { signal });
      const html = await res.text();
      const parsed = parsePosts(html);
      if (parsed.length > 0) return filterByQuery(parsed, q);
    }

    const sources = [
      `${BASE_URL}/`,
      `${BASE_URL}/movie-category/1/Bollywood-Hindi-Movies.html`,
      `${BASE_URL}/movie-category/21/South-Hindi-Dubbed-Movie.html`,
      `${BASE_URL}/movie-category/4/Hollywood-Hindi-Movies.html`,
      `${BASE_URL}/movie-category/42/Web-Series.html`,
    ];

    const collected = [];
    const seenLinks = new Set();

    for (const srcUrl of sources) {
      const res = await fetch(srcUrl, { signal });
      const html = await res.text();
      for (const item of parsePosts(html)) {
        if (!seenLinks.has(item.link)) {
          seenLinks.add(item.link);
          collected.push(item);
        }
      }
    }

    return filterByQuery(collected, q);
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
    return parsePosts(html);
  } catch (e) {
    return [];
  }
};

exports.getSearchPosts = runSearch;
exports.searchPosts = runSearch;
