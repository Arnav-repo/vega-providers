import { Post, ProviderContext } from "../types";
import { getNehflixPrimeConfig, getPvPosterUrl } from "./api";

const pvTitleCache = new Map<string, string>();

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
  if (page > 1) return [];
  const { axios } = providerContext;

  try {
    const { baseUrl, headers } = await getNehflixPrimeConfig(providerContext);
    const res = await axios.get(`${baseUrl}/pv/homepage.php`, {
      headers,
      signal,
      timeout: 10000,
    });
    const data = res.data || {};
    const postsList = Array.isArray(data.post) ? data.post : [];
    const sliderList = Array.isArray(data.slider) ? data.slider : [];

    const idSet = new Set<string>();
    const ids: string[] = [];

    if (!filter || filter === "all") {
      for (const s of sliderList) {
        if (s?.id && !idSet.has(String(s.id))) {
          idSet.add(String(s.id));
          ids.push(String(s.id));
        }
      }
      for (const cat of postsList) {
        const rawIds = typeof cat?.ids === "string" ? cat.ids.split(",") : [];
        for (const rawId of rawIds) {
          const clean = rawId.trim();
          if (clean && !idSet.has(clean)) {
            idSet.add(clean);
            ids.push(clean);
          }
        }
      }
    } else {
      const matched = postsList.find(
        (c: any) =>
          String(c?.cate || "").toLowerCase() === filter.toLowerCase()
      );
      const rawIds =
        typeof matched?.ids === "string" ? matched.ids.split(",") : [];
      for (const rawId of rawIds) {
        const clean = rawId.trim();
        if (clean && !idSet.has(clean)) {
          idSet.add(clean);
          ids.push(clean);
        }
      }
    }

    // Cap to first 40 items for fast catalog loading, and resolve titles in parallel
    const pageIds = ids.slice(0, 40);
    const missingTitleIds = pageIds.filter((id) => !pvTitleCache.has(id));
    if (missingTitleIds.length > 0) {
      const t = Math.floor(Date.now() / 1000);
      await Promise.all(
        missingTitleIds.map(async (id) => {
          try {
            const pRes = await axios.get(`${baseUrl}/pv/post.php?id=${id}&t=${t}`, {
              headers,
              signal,
              timeout: 5000,
            });
            if (pRes.data?.title) {
              pvTitleCache.set(id, String(pRes.data.title));
            }
          } catch {}
        })
      );
    }

    return pageIds.map((id) => {
      const title = pvTitleCache.get(id) || "";
      const image = getPvPosterUrl(id);
      return {
        title,
        link: `${id}|pv|${encodeURIComponent(title)}|${encodeURIComponent(image)}`,
        image,
      };
    });
  } catch (err) {
    console.error("nehflixPrime getPosts error:", err);
    return [];
  }
};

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
    const { baseUrl, headers } = await getNehflixPrimeConfig(providerContext);
    const t = Math.floor(Date.now() / 1000);
    const res = await axios.get(
      `${baseUrl}/pv/search.php?s=${encodeURIComponent(searchQuery.trim())}&t=${t}`,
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
        pvTitleCache.set(id, title);
        const image = getPvPosterUrl(id);
        return {
          title,
          link: `${id}|pv|${encodeURIComponent(title)}|${encodeURIComponent(image)}`,
          image,
        };
      });
  } catch (err) {
    console.error("nehflixPrime getSearchPosts error:", err);
    return [];
  }
};
