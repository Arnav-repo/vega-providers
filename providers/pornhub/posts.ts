import { Post, ProviderContext } from "../types";

const BASE_URL = "https://www.pornhub.org";

function toAbsoluteUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("//")) return `https:${url}`;
  return `${BASE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

function appendPageParam(url: string, pageNum: number): string {
  if (pageNum <= 1) return url;
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}page=${pageNum}`;
}

function parsePostsFromHtml(
  html: string,
  cheerio: ProviderContext["cheerio"],
): Post[] {
  const $ = cheerio.load(html);
  const posts: Post[] = [];
  const seen = new Set<string>();

  $(
    "li.pcVideoListItem, li.videoblock, div.videoblock, div.videoWrapper, li.videoListItem, div.videoBox",
  ).each((_, el) => {
    const $el = $(el);
    const anchor = $el.find('a[href*="view_video.php"]').first();
    const rawHref = anchor.attr("href") || "";
    if (!rawHref) return;

    const link = toAbsoluteUrl(rawHref);
    if (!link || seen.has(link)) return;

    const titleEl = $el
      .find("a.thumbnailTitle, .title a, span.title a")
      .first();
    const rawTitle =
      anchor.attr("title") ||
      titleEl.attr("title") ||
      titleEl.text() ||
      anchor.text() ||
      "";
    const title = rawTitle.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    if (!title) return;

    const imgEl = $el.find("img").first();
    const rawImage =
      [
        imgEl.attr("data-src"),
        imgEl.attr("data-thumb_url"),
        imgEl.attr("data-mediumthumb"),
        imgEl.attr("data-path"),
        imgEl.attr("data-image"),
        imgEl.attr("src"),
        anchor.attr("data-poster"),
      ].find((val) => val && !val.startsWith("data:")) || "";
    const image = toAbsoluteUrl(rawImage);
    if (!image || image.startsWith("data:")) return;

    seen.add(link);

    const post: Post = {
      title,
      link,
      image,
      aspectRatio: 16 / 9,
    };

    const mediabook =
      imgEl.attr("data-mediabook") ||
      anchor.attr("data-webm") ||
      $el.find("[data-mediabook]").first().attr("data-mediabook") ||
      $el.find("[data-webm]").first().attr("data-webm") ||
      "";
    if (mediabook) {
      post.preview = {
        url: toAbsoluteUrl(mediabook),
        type: "video",
        headers: {
          Referer: `${BASE_URL}/`,
        },
      };
    }

    posts.push(post);
  });

  return posts;
}

function isHotlinkProtectedImage(url: string): boolean {
  return /\/\/pix-(?:cdn77|cf)\.phncdn\.com\//i.test(url);
}

async function fetchPostsWithAccessibleImages(
  url: string,
  axios: ProviderContext["axios"],
  cheerio: ProviderContext["cheerio"],
  commonHeaders: ProviderContext["commonHeaders"],
  signal?: AbortSignal,
): Promise<Post[]> {
  const maxAttempts = 5;
  let lastPosts: Post[] = [];

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (signal?.aborted) break;

    const res = await axios.get(url, {
      headers: {
        ...commonHeaders,
        Referer: `${BASE_URL}/`,
      },
      signal,
    });

    const posts = parsePostsFromHtml(res.data, cheerio);
    if (posts.length === 0) return posts;

    lastPosts = posts;
    const protectedCount = posts.filter((p) =>
      isHotlinkProtectedImage(p.image),
    ).length;
    if (protectedCount === 0) {
      return posts;
    }
  }

  return lastPosts;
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
  let baseTarget = BASE_URL;
  if (cleanFilter.startsWith("http")) {
    baseTarget = cleanFilter;
  } else if (cleanFilter !== "/" && cleanFilter !== "") {
    const normalized = cleanFilter.startsWith("/")
      ? cleanFilter
      : `/${cleanFilter}`;
    baseTarget = `${BASE_URL}${normalized}`;
  }

  const url = appendPageParam(baseTarget, pageNum);

  try {
    return await fetchPostsWithAccessibleImages(
      url,
      axios,
      cheerio,
      commonHeaders,
      signal,
    );
  } catch (err) {
    console.error("pornhub getPosts error:", err);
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
  const url = appendPageParam(`${BASE_URL}/video/search?search=${query}`, pageNum);

  try {
    return await fetchPostsWithAccessibleImages(
      url,
      axios,
      cheerio,
      commonHeaders,
      signal,
    );
  } catch (err) {
    console.error("pornhub getSearchPosts error:", err);
    return [];
  }
};
