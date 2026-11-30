const BASE_URL = "https://xprimehub.pics";

function decodeHtml(str) {
  return String(str || "")
    .replace(/&#8211;|&ndash;/g, "-")
    .replace(/&#8217;|&rsquo;/g, "'")
    .replace(/&#038;|&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanUrl(rawUrl) {
  if (!rawUrl) return "";
  let url = String(rawUrl).trim();
  if (url.startsWith("//")) url = "https:" + url;
  else if (url.startsWith("/")) url = BASE_URL + url;
  return url;
}

exports.getMeta = async function ({ link, signal }) {
  try {
    const targetUrl = cleanUrl(link);
    const res = await fetch(targetUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
        Referer: BASE_URL + "/",
      },
      signal,
    });

    const html = await res.text();

    const titleMatch =
      html.match(/<h1[^>]*class="[^"]*(?:single-post-title|entry-title)[^"]*"[^>]*>([\s\S]*?)<\/h1>/i) ||
      html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) ||
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);

    const imgMatch =
      html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i) ||
      html.match(/<img[^>]+(?:data-src|data-lazy-src|src)="([^"]+)"/i);

    const descMatch =
      html.match(/<div[^>]*class="[^"]*xp-plot-box[^"]*"[^>]*>([\s\S]*?)<\/div>/i) ||
      html.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i);

    let title = titleMatch ? decodeHtml(titleMatch[1]) : "";
    title = title
      .replace(/\s*[-–|]\s*XprimeHub.*$/i, "")
      .replace(/\|\s*Free Download$/i, "")
      .trim();

    const image = imgMatch ? cleanUrl(imgMatch[1]) : "";
    const synopsis = descMatch ? decodeHtml(descMatch[1]) : "";

    const directLinks = [];
    const seen = new Set();

    const anchorRegex = /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = anchorRegex.exec(html)) !== null) {
      const href = cleanUrl(m[1]);
      const label = decodeHtml(m[2]) || "Download Link";
      if (!href || seen.has(href)) continue;

      if (/nexdrive|vcloud|fastdl|vegadrive|filebee|pixeldrain/i.test(href)) {
        seen.add(href);
        directLinks.push({
          title: label,
          link: href,
        });
      }
    }

    const linkList = [];
    if (directLinks.length) {
      linkList.push({
        title: title || "Download / Stream Links",
        directLinks,
      });
    }

    return {
      title,
      synopsis,
      image,
      type:
        title.toLowerCase().includes("season") ||
        /\bs0\d\b/i.test(title)
          ? "series"
          : "movie",
      linkList,
    };
  } catch (e) {
    return {
      title: "",
      synopsis: "",
      image: "",
      type: "movie",
      linkList: [],
    };
  }
};
