import { Post, ProviderContext } from "../types";
import {
  BASE_URL,
  SEARCH_API,
  UA,
  cleanPosterUrl,
  decodeHtml,
  fetchWithVddos,
  resolveUrl,
} from "./common";

interface SearchApiItem {
  title?: string;
  foldern?: string;
  foid?: string;
  filmyfly?: string | number;
  poster?: string;
}

interface SearchApiResponse {
  page?: number;
  total_pages?: number;
  results?: SearchApiItem[];
}

function cleanTitle(raw: string): string {
  return decodeHtml(String(raw || "").replace(/<[^>]+>/g, " "))
    .replace(
      /\b(download|free\s+download|full\s+movie|filmyfly(?:\.[a-z]+)?|hd\s*480p|480p|720p|1080p|2160p|esub|hc-esub|web-dl|hdrip|bluray|hevc|x264|x265)\b/gi,
      "",
    )
    .replace(/[\[\]{}]/g, " ")
    .replace(/\(\s*\)/g, "")
    .replace(/\s*[-|:]\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function slug(title: string): string {
  const s = String(title || "")
    .replace(/[()]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .replace(/\s+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s !== "" ? s : "item";
}

function parsePostsFromHtml(html: string): Post[] {
  const posts: Post[] = [];
  const seen = new Set<string>();

  const isBadLink = (link: string) =>
    !link ||
    link === BASE_URL ||
    link === `${BASE_URL}/` ||
    /\/movie-category\/|\/page-cat\/|\/site-\d+\.html|\/search\.html|login\.html|policy\.html|dmca\.html|contact\.html|page-how-to-download|t\.me|telegram|whatsapp|javascript:|#$/i.test(
      link,
    );

  const addPost = (rawLink: string, rawTitle: string, rawImg: string) => {
    const link = resolveUrl(rawLink, BASE_URL);
    if (isBadLink(link) || seen.has(link.toLowerCase())) return;
    if (!link.startsWith(BASE_URL)) return;

    const title = cleanTitle(rawTitle);
    if (!title || title.length < 2) return;

    seen.add(link.toLowerCase());
    posts.push({
      title,
      link,
      image: cleanPosterUrl(rawImg),
    });
  };

  const anchorWithImg = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of String(html || "").matchAll(anchorWithImg)) {
    const href = m[1];
    const inner = m[2];
    const imgMatch = inner.match(
      /<img\b[^>]+(?:data-src|src)=["']([^"']+)["']/i,
    );
    if (!imgMatch) continue;

    const imgUrl = imgMatch[1];
    if (/logo|icon|banner|telegram|facebook|twitter/i.test(imgUrl)) continue;

    const altMatch = inner.match(/\balt=["']([^"']+)["']/i);
    const textContent = inner.replace(/<[^>]+>/g, " ").trim();
    const rawTitle =
      textContent.length >= 2 ? textContent : altMatch ? altMatch[1] : "";

    addPost(href, rawTitle, imgUrl);
  }

  if (posts.length === 0) {
    const pairRegex =
      /<img\b[^>]+(?:data-src|src)=["']([^"']+)["'][^>]*>[\s\S]{0,400}?<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    for (const m of String(html || "").matchAll(pairRegex)) {
      const imgUrl = m[1];
      if (/logo|icon|banner|telegram/i.test(imgUrl)) continue;
      addPost(m[2], m[3], imgUrl);
    }
  }

  return posts;
}

function buildPageUrl(filter: string, page: number): string {
  const p = Math.max(1, Number(page) || 1);
  let path = String(filter || "/").trim();
  if (!path.startsWith("http") && !path.startsWith("/")) path = "/" + path;

  if (p === 1) return resolveUrl(path, BASE_URL);
  const sep = path.includes("?") ? "&" : "?";
  return resolveUrl(`${path}${sep}page=${p}`, BASE_URL);
}

async function fetchSearchApiBase(
  signal?: AbortSignal,
  axiosInstance?: ProviderContext["axios"],
): Promise<string> {
  try {
    const { html } = await fetchWithVddos(
      `${BASE_URL}/search.html`,
      `${BASE_URL}/`,
      signal,
      axiosInstance,
    );
    const apiMatch = html.match(/var\s+API\s*=\s*["']([^"']+)["']/i);
    if (apiMatch && apiMatch[1]) {
      return apiMatch[1].replace(/\/+$/, "");
    }
  } catch {
    // Fallback to known API host
  }
  return SEARCH_API;
}

async function runSearch({
  searchQuery,
  query,
  page,
  signal,
  providerContext,
}: {
  searchQuery?: string;
  query?: string;
  page?: number;
  signal?: AbortSignal;
  providerContext?: ProviderContext;
}): Promise<Post[]> {
  const q = String(searchQuery || query || "").trim();
  if (!q) return [];
  const p = Math.max(1, Number(page) || 1);
  const axiosInstance = providerContext?.axios;

  const queryApi = async (apiBase: string): Promise<SearchApiResponse | null> => {
    const url = `${apiBase}/search?q=${encodeURIComponent(q)}&page=${p}&per_page=50`;
    const reqHeaders = {
      Accept: "application/json",
      "User-Agent": UA,
      Referer: `${BASE_URL}/`,
    };
    if (axiosInstance && typeof axiosInstance.get === "function") {
      const res = await axiosInstance.get(url, {
        headers: reqHeaders,
        signal,
        validateStatus: () => true,
      });
      if (res.status === 404) return { results: [] };
      if (res.status < 200 || res.status >= 300) return null;
      return (typeof res.data === "string"
        ? JSON.parse(res.data)
        : res.data) as SearchApiResponse;
    }
    const res = await fetch(url, {
      headers: reqHeaders,
      signal,
      credentials: "omit",
    });
    if (res.status === 404) return { results: [] };
    if (!res.ok) return null;
    return (await res.json()) as SearchApiResponse;
  };

  try {
    let data = await queryApi(SEARCH_API);
    if (!data) {
      const dynamicApi = await fetchSearchApiBase(signal, axiosInstance);
      if (dynamicApi !== SEARCH_API) {
        data = await queryApi(dynamicApi);
      }
    }

    const rows = data?.results || [];
    const seen = new Set<string>();
    const items: Post[] = [];

    for (const row of rows) {
      const id = String(row.filmyfly || "").trim();
      const rawTitle = String(row.title || "").trim();
      if (!id || !rawTitle) continue;

      const link = `${BASE_URL}/movie/${encodeURIComponent(id)}/${encodeURIComponent(slug(rawTitle))}.html`;
      if (seen.has(link.toLowerCase())) continue;
      seen.add(link.toLowerCase());

      const title = cleanTitle(rawTitle) || rawTitle;
      items.push({
        title,
        link,
        image: cleanPosterUrl(row.poster || ""),
      });
    }

    const ql = q.toLowerCase();
    items.sort((a, b) => {
      const aScore = a.title.toLowerCase().startsWith(ql)
        ? 0
        : a.title.toLowerCase().includes(ql)
          ? 1
          : 2;
      const bScore = b.title.toLowerCase().startsWith(ql)
        ? 0
        : b.title.toLowerCase().includes(ql)
          ? 1
          : 2;
      return aScore - bScore;
    });

    return items;
  } catch {
    return [];
  }
}

export const getPosts = async function (params: {
  filter?: string;
  page?: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext?: ProviderContext;
  searchQuery?: string;
  query?: string;
}): Promise<Post[]> {
  const { filter, page, signal, providerContext, searchQuery, query } =
    params || {};
  if (searchQuery || query) {
    return runSearch({ searchQuery, query, page, signal, providerContext });
  }

  try {
    const axiosInstance = providerContext?.axios;
    const p = Math.max(1, Number(page) || 1);
    const url = buildPageUrl(filter || "/", p);
    const { html } = await fetchWithVddos(
      url,
      `${BASE_URL}/`,
      signal,
      axiosInstance,
    );
    let items = parsePostsFromHtml(html);

    if (p > 1 && items.length > 0) {
      const { html: p1Html } = await fetchWithVddos(
        buildPageUrl(filter || "/", 1),
        `${BASE_URL}/`,
        signal,
        axiosInstance,
      );
      const p1Links = new Set(
        parsePostsFromHtml(p1Html).map((x) => x.link.toLowerCase()),
      );
      items = items.filter((x) => !p1Links.has(x.link.toLowerCase()));
    }

    return items;
  } catch {
    return [];
  }
};

export const getSearchPosts = runSearch;
export const searchPosts = runSearch;
