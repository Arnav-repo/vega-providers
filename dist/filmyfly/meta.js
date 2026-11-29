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

exports.getMeta = async function ({ link, signal }) {
  try {
    const res = await fetch(link, { signal });
    const html = await res.text();

    const titleMatch = html.match(/<h2>([^<]+)<\/h2>/);
    const imgMatch = html.match(/class="movie-cover"[^>]+src="([^"]+)"/);
    const descMatch = html.match(/<strong>Description:<\/strong>\s*<span[^>]*>([^<]+)<\/span>/);
    const dlMatch = html.match(/<div class="dlbtn">\s*<a[^>]+href="([^"]+)"/);

    const title = titleMatch ? titleMatch[1].trim() : "";
    const image = imgMatch ? cleanPosterUrl(imgMatch[1]) : "";
    const synopsis = descMatch ? descMatch[1].trim() : "";
    const dlLink = dlMatch ? dlMatch[1] : "";

    const linkList = [];
    if (dlLink) {
      linkList.push({
        title: "Download / Stream Links",
        directLinks: [
          {
            title: "Fetch All Qualities (480p / 720p / 1080p)",
            link: `${dlLink}|${link}`,
          },
        ],
      });
    }

    return {
      title,
      synopsis,
      image,
      type: title.toLowerCase().includes("s0") || title.toLowerCase().includes("season") ? "series" : "movie",
      linkList,
    };
  } catch (e) {
    return { title: "", synopsis: "", image: "", type: "movie", linkList: [] };
  }
};
