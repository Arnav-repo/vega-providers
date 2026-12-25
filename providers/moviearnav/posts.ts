import { Post, ProviderContext } from "../types";
import { mobileRequest } from "./api";

interface MovieBoxSubject {
  subjectId?: string;
  id?: string;
  title?: string;
  subjectType?: number;
  detailPath?: string;
  cover?: {
    url?: string;
  };
  image?: {
    url?: string;
  };
  imdbRatingValue?: string;
  releaseDate?: string;
  corner?: string;
}

function mapSubjectsToPosts(subjects: MovieBoxSubject[] = []): Post[] {
  const posts: Post[] = [];
  const seen = new Set<string>();

  for (const item of subjects) {
    const id = String(item?.subjectId || item?.id || "").trim();
    const title = String(item?.title || "").trim();
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);

    const image = item?.cover?.url || item?.image?.url || "";
    const tag =
      item?.corner ||
      (item?.imdbRatingValue && Number(item.imdbRatingValue) > 0
        ? `★ ${item.imdbRatingValue}`
        : undefined);

    posts.push({
      title,
      link: id,
      image,
      ...(tag ? { tag } : {}),
    });
  }

  return posts;
}

export const getPosts = async function ({
  filter = "rank:1:62133389738001440",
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
    if (filter.startsWith("rank:")) {
      const [, tabId = "1", categoryType = "62133389738001440"] = filter.split(":");
      const path = `/wefeed-mobile-bff/tab/ranking-list?categoryType=${encodeURIComponent(
        categoryType
      )}&page=${page}&perPage=24&tabId=${encodeURIComponent(tabId)}`;
      const res = await mobileRequest(providerContext, "GET", path, undefined, signal);
      const subjects = res?.data?.subjects || res?.data?.subjectList || [];
      return mapSubjectsToPosts(subjects);
    }

    if (filter.startsWith("tab:")) {
      const tabId = filter.slice(4) || "1";
      const path = `/wefeed-mobile-bff/tab-operating?host=api6.aoneroom.com&page=${page}&pageSize=24&tabId=${encodeURIComponent(
        tabId
      )}`;
      const res = await mobileRequest(providerContext, "GET", path, undefined, signal);
      const items = res?.data?.items || [];
      const subjects: MovieBoxSubject[] = [];
      for (const block of items) {
        if (Array.isArray(block?.subjects)) {
          subjects.push(...block.subjects);
        }
      }
      return mapSubjectsToPosts(subjects);
    }

    if (filter.startsWith("genre:")) {
      const genre = filter.slice(6).trim();
      return getSearchPosts({
        searchQuery: genre,
        page,
        signal,
        providerContext,
      });
    }

    const path = `/wefeed-mobile-bff/tab/ranking-list?categoryType=62133389738001440&page=${page}&perPage=24&tabId=1`;
    const res = await mobileRequest(providerContext, "GET", path, undefined, signal);
    return mapSubjectsToPosts(res?.data?.subjects || []);
  } catch (err: any) {
    console.error("MovieBox getPosts error:", err?.message || err);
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
    const keyword = String(searchQuery || "").trim();
    if (!keyword) return [];

    const res = await mobileRequest(
      providerContext,
      "POST",
      "/wefeed-mobile-bff/subject-api/search",
      {
        keyword,
        type: 0,
        page,
        pageSize: 20,
      },
      signal
    );

    const items = res?.data?.items || [];
    return mapSubjectsToPosts(items);
  } catch (err: any) {
    console.error("MovieBox getSearchPosts error:", err?.message || err);
    return [];
  }
};
