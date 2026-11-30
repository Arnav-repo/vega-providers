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

async function fetchMeta(params) {
  const { link, signal } = params || {};
  const targetUrl = cleanUrl(link || BASE_URL + "/");

  try {
    const res = await fetch(targetUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
        Referer: BASE_URL + "/",
      },
      signal,
    });

    const html = res.ok ? await res.text() : "";

    const h1Match =
      html.match(/<h1[^>]*class="[^"]*(?:single-post-title|entry-title)[^"]*"[^>]*>([\s\S]*?)<\/h1>/i) ||
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);

    let title = h1Match ? decodeHtml(h1Match[1]) : "XPrimeHub";
    title = title
      .replace(/\s*[-–|]\s*XprimeHub.*$/i, "")
      .replace(/\|\s*Free Download$/i, "")
      .trim() || "XPrimeHub";

    const ogImgMatch =
      html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i) ||
      html.match(/<img[^>]+(?:data-src|src)="([^"]+)"/i);
    const image = ogImgMatch ? cleanUrl(ogImgMatch[1]) : "";

    const plotMatch =
      html.match(/<div[^>]*class="[^"]*xp-plot-box[^"]*"[^>]*>([\s\S]*?)<\/div>/i) ||
      html.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i);
    const synopsis = plotMatch ? decodeHtml(plotMatch[1]) : title;

    const linkList = [];
    const seen = new Set();

    // Post page ke andar nexdrive / vcloud / download links dhoondhna
    const anchorRegex = /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = anchorRegex.exec(html)) !== null) {
      const href = cleanUrl(m[1]);
      const label = decodeHtml(m[2]) || "Download Link";
      if (!href || seen.has(href)) continue;

      if (
        /nexdrive|vcloud|fastdl|vegadrive|filebee|pixeldrain/i.test(href) ||
        /download|server|watch|cloud|drive/i.test(label)
      ) {
        seen.add(href);
        const quality =
          (title + " " + label).match(/\b(480p|720p|1080p|4K)\b/i)?.[1] ||
          "720p";

        linkList.push({
          title: label,
          quality,
          episodesLink: "",
          directLinks: [
            {
              title: label,
              link: href,
              type: "movie",
            },
          ],
        });
      }
    }

    // Agar linkList khali ho toh fallback link taaki Vega metadata valid maane
    if (!linkList.length) {
      linkList.push({
        title: "Open Source Link",
        quality: "720p",
        episodesLink: "",
        directLinks: [
          {
            title: "Server 1",
            link: targetUrl,
            type: "movie",
          },
        ],
      });
    }

    return {
      title,
      synopsis,
      image,
      imdbId: "",
      type: "movie",
      linkList,
    };
  } catch (e) {
    return {
      title: "XPrimeHub",
      synopsis: "",
      image: "",
      imdbId: "",
      type: "movie",
      linkList: [
        {
          title: "Fallback Link",
          quality: "720p",
          episodesLink: "",
          directLinks: [
            {
              title: "Server 1",
              link: targetUrl,
              type: "movie",
            },
          ],
        },
      ],
    };
  }
}

exports.getMeta = fetchMeta;
exports.meta = fetchMeta;
