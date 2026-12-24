import { Post, ProviderContext } from "../types";

const BASE_URL = "https://hicine.one";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Referer: BASE_URL + "/",
};

interface HicineItem {
  id: string;
  src?: string;
  title?: string;
  full?: string;
  year?: number | null;
  kind?: string;
  poster?: string;
}

function mapItems(items: HicineItem[] = []): Post[] {
  const posts: Post[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);

    const title = (item.title || item.full || "").trim();
    if (!title) continue;

    posts.push({
      title,
      link: `${BASE_URL}/title/${item.id}`,
      image: item.poster || "",
    });
  }

  return posts;
}

export const getPosts = async function ({
  filter = "list:src=v&cat=latest",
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
    const { axios } = providerContext;
    let url: string;

    if (filter.startsWith("list:")) {
      url = `${BASE_URL}/hapi/list?${filter.slice(5)}&page=${page}`;
    } else if (filter.startsWith("browse:")) {
      url = `${BASE_URL}/hapi/browse?${filter.slice(7)}&page=${page}`;
    } else {
      url = `${BASE_URL}/hapi/list?src=v&cat=latest&page=${page}`;
    }

    const res = await axios.get(url, { headers, signal });
    return mapItems(res.data?.items);
  } catch (err: any) {
    console.error("Hicine getPosts error:", err?.message || err);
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
    const { axios } = providerContext;
    const q = encodeURIComponent(String(searchQuery || "").trim());
    if (!q) return [];

    const url = `${BASE_URL}/hapi/search?q=${q}&page=${page}`;
    const res = await axios.get(url, { headers, signal });
    return mapItems(res.data?.items);
  } catch (err: any) {
    console.error("Hicine getSearchPosts error:", err?.message || err);
    return [];
  }
};
