import { Post, ProviderContext } from "../types";
import { movieboxRequest } from "./movieboxApi";

function extractItems(data: any): any[] {
  if (!data) return [];
  const d = data.data || data;
  if (Array.isArray(d.subjectList)) return d.subjectList;
  if (Array.isArray(d.items)) return d.items;
  if (Array.isArray(d.list)) return d.list;
  if (Array.isArray(d.subjects)) return d.subjects;
  if (Array.isArray(d)) return d;
  return [];
}

function mapSubjectToPost(item: any): Post | null {
  const id = String(item.subjectId || item.id || "").trim();
  if (!id) return null;
  const title = String(item.title || item.name || "Unknown").trim();
  const image =
    item.cover?.url ||
    item.poster?.url ||
    item.coverUrl ||
    item.posterUrl ||
    (typeof item.cover === "string" ? item.cover : "") ||
    "";
  return {
    title,
    link: id,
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
    let resp: any = null;
    if (filter.startsWith("genre:")) {
      const genre = filter.slice("genre:".length);
      resp = await movieboxRequest(
        providerContext,
        "POST",
        "/wefeed-mobile-bff/subject-api/genre-top",
        {},
        { type: genre, page, perPage: 30 },
        signal
      );
    } else if (filter.startsWith("ranking:")) {
      const categoryType = filter.slice("ranking:".length) || "all";
      resp = await movieboxRequest(
        providerContext,
        "GET",
        "/wefeed-mobile-bff/tab/ranking-list",
        {
          tabId: "2",
          categoryType,
          page: String(page),
          perPage: "30",
        },
        undefined,
        signal
      );
    } else {
      resp = await movieboxRequest(
        providerContext,
        "POST",
        "/wefeed-mobile-bff/subject-api/trending/v2",
        {},
        { page, pageSize: 30 },
        signal
      );
    }

    const items = extractItems(resp);
    return items
      .map(mapSubjectToPost)
      .filter((p: Post | null): p is Post => p !== null);
  } catch (err) {
    console.error("MovieBox getPosts error:", err);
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
    const resp = await movieboxRequest(
      providerContext,
      "POST",
      "/wefeed-mobile-bff/subject-api/search",
      {},
      { keyword: searchQuery.trim(), page, pageSize: 24 },
      signal
    );
    const items = extractItems(resp);
    return items
      .map(mapSubjectToPost)
      .filter((p: Post | null): p is Post => p !== null);
  } catch (err) {
    console.error("MovieBox getSearchPosts error:", err);
    return [];
  }
};
