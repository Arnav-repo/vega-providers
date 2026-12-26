import { Post, ProviderContext } from "../types";
import {
  cleanText,
  cleanTitle,
  extractQualityLabel,
  getBaseUrl,
  getHeaders,
  resolveUrl,
} from "./common";

interface SearchHitDocument {
  post_title?: string;
  permalink?: string;
  post_thumbnail?: string;
}

interface SearchApiResponse {
  found?: number;
  hits?: Array<{ document?: SearchHitDocument }>;
}

function pickImageUrl(
  imgEl: any,
  baseUrl: string,
): string {
  const candidates = [
    imgEl.attr("data-src"),
    imgEl.attr("data-lazy-src"),
    imgEl.attr("data-original"),
    imgEl.attr("src"),
  ];
  for (const raw of candidates) {
    const resolved = resolveUrl(raw || "", baseUrl);
    if (resolved) return resolved;
  }
  return "";
}

export function parsePosts(
  html: string,
  cheerio: ProviderContext["cheerio"],
  baseUrl: string,
): Post[] {
  const $ = cheerio.load(html);
  const posts: Post[] = [];
  const seen = new Set<string>();

  const articles =
    $(".generate-columns-container article").length > 0
      ? $(".generate-columns-container article")
      : $("article");

  articles.each((_, el) => {
    const $el = $(el);
    const titleEl = $el.find("h2.entry-title a, h3.entry-title a").first();
    const rawLink = titleEl.attr("href")?.trim() || "";
    const link = resolveUrl(rawLink, baseUrl);
    const title = cleanTitle(titleEl.text());

    if (!link || !title || seen.has(link)) return;
    seen.add(link);

    const imgEl = $el.find(".post-image img, img").first();
    const image = pickImageUrl(imgEl, baseUrl);
    const rawTag = cleanText($el.find(".poster-quality").first().text());
    const tag = rawTag || extractQualityLabel(title) || undefined;

    posts.push({
      title,
      link,
      image,
      ...(tag ? { tag } : {}),
    });
  });

  return posts;
}

export function parseSearchJson(
  data: SearchApiResponse,
  baseUrl: string,
): Post[] {
  const hits = Array.isArray(data?.hits) ? data.hits : [];
  const posts: Post[] = [];
  const seen = new Set<string>();

  for (const hit of hits) {
    const doc = hit?.document;
    if (!doc?.permalink || !doc?.post_title) continue;

    const link = resolveUrl(doc.permalink, baseUrl);
    const title = cleanTitle(doc.post_title);
    if (!link || !title || seen.has(link)) continue;
    seen.add(link);

    const image = resolveUrl(doc.post_thumbnail || "", baseUrl);
    const tag = extractQualityLabel(doc.post_title) || undefined;

    posts.push({
      title,
      link,
      image,
      ...(tag ? { tag } : {}),
    });
  }

  return posts;
}

export const getPosts = async function ({
  filter = "/",
  page = 1,
  signal,
  providerContext,
}: {
  filter?: string;
  page?: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const { axios, cheerio } = providerContext;
    const baseUrl = await getBaseUrl(providerContext);
    const safePage = Math.max(1, Number(page) || 1);

    let path = String(filter || "/").trim();
    if (!path.startsWith("/")) path = `/${path}`;
    if (!path.endsWith("/")) path += "/";

    const url =
      safePage > 1
        ? `${baseUrl}${path}page/${safePage}/`
        : `${baseUrl}${path}`;

    const res = await axios.get(url, {
      headers: getHeaders(providerContext, `${baseUrl}/`),
      signal,
      timeout: 15000,
    });

    const html = typeof res.data === "string" ? res.data : String(res.data || "");
    return parsePosts(html, cheerio, baseUrl);
  } catch (err: any) {
    console.error("XPrimeHub getPosts error:", err?.message || err);
    return [];
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page?: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    const { axios, cheerio } = providerContext;
    const trimmed = String(searchQuery || "").trim();
    if (!trimmed) return [];

    const baseUrl = await getBaseUrl(providerContext);
    const safePage = Math.max(1, Number(page) || 1);
    const encoded = encodeURIComponent(trimmed);
    const headers = getHeaders(providerContext, `${baseUrl}/`);

    // XPrimeHub serves search via its Typesense JSON proxy at /search.php
    try {
      const apiUrl = `${baseUrl}/search.php?q=${encoded}&page=${safePage}`;
      const apiRes = await axios.get(apiUrl, {
        headers: {
          ...headers,
          Accept: "application/json, text/plain, */*",
        },
        signal,
        timeout: 15000,
      });

      const payload =
        typeof apiRes.data === "string"
          ? JSON.parse(apiRes.data)
          : apiRes.data;
      if (payload && Array.isArray(payload.hits)) {
        return parseSearchJson(payload, baseUrl);
      }
    } catch {
      // Fall back to standard WordPress HTML search if search.php is unavailable
    }

    const htmlUrl =
      safePage > 1
        ? `${baseUrl}/page/${safePage}/?s=${encoded}`
        : `${baseUrl}/?s=${encoded}`;
    const res = await axios.get(htmlUrl, {
      headers,
      signal,
      timeout: 15000,
    });
    const html = typeof res.data === "string" ? res.data : String(res.data || "");
    return parsePosts(html, cheerio, baseUrl);
  } catch (err: any) {
    console.error("XPrimeHub getSearchPosts error:", err?.message || err);
    return [];
  }
};
