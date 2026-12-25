import { Post, ProviderContext } from "../types";
import { castleGet } from "./castleApi";

function mapItemToPost(item: any): Post | null {
  const movieId =
    item.movieId && String(item.movieId) !== "null" && String(item.movieId) !== "0"
      ? String(item.movieId)
      : String(item.id || item.redirectId || "");
  if (!movieId || movieId === "null") return null;

  const title = String(item.title || item.name || "Unknown").trim();
  const image =
    item.coverVerticalImage ||
    item.coverImage ||
    item.coverHorizontalImage ||
    "";
  return {
    title,
    link: movieId,
    image,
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
  try {
    if (filter === "home" || !filter) {
      const json = await castleGet(
        providerContext,
        "film-api/v0.1/category/home",
        {
          locationId: "1001",
          mode: "1",
          page: String(page),
          size: "30",
        },
        signal
      );
      const rows = Array.isArray(json?.data?.rows) ? json.data.rows : [];
      const seen = new Set<string>();
      const posts: Post[] = [];
      for (const row of rows) {
        const contents = Array.isArray(row?.contents) ? row.contents : [];
        for (const item of contents) {
          const post = mapItemToPost(item);
          if (post && !seen.has(post.link)) {
            seen.add(post.link);
            posts.push(post);
          }
        }
      }
      return posts;
    }

    const params: Record<string, string> = {
      mode: "0",
      page: String(page),
      size: "30",
    };

    if (filter.startsWith("type:")) {
      params["items[0].level"] = "1";
      params["items[0].value"] = filter.slice("type:".length);
    } else if (filter.startsWith("ott:")) {
      params["items[0].level"] = "8";
      params["items[0].value"] = filter.slice("ott:".length);
    }

    const json = await castleGet(
      providerContext,
      "film-api/v1.1.0/movie/getMovieBySearchCondition",
      params,
      signal
    );
    const rows = Array.isArray(json?.data?.rows) ? json.data.rows : [];
    return rows.map(mapItemToPost).filter((p: Post | null): p is Post => p !== null);
  } catch (err) {
    console.error("Castle getPosts error:", err);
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
  try {
    if (!searchQuery.trim()) return [];
    const json = await castleGet(
      providerContext,
      "film-api/v1.1.0/movie/searchByKeyword",
      {
        keyword: searchQuery.trim(),
        mode: "1",
        page: String(page),
        size: "30",
      },
      signal
    );
    const rows = Array.isArray(json?.data?.rows) ? json.data.rows : [];
    return rows.map(mapItemToPost).filter((p: Post | null): p is Post => p !== null);
  } catch (err) {
    console.error("Castle getSearchPosts error:", err);
    return [];
  }
};
