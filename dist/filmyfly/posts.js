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
    const titleMatch = block.match(/<div class="row-title"[^>]*>([^<]+)<\/div>/);
    const imgMatch = block.match(/<img[^>]+src="([^"]+)"/);

    if (linkMatch && titleMatch) {
      const image = imgMatch ? cleanPosterUrl(imgMatch[1]) : "";

      posts.push({
        title: titleMatch[1].trim(),
        link: BASE_URL + linkMatch[1],
        image,
      });
    }
  }
  return posts;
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
    const url = `${BASE_URL}/search.html?search=${encodeURIComponent(searchQuery)}&page=${page || 1}`;
    const res = await fetch(url, { signal });
    const html = await res.text();
    return parsePosts(html);
  } catch (e) {
    return [];
  }
};
