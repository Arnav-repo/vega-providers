import { Info, ProviderContext } from "../types";

const BASE_URL = "https://www.pornhub.org";

function toAbsoluteUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("//")) return `https:${url}`;
  return `${BASE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

function extractFlashvars(html: string): any {
  const match = html.match(/var\s+flashvars_\d+\s*=\s*(\{[\s\S]*?\});\s*\n/);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  const { axios, cheerio, commonHeaders } = providerContext;
  const url = toAbsoluteUrl(link);

  try {
    let html = "";
    let $: ReturnType<ProviderContext["cheerio"]["load"]>;
    let flashvars: any = null;
    let image = "";

    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await axios.get(url, {
        headers: {
          ...commonHeaders,
          Referer: `${BASE_URL}/`,
        },
      });
      html = res.data;
      $ = cheerio.load(html);
      flashvars = extractFlashvars(html);
      image = toAbsoluteUrl(
        flashvars?.image_url ||
          $('meta[property="og:image"]').attr("content") ||
          $("#videoElementPoster").attr("src") ||
          "",
      );
      if (!/\/\/pix-(?:cdn77|cf)\.phncdn\.com\//i.test(image)) {
        break;
      }
    }

    const rawTitle =
      flashvars?.video_title ||
      $("h1.title span").first().text() ||
      $("h1").first().text() ||
      $('meta[property="og:title"]').attr("content") ||
      $("title").text() ||
      "Pornhub Video";
    const title = String(rawTitle)
      .replace(/\u00a0/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const synopsis =
      $('meta[property="og:description"]').attr("content") ||
      $('meta[name="description"]').attr("content") ||
      title;

    const tags: string[] = [];
    const seenTags = new Set<string>();
    $(".categoriesWrapper a.item, .tagsWrapper a.item").each((_, el) => {
      const t = $(el).text().trim();
      if (t && t !== "+" && !seenTags.has(t)) {
        seenTags.add(t);
        tags.push(t);
      }
    });

    const cast: string[] = [];
    const seenCast = new Set<string>();
    $(".pornstarsWrapper a.pstar-list-btn, .usernameWrap a").each((_, el) => {
      const name = $(el).text().trim();
      if (name && !seenCast.has(name)) {
        seenCast.add(name);
        cast.push(name);
      }
    });

    let maxHeight = 0;
    if (Array.isArray(flashvars?.mediaDefinitions)) {
      for (const def of flashvars.mediaDefinitions) {
        const h = Number(def?.height) || 0;
        if (h > maxHeight) maxHeight = h;
      }
    }
    const quality =
      maxHeight >= 2160
        ? "2160p"
        : maxHeight >= 1080
          ? "1080p"
          : maxHeight >= 720
            ? "720p"
            : flashvars?.isHD
              ? "720p"
              : "HD";

    return {
      title,
      image,
      synopsis: String(synopsis).trim(),
      imdbId: "",
      type: "movie",
      tags: tags.length > 0 ? tags.slice(0, 12) : undefined,
      cast: cast.length > 0 ? cast : undefined,
      webUrl: url,
      linkList: [
        {
          title: "Watch Video",
          quality,
          directLinks: [
            {
              title: "Play Video",
              link: url,
              type: "movie",
            },
          ],
        },
      ],
    };
  } catch (err) {
    console.error("pornhub getMeta error:", err);
    return {
      title: "",
      image: "",
      synopsis: "",
      imdbId: "",
      type: "movie",
      linkList: [],
    };
  }
};
