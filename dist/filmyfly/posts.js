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
  const blocks = html.split('<div class="A10">').slice(1);

  for (const block of blocks) {
    const linkMatch = block.match(/href="(\/movie\/[^"]+)"/);
    const titleMatch = block.match(/<div class="row-title"[^>]*>([\s\S]*?)<\/div>/);
    const imgMatch = block.match(/<img[^>]+src="([^"]+)"/);

    if (linkMatch && titleMatch) {
      const cleanTitle = titleMatch[1].replace(/<[^>]+>/g, "").trim();
      const image = imgMatch ? cleanPosterUrl(imgMatch[1]) : "";

      posts.push({
        title: cleanTitle,
        link: BASE_URL + linkMatch[1],
        image,
      });
    }
  }

  // Fallback agar search page par A10 block na ho
  if (posts.length === 0) {
    const seen = new Set();
    const linkMatches = [...html.matchAll(/href="(\/movie\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
    for (const m of linkMatches) {
      const href = m[1];
      if (seen.has(href)) continue;
      const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (text && text.length > 2) {
        seen.add(href);
        posts.push({
          title: text,
          link: BASE_URL + href,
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

exports.getPosts = async function ({ filter, page, signal }) {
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

exports.getSearchPosts = async function ({ searchQuery, page, signal }) {
  try {
    const q = (searchQuery || "").trim();
    if (!q) return [];

    const url = `${BASE_URL}/search.html?search=${encodeURIComponent(q)}&page=${page || 1}`;
    const res = await fetch(url, { signal });
    const html = await res.text();
    let results = parsePosts(html);

    if (results.length === 0) {
      const homeRes = await fetch(`${BASE_URL}/`, { signal });
      const homeHtml = await homeRes.text();
      results = filterByQuery(parsePosts(homeHtml), q);
    }

    return results;
  } catch (e) {
    return [];
  }
};
