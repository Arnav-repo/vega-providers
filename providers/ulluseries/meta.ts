import { Info, ProviderContext } from "../types";

const BASE_URL = "https://ulluseries.net";

function toAbsoluteUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("//")) return `https:${url}`;
  return `${BASE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

function extractEpisodeNumber(title: string): number {
  const match = title.match(/(?:episode|ep\.?)\s*(\d+)/i);
  if (match) return parseInt(match[1], 10);
  const numMatch = title.match(/(\d+)\s*$/);
  if (numMatch) return parseInt(numMatch[1], 10);
  return Number.MAX_SAFE_INTEGER;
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
    const res = await axios.get(url, {
      headers: {
        ...commonHeaders,
        Referer: `${BASE_URL}/`,
      },
    });
    const html: string = res.data;
    const $ = cheerio.load(html);

    const rawTitle =
      $("h1").first().text() ||
      $('meta[property="og:title"]').attr("content") ||
      $("title").text() ||
      "UlluSeries Video";
    const pageTitle = String(rawTitle)
      .replace(/\u00a0/g, " ")
      .replace(/\s+/g, " ")
      .replace(/^Watch\s+/i, "")
      .replace(/\s*(?:Web Series\s*)?»\s*ULLUSeries$/i, "")
      .trim();

    const image = toAbsoluteUrl(
      $('meta[property="og:image"]').attr("content") ||
        $("video#my-video, video").first().attr("poster") ||
        "",
    );

    const synopsis =
      $('meta[property="og:description"]').attr("content") ||
      $('meta[name="description"]').attr("content") ||
      pageTitle;

    const tags: string[] = [];
    const seenTags = new Set<string>();
    $('a[href*="/category/"], a[href*="/tag/"]').each((_, el) => {
      const t = $(el).text().replace(/\s+/g, " ").trim();
      if (t && t !== "More Videos" && !seenTags.has(t)) {
        seenTags.add(t);
        tags.push(t);
      }
    });

    const cast: string[] = [];
    const seenCast = new Set<string>();
    $('a[href*="/model/"]').each((_, el) => {
      const name = $(el).text().replace(/\s+/g, " ").trim();
      if (name && name !== "Models" && !seenCast.has(name)) {
        seenCast.add(name);
        cast.push(name);
      }
    });

    const seriesLinkEl = $('a[href*="/series/"]').first();
    const seriesTitle = seriesLinkEl.text().replace(/\s+/g, " ").trim();

    // Collect current episode + any sibling episodes in `.series-episodes`
    const episodesMap = new Map<string, { title: string; link: string }>();
    const addEpisode = (epTitle: string, epLink: string) => {
      const absLink = toAbsoluteUrl(epLink);
      if (!absLink) return;
      const normalizedKey = absLink.replace(/\/+$/, "");
      if (!episodesMap.has(normalizedKey)) {
        episodesMap.set(normalizedKey, {
          title: epTitle.replace(/\s+/g, " ").trim() || "Episode",
          link: absLink,
        });
      }
    };

    $(".series-episodes a, .episodes-grid a").each((_, el) => {
      const $el = $(el);
      const epHref = $el.attr("href") || "";
      if (!epHref || epHref.includes("/series/")) return;
      const epTitle =
        $el.find("h2.vtitle, .vtitle, .episode-title").first().text() ||
        $el.attr("title") ||
        $el.find("img").attr("alt") ||
        $el.text() ||
        "";
      if (epTitle) {
        addEpisode(epTitle, epHref);
      }
    });

    if (episodesMap.size > 0) {
      // Include the current page's episode as well
      addEpisode(pageTitle, url);
      const sortedEpisodes = Array.from(episodesMap.values()).sort((a, b) => {
        const numA = extractEpisodeNumber(a.title);
        const numB = extractEpisodeNumber(b.title);
        if (numA !== numB) return numA - numB;
        return a.title.localeCompare(b.title);
      });

      return {
        title: seriesTitle || pageTitle,
        image,
        synopsis: String(synopsis).trim(),
        imdbId: "",
        type: "series",
        tags: tags.length > 0 ? tags.slice(0, 12) : undefined,
        cast: cast.length > 0 ? cast : undefined,
        webUrl: url,
        linkList: [
          {
            title: seriesTitle || "Episodes",
            directLinks: sortedEpisodes.map((ep) => ({
              title: ep.title,
              link: ep.link,
              type: "series",
            })),
          },
        ],
      };
    }

    return {
      title: pageTitle,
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
          quality: "HD",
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
    console.error("ulluseries getMeta error:", err);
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
