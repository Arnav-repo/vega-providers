import { Post, ProviderContext } from "../types";

const BASE_URL = "https://ulluseries.net";

function toAbsoluteUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("//")) return `https:${url}`;
  return `${BASE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

function buildPageUrl(baseTarget: string, pageNum: number): string {
  if (pageNum <= 1) return baseTarget;
  const [pathPart, queryPart] = baseTarget.split("?");
  const cleanPath = pathPart.replace(/\/+$/, "");
  const pagedPath = `${cleanPath}/page/${pageNum}/`;
  return queryPart ? `${pagedPath}?${queryPart}` : pagedPath;
}

function parsePostsFromHtml(
  html: string,
  cheerio: ProviderContext["cheerio"],
): Post[] {
  const $ = cheerio.load(html);
  const posts: Post[] = [];
  const seen = new Set<string>();

  $("a.video").each((_, el) => {
    const $el = $(el);
    const rawHref = $el.attr("href") || "";
    if (!rawHref) return;

    const link = toAbsoluteUrl(rawHref);
    if (!link || seen.has(link)) return;

    const imgEl = $el.find("img").first();
    const rawTitle =
      $el.find("h2.vtitle, .vtitle").first().text() ||
      $el.attr("title") ||
      imgEl.attr("alt") ||
      "";
    const title = rawTitle.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    if (!title) return;

    const rawImage =
      imgEl.attr("data-src") ||
      imgEl.attr("data-lazy-src") ||
      imgEl.attr("src") ||
      "";
    const image = toAbsoluteUrl(rawImage);
    if (!image || image.startsWith("data:")) return;

    seen.add(link);

    const duration = $el.find("span.time").first().text().trim();

    const post: Post = {
      title,
      link,
      image,
      aspectRatio: 16 / 9,
      ...(duration ? { tag: duration } : {}),
    };

    posts.push(post);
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

  const cleanFilter = (filter || "/").trim();
  let baseTarget = `${BASE_URL}/`;
  if (cleanFilter.startsWith("http")) {
    baseTarget = cleanFilter;
  } else if (cleanFilter !== "/" && cleanFilter !== "") {
    const normalized = cleanFilter.startsWith("/")
      ? cleanFilter
      : `/${cleanFilter}`;
    baseTarget = `${BASE_URL}${normalized}`;
  }

  const url = buildPageUrl(baseTarget, pageNum);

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
    console.error("ulluseries getPosts error:", err);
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
  const url = buildPageUrl(`${BASE_URL}/?s=${query}`, pageNum);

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
    console.error("ulluseries getSearchPosts error:", err);
    return [];
  }
};
