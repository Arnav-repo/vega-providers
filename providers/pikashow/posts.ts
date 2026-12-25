import { Post, ProviderContext } from "../types";
import { fetchSectionRaw } from "./pikashowApi";

function mapItemToPost(item: any, section: string, idx: number): Post | null {
  const title = String(item?.t || "").trim();
  if (!title) return null;
  const so =
    item?.so !== undefined && item?.so !== null && String(item.so) !== "null"
      ? String(item.so)
      : String(idx);
  const image = String(item?.c || "").trim();
  return {
    title,
    link: JSON.stringify({ section, so }),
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
    if (filter.startsWith("search:")) {
      return getSearchPosts({
        searchQuery: filter.slice("search:".length),
        page,
        providerValue: "pikashow",
        signal,
        providerContext,
      });
    }

    const section =
      filter === "bollywood" || filter === "series" ? filter : "hollywood";
    const arr = await fetchSectionRaw(providerContext, section, signal);
    const pageSize = 40;
    const start = (Math.max(1, page) - 1) * pageSize;
    const slice = arr.slice(start, start + pageSize);

    return slice
      .map((item, idx) => mapItemToPost(item, section, start + idx))
      .filter((p: Post | null): p is Post => p !== null);
  } catch (err) {
    console.error("PikaShow getPosts error:", err);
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
    const q = searchQuery.trim().toLowerCase();
    if (!q || page > 1) return [];

    const [series, bollywood, hollywood] = await Promise.all([
      fetchSectionRaw(providerContext, "series", signal).catch(() => []),
      fetchSectionRaw(providerContext, "bollywood", signal).catch(() => []),
      fetchSectionRaw(providerContext, "hollywood", signal).catch(() => []),
    ]);

    const matches: Post[] = [];
    const scan = (arr: any[], section: string) => {
      arr.forEach((item, idx) => {
        const title = String(item?.t || "").toLowerCase();
        const genres = String(item?.g || "").toLowerCase();
        if (title.includes(q) || genres.includes(q)) {
          const post = mapItemToPost(item, section, idx);
          if (post) matches.push(post);
        }
      });
    };

    scan(hollywood, "hollywood");
    scan(bollywood, "bollywood");
    scan(series, "series");

    return matches.slice(0, 50);
  } catch (err) {
    console.error("PikaShow getSearchPosts error:", err);
    return [];
  }
};
