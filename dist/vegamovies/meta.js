const BASE_URL = "https://vegamovies21.co.in";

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

function fixUrl(url) {
  if (!url) return "";
  const u = String(url).trim();
  if (u.startsWith("http")) return u;
  if (u.startsWith("//")) return "https:" + u;
  return BASE_URL + (u.startsWith("/") ? u : "/" + u);
}

function stripTags(html) {
  return decodeHtml(String(html || "").replace(/<[^>]+>/g, " "));
}

exports.getMeta = async function ({ link, signal }) {
  try {
    const res = await fetch(link, { signal });
    if (!res.ok) {
      return { title: "", synopsis: "", image: "", type: "movie", linkList: [] };
    }
    const html = await res.text();

    const titleMatch =
      html.match(/<h1[^>]*class="[^"]*entry-title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i) ||
      html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i);
    const title = titleMatch
      ? stripTags(titleMatch[1]).replace(/^Download\s+/i, "").replace(/\s*-\s*Vegamovies$/i, "").trim()
      : "";

    const imgMatch = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i);
    const image = imgMatch ? fixUrl(imgMatch[1]) : "";

    const synopsisMatch =
      html.match(/Movie-SYNOPSIS\/PLOT:[\s\S]*?<\/h3>\s*<p>([\s\S]*?)<\/p>/i) ||
      html.match(/<meta[^>]+property="og:description"[^>]+content="([^"]+)"/i);
    const synopsis = synopsisMatch ? stripTags(synopsisMatch[1]) : "";

    const imdbMatch = html.match(/src:\s*['"](tt\d+)['"]/i);
    const imdbId = imdbMatch ? imdbMatch[1] : "";

    const isSeries = /season\s*\d+|all episodes|ep\s*[-–]?\s*\d+/i.test(title);
    const type = isSeries ? "series" : "movie";

    const linkList = [];
    const dlSectionMatch = html.match(/<div class="download-links-div">([\s\S]*?)<div id="reports">/i);
    const dlHtml = dlSectionMatch ? dlSectionMatch[1] : html;

    const h3Blocks = [...dlHtml.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/gi)].map((m) => m[1]);

    let currentQuality = "";
    for (const block of h3Blocks) {
      const aMatch = block.match(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
      if (aMatch) {
        const href = fixUrl(aMatch[1]);
        const btnText = stripTags(aMatch[2]);
        const sizeMatch = btnText.match(/\[([^\]]+)\]/);
        const sizeLabel = sizeMatch ? ` [${sizeMatch[1]}]` : "";
        const label = (currentQuality || "Download") + sizeLabel;

        if (href && !href.includes("vegamovies21.co.in")) {
          linkList.push({
            title: label.trim(),
            quality: currentQuality || "",
            directLinks: [
              {
                title: label.trim(),
                link: href,
                type,
              },
            ],
          });
        }
      } else {
        const txt = stripTags(block);
        if (txt && txt.length < 80) {
          currentQuality = txt;
        }
      }
    }

    return {
      title,
      synopsis,
      image,
      imdbId,
      type,
      linkList,
    };
  } catch (e) {
    return { title: "", synopsis: "", image: "", type: "movie", linkList: [] };
  }
};
