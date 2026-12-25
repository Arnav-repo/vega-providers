import { Post, ProviderContext } from "../types";
import {
  ARETHA_NETFLIX_BASE,
  getNehflixConfig,
  getPosterUrl,
} from "./api";

interface ArethaItem {
  netflixId?: string;
  id?: string;
  posterurl?: string;
  title?: string;
}

interface ArethaCategory {
  categoryName?: string;
  genreCode?: number | string | null;
  items?: ArethaItem[];
}

export const getPosts = async function ({
  filter,
  page,
  providerValue,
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
      if (page > 1) return [];
      const genreId = filter.slice("genre:".length);
      const res = await axios.get(`${ARETHA_NETFLIX_BASE}/home-categories`, {
        signal,
        timeout: 10000,
      });
      const categories: ArethaCategory[] = Array.isArray(res.data?.data)
        ? res.data.data
        : [];
      const matched = categories.find(
        (c) => String(c.genreCode ?? "") === genreId
      );
      return mapArethaItems(matched?.items || []);
    }

    if (filter === "explore") {
      const res = await axios.get(
        `${ARETHA_NETFLIX_BASE}/explore?page=${page}`,
        { signal, timeout: 10000 }
      );
      const categories: ArethaCategory[] = Array.isArray(res.data?.data)
        ? res.data.data
        : [];
      const seen = new Set<string>();
      const allItems: ArethaItem[] = [];
      for (const cat of categories) {
        for (const item of cat.items || []) {
          const id = item.netflixId || item.id;
          if (id && !seen.has(id)) {
            seen.add(id);
            allItems.push(item);
          }
        }
      }
      return mapArethaItems(allItems);
    }

    if (page > 1) return [];

    const endpoint =
      filter && !filter.includes("/") ? filter : "home-categories";
    const res = await axios.get(`${ARETHA_NETFLIX_BASE}/${endpoint}`, {
      signal,
      timeout: 10000,
    });
    const categories: ArethaCategory[] = Array.isArray(res.data?.data)
      ? res.data.data
      : [];

    const seen = new Set<string>();
    const allItems: ArethaItem[] = [];
    for (const cat of categories) {
      for (const item of cat.items || []) {
        const id = item.netflixId || item.id;
        if (id && !seen.has(id)) {
          seen.add(id);
          allItems.push(item);
        }
      }
    }
    return mapArethaItems(allItems);
  } catch (err) {
    console.error("nehflix getPosts error:", err);
    return [];
  }
};

function mapArethaItems(items: ArethaItem[]): Post[] {
  const posts: Post[] = [];
  for (const item of items) {
    const id = item.netflixId || item.id || "";
    const title = item.title || "";
    if (!id || !title) continue;
    const image = item.posterurl || getPosterUrl(id);
    posts.push({
      title,
      link: `${id}||${encodeURIComponent(title)}|${encodeURIComponent(image)}`,
      image,
    });
  }
  return posts;
}

export const getSearchPosts = async function ({
  searchQuery,
  page,
  providerValue,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  if (page > 1 || !searchQuery.trim()) return [];
  const { axios } = providerContext;

  try {
    const { baseUrl, headers } = await getNehflixConfig(providerContext);
    const t = Math.floor(Date.now() / 1000);
    const res = await axios.get(
      `${baseUrl}/search.php?s=${encodeURIComponent(searchQuery.trim())}&t=${t}`,
      { headers, signal, timeout: 10000 }
    );
    const results = Array.isArray(res.data?.searchResult)
      ? res.data.searchResult
      : [];

    return results
      .filter((r: any) => r?.id && r?.t)
      .map((r: any) => {
        const id = String(r.id);
        const title = String(r.t);
        const image = getPosterUrl(id);
        return {
          title,
          link: `${id}||${encodeURIComponent(title)}|${encodeURIComponent(image)}`,
          image,
        };
      });
  } catch (err) {
    console.error("nehflix getSearchPosts error:", err);
    return [];
  }
};
