import { Info, ProviderContext } from "../types";

const BASE_URL = "https://xhamster.com";

function toAbsoluteUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("//")) return `https:${url}`;
  return `${BASE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

function extractInitials(html: string): any {
  const match = html.match(/window\.initials\s*=\s*(\{[\s\S]*?\});?\s*<\/script>/);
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
    const res = await axios.get(url, {
      headers: {
        ...commonHeaders,
        Referer: `${BASE_URL}/`,
      },
    });
    const html: string = res.data;
    const $ = cheerio.load(html);
    const initials = extractInitials(html);
    const videoModel = initials?.videoModel;

    const title =
      videoModel?.title ||
      $('meta[property="og:title"]').attr("content") ||
      $("h1").first().text().trim() ||
      $("title").text().trim() ||
      "xHamster Video";

    const image = toAbsoluteUrl(
      videoModel?.thumbURL ||
        $('meta[property="og:image"]').attr("content") ||
        "",
    );

    const synopsis =
      videoModel?.description ||
      $('meta[property="og:description"]').attr("content") ||
      title;

    const tags: string[] = [];
    const rawTags = initials?.videoTagsComponent?.tags;
    if (Array.isArray(rawTags)) {
      for (const t of rawTags) {
        if (t?.name) tags.push(String(t.name));
      }
    }

    const cast: string[] = [];
    if (videoModel?.author?.name) {
      cast.push(String(videoModel.author.name));
    }
    if (videoModel?.channelModel?.name) {
      cast.push(String(videoModel.channelModel.name));
    }

    const quality = videoModel?.isUHD
      ? "2160p"
      : videoModel?.isFHD
        ? "1080p"
        : videoModel?.isHD
          ? "720p"
          : "HD";

    return {
      title: String(title).trim(),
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
    console.error("xhamster getMeta error:", err);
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
