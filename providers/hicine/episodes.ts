import { EpisodeLink, ProviderContext } from "../types";

const BASE_URL = "https://hicine.one";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Referer: BASE_URL + "/",
};

interface HostEntry {
  id?: string;
  name?: string;
  k: string;
}

interface GroupItem {
  ep?: number | string | null;
  title?: string;
  hosts?: HostEntry[];
}

export const getEpisodes = async function ({
  url,
  signal,
  providerContext,
}: {
  url: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  try {
    const { axios } = providerContext;
    const key = String(url || "").trim();
    if (!key) return [];

    const apiUrl = `${BASE_URL}/hapi/g?k=${encodeURIComponent(key)}`;
    const res = await axios.get(apiUrl, { headers, signal });
    const items: GroupItem[] = Array.isArray(res.data?.items)
      ? res.data.items
      : [];

    const episodes: EpisodeLink[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const hosts = Array.isArray(item?.hosts)
        ? item.hosts.filter((h) => h && h.k)
        : [];
      if (hosts.length === 0) continue;

      const title =
        item.ep != null && String(item.ep).trim() !== ""
          ? `Episode ${item.ep}`
          : item.title || `Episode ${i + 1}`;

      episodes.push({
        title,
        link: `hosts:${JSON.stringify(hosts)}`,
      });
    }

    return episodes;
  } catch (err: any) {
    console.error("Hicine getEpisodes error:", err?.message || err);
    return [];
  }
};
