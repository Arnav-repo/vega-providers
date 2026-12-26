import { Post, ProviderContext } from "../types";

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

function parsePostsFromHtml(
  html: string,
  cheerio: ProviderContext["cheerio"],
): Post[] {
  const posts: Post[] = [];
  const seen = new Set<string>();

  const initials = extractInitials(html);
  const thumbList: any[] =
    initials?.layoutPage?.videoListProps?.videoThumbProps ||
    initials?.searchResult?.videoThumbProps ||
    initials?.trendingVideoListComponent?.videoThumbProps ||
    [];

  for (const item of thumbList) {
    if (!item || !item.pageURL || !item.title) continue;
    const link = toAbsoluteUrl(item.pageURL);
    if (seen.has(link)) continue;
    seen.add(link);

    const image = toAbsoluteUrl(item.imageURL || item.thumbURL || "");
    if (!image) continue;

    const post: Post = {
      title: String(item.title).trim(),
      link,
      image,
      aspectRatio: 16 / 9,
    };

    if (item.trailerURL) {
      post.preview = {
        url: toAbsoluteUrl(item.trailerURL),
        type: "video",
      };
    }

    posts.push(post);
  }

  if (posts.length > 0) {
    return posts;
  }

  const $ = cheerio.load(html);
  $(".thumb-list__item").each((_, el) => {
    const anchor = $(el).find("a.video-thumb__image-container").first();
    const link = toAbsoluteUrl(anchor.attr("href") || "");
    const title = $(el).find(".video-thumb-info__name").first().text().trim();
    const imgEl = $(el).find("img.thumb-image-container__image").first();
    const image = toAbsoluteUrl(
      imgEl.attr("src") || imgEl.attr("data-src") || "",
    );

    if (title && link && image && !seen.has(link)) {
      seen.add(link);
      posts.push({
        title,
        link,
        image,
        aspectRatio: 16 / 9,
      });
    }
  });

  return posts;
}

export const getPosts = async function ({
  filter,
  page,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const { axios, cheerio, commonHeaders } = providerContext;
  const pageNum = page && page > 1 ? page : 1;

  let url = BASE_URL;
  const cleanFilter = (filter || "/").trim();
  if (cleanFilter === "/" || cleanFilter === "") {
    url = pageNum > 1 ? `${BASE_URL}/${pageNum}` : BASE_URL;
  } else if (cleanFilter.startsWith("http")) {
    url = cleanFilter;
  } else {
    const normalized = cleanFilter.startsWith("/")
      ? cleanFilter.replace(/\/+$/, "")
      : `/${cleanFilter.replace(/\/+$/, "")}`;
    url =
      pageNum > 1
        ? `${BASE_URL}${normalized}/${pageNum}`
        : `${BASE_URL}${normalized}`;
  }

  try {
    const res = await axios.get(url, {
      headers: {
        ...commonHeaders,
        Referer: `${BASE_URL}/`,
      },
      signal,
    });
    return parsePostsFromHtml(res.data, cheerio);
  } catch (err) {
    console.error("xhamster getPosts error:", err);
    return [];
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const { axios, cheerio, commonHeaders } = providerContext;
  const pageNum = page && page > 1 ? page : 1;
  const query = encodeURIComponent((searchQuery || "").trim());
  const url = `${BASE_URL}/search/${query}?page=${pageNum}`;

  try {
    const res = await axios.get(url, {
      headers: {
        ...commonHeaders,
        Referer: `${BASE_URL}/`,
      },
      signal,
    });
    return parsePostsFromHtml(res.data, cheerio);
  } catch (err) {
    console.error("xhamster getSearchPosts error:", err);
    return [];
  }
};
