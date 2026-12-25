import { Post, ProviderContext } from "../types";
import {
  buildWebApiUrl,
  extractImages,
  HOME_TAB_ID,
  mxGetJson,
  mxPostJson,
} from "./mxplayerApi";

function mapItemToPost(item: any): Post | null {
  const id = String(item?.id || "").trim();
  const title = String(item?.title || item?.name || "").trim();
  if (!id || !title) return null;
  const { poster } = extractImages(item);
  if (!poster) return null;

  const type = String(item?.type || "movie").toLowerCase();
  return {
    title,
    link: JSON.stringify({
      id,
      type,
      title,
      image: poster,
    }),
    image: poster,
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
      const q = filter.slice("search:".length);
      return getSearchPosts({
        searchQuery: q,
        page,
        providerValue: "mxplayer",
        signal,
        providerContext,
      });
    }

    const wantedType = filter.startsWith("type:")
      ? filter.slice("type:".length)
      : "";

    const root = await mxGetJson(
      providerContext,
      buildWebApiUrl(`/home/tab/${HOME_TAB_ID}`, {
        pageSize: String(page <= 1 ? 8 : 12),
      }),
      signal
    );
    const payload = root?.data || root || {};
    const sections: any[] = Array.isArray(payload.sections)
      ? payload.sections
      : [];

    const posts: Post[] = [];
    const seen = new Set<string>();

    for (const sec of sections) {
      const items: any[] = Array.isArray(sec?.items) ? sec.items : [];
      for (const item of items) {
        const itemType = String(item?.type || "").toLowerCase();
        if (wantedType === "movie" && itemType !== "movie" && itemType !== "video") {
          continue;
        }
        if (
          wantedType === "tvshow" &&
          itemType !== "tvshow" &&
          itemType !== "show" &&
          itemType !== "series" &&
          itemType !== "season"
        ) {
          continue;
        }
        const post = mapItemToPost(item);
        if (post && !seen.has(item.id)) {
          seen.add(item.id);
          posts.push(post);
        }
      }
    }

    return posts;
  } catch (err) {
    console.error("MX Player getPosts error:", err);
    return [];
  }
};

export const getSearchPosts = async function ({
  searchQuery,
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
    const root = await mxPostJson(
      providerContext,
      buildWebApiUrl("/search/resultv2", { query: searchQuery.trim() }),
      signal
    );
    const payload = root?.data || root || {};
    const posts: Post[] = [];
    const seen = new Set<string>();

    const collect = (arr: any[]) => {
      if (!Array.isArray(arr)) return;
      for (const item of arr) {
        const post = mapItemToPost(item);
        if (post && !seen.has(item.id)) {
          seen.add(item.id);
          posts.push(post);
        }
      }
    };

    collect(payload.items);
    if (Array.isArray(payload.sections)) {
      for (const sec of payload.sections) {
        collect(sec?.items);
      }
    }
    return posts;
  } catch (err) {
    console.error("MX Player getSearchPosts error:", err);
    return [];
  }
};
