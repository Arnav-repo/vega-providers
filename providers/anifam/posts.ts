import { Post, ProviderContext } from "../types";

const BASE_URL = "https://anifam.net";

const API_HEADERS = {
  accept: "application/json",
  "x-app-version": "20",
  "x-app-platform": "android",
  "user-agent": "okhttp/4.12.0",
};

function fullUrl(path?: string | null): string {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  return `${BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

function mapAnimeToPost(item: any): Post {
  const title =
    item.title?.trim() ||
    item.name?.trim() ||
    item.title_jp?.trim() ||
    `Anime #${item.id}`;
  return {
    title,
    link: String(item.id),
    image: fullUrl(item.poster || item.banner),
  };
}

export const getPosts = async function ({
  filter,
  page = 1,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const { axios } = providerContext;
  try {
    if (filter.startsWith("genre:")) {
      const slug = filter.slice("genre:".length);
      const res = await axios.get(
        `${BASE_URL}/api/v1/app/browse?genre=${encodeURIComponent(slug)}&page=${page}`,
        {
          headers: API_HEADERS,
          signal,
        }
      );
      const items = Array.isArray(res.data?.data) ? res.data.data : [];
      return items.map(mapAnimeToPost);
    }

    const homeKey = filter.startsWith("home:")
      ? filter.slice("home:".length)
      : "trending";

    if (page <= 1) {
      const res = await axios.get(`${BASE_URL}/api/v1/app/home`, {
        headers: API_HEADERS,
        signal,
      });
      const items = Array.isArray(res.data?.[homeKey])
        ? res.data[homeKey]
        : Array.isArray(res.data?.trending)
          ? res.data.trending
          : [];
      return items.map(mapAnimeToPost);
    }

    const qp: string[] = [`page=${page}`];
    if (homeKey === "trending" || homeKey === "most_popular") {
      qp.push("sort=popular");
    } else if (homeKey === "new_releases") {
      qp.push("sort=recent");
    } else if (homeKey === "top_airing") {
      qp.push("status=airing", "sort=popular");
    } else if (homeKey === "completed") {
      qp.push("status=completed", "sort=popular");
    } else if (homeKey === "top_movies") {
      qp.push("type=movie", "sort=popular");
    }

    const res = await axios.get(
      `${BASE_URL}/api/v1/app/browse?${qp.join("&")}`,
      {
        headers: API_HEADERS,
        signal,
      }
    );
    const items = Array.isArray(res.data?.data) ? res.data.data : [];
    return items.map(mapAnimeToPost);
  } catch (err) {
    console.error("AniFam getPosts error:", err);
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
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const { axios } = providerContext;
  try {
    const res = await axios.get(
      `${BASE_URL}/api/v1/app/search?q=${encodeURIComponent(searchQuery)}&page=${page}`,
      {
        headers: API_HEADERS,
        signal,
      }
    );
    const items = Array.isArray(res.data?.data) ? res.data.data : [];
    return items.map(mapAnimeToPost);
  } catch (err) {
    console.error("AniFam getSearchPosts error:", err);
    return [];
  }
};
